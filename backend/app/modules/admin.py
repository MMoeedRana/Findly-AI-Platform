"""Administration: users, reports, claims, matches, analytics and audit log. Every route requires the admin role."""

import math
import uuid
from collections import Counter
from datetime import datetime, timedelta, timezone
from typing import Literal

import csv
import io

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Query, status
from fastapi.responses import Response
from pydantic import BaseModel
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.config import get_settings
from app.database import get_db
from app.deps import require_admin
from app.models import (AccountStatus, AuditLog, ProcessingJob, Claim, ClaimStatus, FoundItemReport, ItemCategory, LostItemReport, Match, MatchStatus, ReportStatus,
                        User, UserRole)
from app.modules.claims import apply_review, claim_out
from app.modules.matching import match_out
from app.schemas import AdminUserOut, ClaimOut, ClaimReview, Kind, MatchOut, Page, ReportOut
from app.services.emailer import email_configured
from app.services.records import audit
from app.services.reports import get_report, model_for, to_out
from app.services import embeddings
from app.services.jobs import enqueue, retry as retry_job

router = APIRouter(prefix="/admin", tags=["admin"], dependencies=[Depends(require_admin)])


def _paginate(items: list, page: int, size: int) -> tuple[list, int, int]:
    return items[(page - 1) * size: page * size], len(items), max(1, math.ceil(len(items) / size))


# ---------- users ----------
@router.get("/users", response_model=Page[AdminUserOut])
def list_users(q: str | None = Query(None, max_length=100), account_status: AccountStatus | None = None, role: UserRole | None = None,
               page: int = Query(1, ge=1), page_size: int = Query(20, ge=1, le=100), db: Session = Depends(get_db)):
    stmt = select(User)
    if q:
        stmt = stmt.where(or_(User.full_name.ilike(f"%{q}%"), User.email.ilike(f"%{q}%")))
    if account_status:
        stmt = stmt.where(User.account_status == account_status)
    if role:
        stmt = stmt.where(User.role == role)
    total = db.scalar(select(func.count()).select_from(stmt.subquery()))
    users = db.scalars(stmt.order_by(User.created_at.desc()).limit(page_size).offset((page - 1) * page_size)).all()
    counts = {u.id: db.scalar(select(func.count(LostItemReport.id)).where(LostItemReport.user_id == u.id)) + db.scalar(select(func.count(FoundItemReport.id)).where(FoundItemReport.user_id == u.id)) for u in users}
    items = [AdminUserOut(id=u.id, full_name=u.full_name, email=u.email, role=u.role, account_status=u.account_status, created_at=u.created_at, report_count=counts[u.id]) for u in users]
    return Page(items=items, total=total, page=page, page_size=page_size, pages=max(1, math.ceil(total / page_size)))


@router.post("/users/{user_id}/{action}", response_model=AdminUserOut)
def set_user_status(user_id: uuid.UUID, action: Literal["suspend", "reactivate"], admin: User = Depends(require_admin), db: Session = Depends(get_db)):
    user = db.get(User, user_id)
    if not user:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "User not found")
    if user.id == admin.id or user.role == UserRole.admin:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Administrator accounts cannot be suspended here")
    user.account_status = AccountStatus.suspended if action == "suspend" else AccountStatus.active
    audit(db, admin.id, f"user_{action}", "user", user.id)
    db.commit()
    return AdminUserOut(id=user.id, full_name=user.full_name, email=user.email, role=user.role, account_status=user.account_status, created_at=user.created_at)


# ---------- reports ----------
class StatusBody(BaseModel):
    status: ReportStatus


@router.get("/reports", response_model=Page[ReportOut])
def list_reports(kind: Kind = "lost", report_status: ReportStatus | None = None, q: str | None = Query(None, max_length=100),
                 page: int = Query(1, ge=1), page_size: int = Query(20, ge=1, le=100), admin: User = Depends(require_admin), db: Session = Depends(get_db)):
    m = model_for(kind)
    stmt = select(m)
    if report_status:
        stmt = stmt.where(m.status == report_status)
    if q:
        stmt = stmt.where(m.title.ilike(f"%{q}%"))
    total = db.scalar(select(func.count()).select_from(stmt.subquery()))
    rows = db.scalars(stmt.order_by(m.created_at.desc()).limit(page_size).offset((page - 1) * page_size)).unique().all()
    return Page(items=[to_out(r, kind, admin) for r in rows], total=total, page=page, page_size=page_size, pages=max(1, math.ceil(total / page_size)))


@router.patch("/reports/{kind}/{report_id}/status", response_model=ReportOut)
def moderate_report(kind: Kind, report_id: uuid.UUID, body: StatusBody, admin: User = Depends(require_admin), db: Session = Depends(get_db)):
    report = get_report(db, kind, report_id)
    old = report.status
    report.status = body.status
    audit(db, admin.id, "report_moderated", f"{kind}_report", report.id, {"from": old.value, "to": body.status.value})
    db.commit()
    return to_out(report, kind, admin)


# ---------- claims ----------
@router.get("/claims", response_model=Page[ClaimOut])
def list_claims(claim_status: ClaimStatus | None = None, page: int = Query(1, ge=1), page_size: int = Query(20, ge=1, le=100),
                admin: User = Depends(require_admin), db: Session = Depends(get_db)):
    stmt = select(Claim)
    if claim_status:
        stmt = stmt.where(Claim.status == claim_status)
    items, total, pages = _paginate(db.scalars(stmt.order_by(Claim.created_at.desc())).all(), page, page_size)
    return Page(items=[claim_out(c, admin, db) for c in items], total=total, page=page, page_size=page_size, pages=pages)


@router.patch("/claims/{claim_id}", response_model=ClaimOut)
def review_any_claim(claim_id: uuid.UUID, body: ClaimReview, admin: User = Depends(require_admin), db: Session = Depends(get_db)):
    claim = db.get(Claim, claim_id)
    if not claim:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Claim not found")
    apply_review(db, claim, admin, body.status, body.note)
    db.commit()
    return claim_out(claim, admin, db)


# ---------- matches ----------
class MatchReview(BaseModel):
    match_status: Literal["valid", "invalid"]


@router.get("/matches", response_model=Page[MatchOut])
def list_matches(page: int = Query(1, ge=1), page_size: int = Query(20, ge=1, le=100), admin: User = Depends(require_admin), db: Session = Depends(get_db)):
    items, total, pages = _paginate(db.scalars(select(Match).order_by(Match.combined_similarity.desc().nulls_last())).all(), page, page_size)
    return Page(items=[match_out(db, m, admin) for m in items], total=total, page=page, page_size=page_size, pages=pages)


@router.patch("/matches/{match_id}", response_model=MatchOut)
def review_match(match_id: uuid.UUID, body: MatchReview, admin: User = Depends(require_admin), db: Session = Depends(get_db)):
    m = db.get(Match, match_id)
    if not m:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Match not found")
    m.match_status = MatchStatus(body.match_status)
    audit(db, admin.id, f"match_marked_{body.match_status}", "match", m.id)
    db.commit()
    return match_out(db, m, admin)


@router.post("/matches/{match_id}/retry", status_code=status.HTTP_202_ACCEPTED)
def retry_match(match_id: uuid.UUID, tasks: BackgroundTasks, admin: User = Depends(require_admin), db: Session = Depends(get_db)):
    m = db.get(Match, match_id)
    if not m:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Match not found")
    enqueue("lost", m.lost_report_id, tasks)
    audit(db, admin.id, "matching_retry", "match", m.id)
    db.commit()
    return {"message": "Matching restarted for the lost report"}


# ---------- AI processing ----------
@router.get("/ai/status")
def ai_status(db: Session = Depends(get_db)):
    """Model configuration and queue health. Reports what is configured, not whether a model has been downloaded."""
    s = get_settings()
    counts = dict(db.execute(select(ProcessingJob.status, func.count(ProcessingJob.id)).group_by(ProcessingJob.status)).all())
    return {"ai_enabled": s.ai_enabled, "image_model": embeddings.get_embedder().image_model_id, "text_model": embeddings.get_embedder().text_model_id, "worker_mode": s.worker_mode,
            "jobs": {k: counts.get(k, 0) for k in ("queued", "running", "done", "failed")},
            "weights": {"image": s.weight_image, "text": s.weight_text, "attributes": s.weight_attributes, "context": s.weight_context},
            "thresholds": {"strong": s.threshold_strong, "potential": s.threshold_potential, "store": s.threshold_store}, "max_candidates": s.max_candidates, "max_date_gap_days": s.max_date_gap_days}


@router.get("/ai/jobs")
def ai_jobs(job_status: Literal["queued", "running", "done", "failed"] | None = None, page: int = Query(1, ge=1), page_size: int = Query(20, ge=1, le=100), db: Session = Depends(get_db)):
    stmt = select(ProcessingJob)
    if job_status:
        stmt = stmt.where(ProcessingJob.status == job_status)
    total = db.scalar(select(func.count()).select_from(stmt.subquery()))
    rows = db.scalars(stmt.order_by(ProcessingJob.created_at.desc()).limit(page_size).offset((page - 1) * page_size)).all()
    return {"items": [{"id": j.id, "kind": j.kind, "report_id": j.report_id, "status": j.status, "attempts": j.attempts, "max_attempts": j.max_attempts, "last_error": j.last_error,
                       "created_at": j.created_at, "finished_at": j.finished_at} for j in rows], "total": total, "page": page, "pages": max(1, math.ceil(total / page_size))}


@router.post("/ai/jobs/{job_id}/retry", status_code=status.HTTP_202_ACCEPTED)
def retry_ai_job(job_id: uuid.UUID, tasks: BackgroundTasks, admin: User = Depends(require_admin), db: Session = Depends(get_db)):
    from app.services.jobs import run_job  # noqa: PLC0415

    job = db.get(ProcessingJob, job_id)
    if not job or job.status not in ("failed", "done"):
        raise HTTPException(status.HTTP_404_NOT_FOUND if not job else status.HTTP_409_CONFLICT, "Job not found" if not job else "Only finished jobs can be retried")
    retry_job(db, job)
    audit(db, admin.id, "ai_job_retry", "processing_job", job.id)
    db.commit()
    if get_settings().worker_mode == "inline":
        tasks.add_task(run_job, job.id)
    return {"message": "Job queued again"}


# ---------- export ----------
def _csv(name: str, header: list[str], rows, admin: User, db: Session, action: str) -> Response:
    out = io.StringIO()
    w = csv.writer(out)
    w.writerow(header)
    w.writerows(rows)
    audit(db, admin.id, action, "export")
    db.commit()
    return Response(out.getvalue(), media_type="text/csv", headers={"Content-Disposition": f'attachment; filename="{name}"'})


@router.get("/export/claims.csv")
def export_claims(admin: User = Depends(require_admin), db: Session = Depends(get_db)):
    """Claim outcomes only. Messages and private verification details are never exported."""
    rows = [[c.id, c.status.value, c.created_at.isoformat(), c.handed_over_at.isoformat() if c.handed_over_at else "", c.received_at.isoformat() if c.received_at else "", c.disputed_at is not None]
            for c in db.scalars(select(Claim).order_by(Claim.created_at.desc()).limit(10000))]
    return _csv("findly-claims.csv", ["id", "status", "created_at", "handed_over_at", "received_at", "disputed"], rows, admin, db, "export_claims_csv")


@router.get("/export/matches.csv")
def export_matches(admin: User = Depends(require_admin), db: Session = Depends(get_db)):
    rows = [[m.id, m.match_status.value, m.image_similarity if m.image_similarity is not None else "unavailable", m.text_similarity if m.text_similarity is not None else "unavailable",
             m.attribute_similarity, m.location_similarity, m.combined_similarity, m.created_at.isoformat()] for m in db.scalars(select(Match).order_by(Match.created_at.desc()).limit(10000))]
    return _csv("findly-matches.csv", ["id", "status", "image", "text", "attributes", "location", "combined", "created_at"], rows, admin, db, "export_matches_csv")


@router.get("/export/reports.csv")
def export_reports(admin: User = Depends(require_admin), db: Session = Depends(get_db)):
    """CSV of reports for analysis. Only public-level fields: no coordinates, no private verification details, no emails."""
    out = io.StringIO()
    w = csv.writer(out)
    w.writerow(["type", "id", "title", "category", "color", "brand", "status", "date", "approximate_location", "created_at", "processing_status", "is_demo"])
    for kind, model in (("lost", LostItemReport), ("found", FoundItemReport)):
        for r in db.scalars(select(model).order_by(model.created_at.desc()).limit(10000)):
            safe = lambda v: ("'" + v) if isinstance(v, str) and v[:1] in "=+-@" else v  # noqa: E731 - blocks spreadsheet formula injection
            w.writerow([kind, r.id, safe(r.title), r.category.name, safe(r.color), safe(r.brand or ""), r.status.value, r.lost_date if kind == "lost" else r.found_date,
                        safe(r.approximate_location), r.created_at.isoformat(), r.processing_status.value, r.is_demo])
    audit(db, admin.id, "export_reports_csv", "report")
    db.commit()
    return Response(out.getvalue(), media_type="text/csv", headers={"Content-Disposition": 'attachment; filename="findly-reports.csv"'})


# ---------- analytics and audit ----------
def _colors(db: Session) -> list[tuple[str, int]]:
    c: Counter[str] = Counter()
    for model in (LostItemReport, FoundItemReport):
        for color, n in db.execute(select(model.color, func.count(model.id)).group_by(model.color)):
            c[color] += n
    return c.most_common(8)


def _match_stats(db: Session) -> dict:
    """Suggestions (AI similarity) are kept apart from human decisions (claims approved) and confirmed returns."""
    n = lambda *w: db.scalar(select(func.count(Match.id)).where(*w)) or 0  # noqa: E731
    s = get_settings()
    return {"suggested": n(), "strong": n(Match.combined_similarity >= s.threshold_strong), "potential": n(Match.combined_similarity >= s.threshold_potential, Match.combined_similarity < s.threshold_strong),
            "marked_valid": n(Match.match_status == MatchStatus.valid), "marked_invalid": n(Match.match_status == MatchStatus.invalid)}


def _claim_stats(db: Session) -> dict:
    total = db.scalar(select(func.count(Claim.id))) or 0
    approved = db.scalar(select(func.count(Claim.id)).where(Claim.status.in_((ClaimStatus.approved, ClaimStatus.handover_pending, ClaimStatus.completed)))) or 0
    done = db.scalars(select(Claim).where(Claim.status == ClaimStatus.completed)).all()
    days = [(c.received_at - c.created_at).total_seconds() / 86400 for c in done if c.received_at]
    return {"total": total, "approved": approved, "confirmed_returns": len(done), "approval_rate": round(approved / total, 3) if total else None,
            "avg_days_to_return": round(sum(days) / len(days), 2) if days else None}


@router.get("/analytics")
def analytics(db: Session = Depends(get_db)):
    count = lambda model, *w: db.scalar(select(func.count(model.id)).where(*w))  # noqa: E731
    since = datetime.now(timezone.utc) - timedelta(days=183)
    months: dict[str, dict[str, int]] = {}
    for kind, model in (("lost", LostItemReport), ("found", FoundItemReport)):
        for (created,) in db.execute(select(model.created_at).where(model.created_at >= since)):
            months.setdefault(created.strftime("%Y-%m"), {"lost": 0, "found": 0})[kind] += 1
    cats: Counter[str] = Counter()
    for model in (LostItemReport, FoundItemReport):
        for name, n in db.execute(select(ItemCategory.name, func.count(model.id)).join(model, model.category_id == ItemCategory.id).group_by(ItemCategory.name)):
            cats[name] += n
    lost, found = count(LostItemReport), count(FoundItemReport)
    resolved = count(LostItemReport, LostItemReport.status == ReportStatus.resolved) + count(FoundItemReport, FoundItemReport.status == ReportStatus.resolved)
    return {
        "totals": {"users": count(User), "lost_reports": lost, "found_reports": found, "matches": count(Match), "pending_claims": count(Claim, Claim.status == ClaimStatus.pending),
                   "resolved_reports": resolved, "failed_jobs": count(ProcessingJob, ProcessingJob.status == "failed"),
                   "completed_claims": count(Claim, Claim.status == ClaimStatus.completed), "approved_claims": count(Claim, Claim.status.in_((ClaimStatus.approved, ClaimStatus.handover_pending, ClaimStatus.completed)))},
        "reports_over_time": [{"month": k, **v} for k, v in sorted(months.items())],
        "category_distribution": [{"category": k, "count": v} for k, v in cats.most_common()],
        "match_status_counts": {s.value: count(Match, Match.match_status == s) for s in MatchStatus},
        "resolution_rate": round(resolved / (lost + found), 3) if lost + found else 0.0,
        "color_distribution": [{"color": c, "count": n} for c, n in _colors(db)],
        "matches": _match_stats(db),
        "claims": _claim_stats(db),
        "ai_jobs": {k: v for k, v in db.execute(select(ProcessingJob.status, func.count(ProcessingJob.id)).group_by(ProcessingJob.status)).all()},
    }


@router.get("/audit")
def audit_log(limit: int = Query(10, ge=1, le=100), db: Session = Depends(get_db)):
    rows = db.scalars(select(AuditLog).order_by(AuditLog.created_at.desc()).limit(limit)).all()
    return [{"id": r.id, "action": r.action, "entity_type": r.entity_type, "created_at": r.created_at} for r in rows]


# ---------- categories and read-only configuration ----------
class CategoryBody(BaseModel):
    name: str
    description: str | None = None


@router.get("/categories")
def admin_categories(db: Session = Depends(get_db)):
    return [{"id": c.id, "name": c.name, "is_active": c.is_active} for c in db.scalars(select(ItemCategory).order_by(ItemCategory.name))]


@router.post("/categories", status_code=status.HTTP_201_CREATED)
def add_category(body: CategoryBody, admin: User = Depends(require_admin), db: Session = Depends(get_db)):
    name = body.name.strip()
    if not 2 <= len(name) <= 60:
        raise HTTPException(422, "Category name must be 2 to 60 characters")
    if db.scalar(select(ItemCategory.id).where(func.lower(ItemCategory.name) == name.lower())):
        raise HTTPException(status.HTTP_409_CONFLICT, "This category already exists")
    cat = ItemCategory(name=name, description=body.description)
    db.add(cat)
    db.flush()
    audit(db, admin.id, "category_created", "category", cat.id)
    db.commit()
    return {"id": cat.id, "name": cat.name, "is_active": cat.is_active}


@router.post("/categories/{category_id}/toggle")
def toggle_category(category_id: uuid.UUID, admin: User = Depends(require_admin), db: Session = Depends(get_db)):
    cat = db.get(ItemCategory, category_id)
    if not cat:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Category not found")
    cat.is_active = not cat.is_active
    audit(db, admin.id, "category_toggled", "category", cat.id, {"is_active": cat.is_active})
    db.commit()
    return {"id": cat.id, "name": cat.name, "is_active": cat.is_active}


@router.get("/settings")
def platform_settings():
    """Read-only view of the active configuration. Values change through environment variables, not this API."""
    s = get_settings()
    return {"require_report_review": s.require_report_review, "ai_enabled": s.ai_enabled, "storage_provider": s.storage_provider,
            "email_configured": email_configured(), "clip_model": f"{s.clip_model_name}/{s.clip_pretrained}", "text_model": s.text_model_name,
            "weights": {"image": s.weight_image, "text": s.weight_text, "attributes": s.weight_attributes, "context": s.weight_context},
            "thresholds": {"strong": s.threshold_strong, "potential": s.threshold_potential, "store": s.threshold_store},
            "max_images_per_report": s.max_images_per_report, "max_image_mb": s.max_image_bytes // (1024 * 1024)}
