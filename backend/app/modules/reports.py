"""Lost and found reports: create (multipart with images), public search, own list, edit, close, delete."""

import math
import uuid
from datetime import date

from fastapi import APIRouter, BackgroundTasks, Depends, File, Form, HTTPException, Query, UploadFile, status
from pydantic import ValidationError
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.config import get_settings
from app.database import get_db
from app.deps import get_current_user, get_optional_user
from app.models import Claim, EmbeddingStatus, FoundItemReport, ItemCategory, LostItemReport, Match, ReportStatus, User
from app.modules.images import delete_files, save_images
from app.schemas import (CloseRequest, FoundReportCreate, FoundReportUpdate, Kind, LostReportCreate, LostReportUpdate, Page, ReportOut)
from app.services.records import audit
from app.services.reports import EDITABLE, PUBLIC_STATUSES, can_view, get_owned, get_report, model_for, to_out
from app.modules.saved_searches import notify_saved_searches
from app.services.jobs import enqueue

router = APIRouter(prefix="/reports", tags=["reports"])
stats_router = APIRouter(tags=["reports"])


@stats_router.get("/stats/public")
def public_stats(db: Session = Depends(get_db)):
    """Aggregate counts only, for the landing page. Demonstration records are excluded so the numbers are never inflated by seed data."""
    def n(model, *where):
        return db.scalar(select(func.count()).select_from(model).where(*where)) or 0
    return {"lost_reports": n(LostItemReport, LostItemReport.is_demo.is_(False)), "found_reports": n(FoundItemReport, FoundItemReport.is_demo.is_(False)),
            "returned": n(LostItemReport, LostItemReport.is_demo.is_(False), LostItemReport.status == ReportStatus.resolved),
            "suggested_matches": n(Match, Match.lost_report_id.in_(select(LostItemReport.id).where(LostItemReport.is_demo.is_(False))))}


def _page(db: Session, q, kind: str, viewer: User | None, page: int, size: int) -> Page[ReportOut]:
    total = db.scalar(select(func.count()).select_from(q.subquery()))
    rows = db.scalars(q.limit(size).offset((page - 1) * size)).unique().all()
    return Page(items=[to_out(r, kind, viewer) for r in rows], total=total, page=page, page_size=size, pages=max(1, math.ceil(total / size)))


def _filtered(kind: str, *, q, category_id, color, location, date_from, date_to, status_, sort, exclude_category_id=None, brand=None):
    m = model_for(kind)
    date_col = m.lost_date if kind == "lost" else m.found_date
    stmt = select(m)
    if q:
        like = f"%{q.strip()}%"
        stmt = stmt.where(or_(m.title.ilike(like), m.description.ilike(like), m.brand.ilike(like), m.distinguishing_features.ilike(like)))
    if category_id:
        stmt = stmt.where(m.category_id == category_id)
    if exclude_category_id:
        stmt = stmt.where(m.category_id != exclude_category_id)
    if brand:
        stmt = stmt.where(m.brand.ilike(f"%{brand.strip()}%"))
    if color:
        stmt = stmt.where(m.color.ilike(color))
    if location:
        stmt = stmt.where(m.approximate_location.ilike(f"%{location.strip()}%"))
    if date_from:
        stmt = stmt.where(date_col >= date_from)
    if date_to:
        stmt = stmt.where(date_col <= date_to)
    if status_:
        stmt = stmt.where(m.status == status_)
    order = {"newest": m.created_at.desc(), "oldest": m.created_at.asc(), "date": date_col.desc(), "title": m.title.asc()}[sort]
    return stmt.order_by(order, m.id)


@router.get("/categories")
def categories(db: Session = Depends(get_db)):
    rows = db.scalars(select(ItemCategory).where(ItemCategory.is_active).order_by(ItemCategory.name)).all()
    return [{"id": c.id, "name": c.name, "description": c.description} for c in rows]


@router.get("", response_model=Page[ReportOut])
def search(kind: Kind = "lost", q: str | None = Query(None, max_length=100), category_id: uuid.UUID | None = None, exclude_category_id: uuid.UUID | None = None, brand: str | None = Query(None, max_length=60), color: str | None = Query(None, max_length=30),
           location: str | None = Query(None, max_length=100), date_from: date | None = None, date_to: date | None = None,
           status_: ReportStatus | None = Query(None, alias="status"), sort: str = Query("newest", pattern="^(newest|oldest|date|title)$"),
           page: int = Query(1, ge=1), page_size: int = Query(12, ge=1, le=50),
           viewer: User | None = Depends(get_optional_user), db: Session = Depends(get_db)):
    """Public search. Only visible statuses are returned and private fields are never included."""
    if status_ and status_ not in PUBLIC_STATUSES:
        raise HTTPException(422, "Invalid status filter")
    if date_from and date_to and date_from > date_to:
        raise HTTPException(422, "date_from must not be after date_to")
    stmt = _filtered(kind, q=q, category_id=category_id, color=color, location=location, date_from=date_from, date_to=date_to, status_=status_, sort=sort, exclude_category_id=exclude_category_id, brand=brand)
    stmt = stmt.where(model_for(kind).status.in_(PUBLIC_STATUSES))
    return _page(db, stmt, kind, None, page, page_size)  # viewer=None: search output is always the public view


@router.get("/mine", response_model=Page[ReportOut])
def mine(kind: Kind = "lost", q: str | None = Query(None, max_length=100), category_id: uuid.UUID | None = None, status_: ReportStatus | None = Query(None, alias="status"),
         page: int = Query(1, ge=1), page_size: int = Query(20, ge=1, le=50), user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    m = model_for(kind)
    stmt = _filtered(kind, q=q, category_id=category_id, color=None, location=None, date_from=None, date_to=None, status_=status_, sort="newest").where(m.user_id == user.id)
    return _page(db, stmt, kind, user, page, page_size)


async def _create(kind: str, data: str, images: list[UploadFile], tasks: BackgroundTasks, user: User, db: Session) -> ReportOut:
    schema = LostReportCreate if kind == "lost" else FoundReportCreate
    try:
        body = schema.model_validate_json(data)
    except ValidationError as exc:
        raise HTTPException(422, "; ".join(f"{'.'.join(map(str, e['loc']))}: {e['msg']}" for e in exc.errors())) from None
    if not db.scalar(select(ItemCategory.id).where(ItemCategory.id == body.category_id, ItemCategory.is_active)):
        raise HTTPException(422, "Unknown category")
    fields = body.model_dump()
    fields.update(user_id=user.id, status=ReportStatus.pending_review if get_settings().require_report_review else ReportStatus.active,
                  processing_status=EmbeddingStatus.pending)
    report = model_for(kind)(**fields)
    db.add(report)
    db.flush()
    await save_images(db, report, kind, images)
    audit(db, user.id, f"{kind}_report_created", f"{kind}_report", report.id)
    db.commit()
    if report.status == ReportStatus.active:
        enqueue(kind, report.id, tasks)
        notify_saved_searches(db, kind, report.id)
    db.refresh(report)
    return to_out(report, kind, user)


@router.post("/lost", response_model=ReportOut, status_code=status.HTTP_201_CREATED)
async def create_lost(tasks: BackgroundTasks, data: str = Form(...), images: list[UploadFile] = File(default=[]),
                      user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return await _create("lost", data, images, tasks, user, db)


@router.post("/found", response_model=ReportOut, status_code=status.HTTP_201_CREATED)
async def create_found(tasks: BackgroundTasks, data: str = Form(...), images: list[UploadFile] = File(default=[]),
                       user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return await _create("found", data, images, tasks, user, db)


@router.get("/{kind}/{report_id}", response_model=ReportOut)
def read(kind: Kind, report_id: uuid.UUID, viewer: User | None = Depends(get_optional_user), db: Session = Depends(get_db)):
    report = get_report(db, kind, report_id)
    if not can_view(report, viewer):
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Report not found")
    return to_out(report, kind, viewer)


@router.patch("/{kind}/{report_id}", response_model=ReportOut)
def update(kind: Kind, report_id: uuid.UUID, body: dict, tasks: BackgroundTasks, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    report = get_owned(db, kind, report_id, user)
    if report.status not in EDITABLE:
        raise HTTPException(status.HTTP_409_CONFLICT, "Only active reports can be edited")
    schema = LostReportUpdate if kind == "lost" else FoundReportUpdate
    try:
        data = schema.model_validate(body).model_dump(exclude_unset=True)
    except ValidationError as exc:
        raise HTTPException(422, "; ".join(f"{'.'.join(map(str, e['loc']))}: {e['msg']}" for e in exc.errors())) from None
    if data.get("category_id") and not db.scalar(select(ItemCategory.id).where(ItemCategory.id == data["category_id"], ItemCategory.is_active)):
        raise HTTPException(422, "Unknown category")
    for key in ("title", "description", "category_id", "color", "approximate_location"):  # required columns cannot become null
        if key in data and data[key] is None:
            del data[key]
    for k, v in data.items():
        setattr(report, k, v)
    report.text_embedding = None  # force recalculation because the text changed
    report.processing_status = EmbeddingStatus.pending
    audit(db, user.id, f"{kind}_report_updated", f"{kind}_report", report.id)
    db.commit()
    enqueue(kind, report.id, tasks)
    db.refresh(report)
    return to_out(report, kind, user)


@router.post("/{kind}/{report_id}/close", response_model=ReportOut)
def close(kind: Kind, report_id: uuid.UUID, body: CloseRequest, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    report = get_owned(db, kind, report_id, user)
    if report.status in (ReportStatus.closed, ReportStatus.resolved, ReportStatus.hidden):
        raise HTTPException(status.HTTP_409_CONFLICT, "This report is already finished")
    report.status = ReportStatus(body.resolution)
    audit(db, user.id, f"{kind}_report_{body.resolution}", f"{kind}_report", report.id)
    db.commit()
    return to_out(report, kind, user)


@router.delete("/{kind}/{report_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete(kind: Kind, report_id: uuid.UUID, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    report = get_owned(db, kind, report_id, user)
    col = Match.lost_report_id if kind == "lost" else Match.found_report_id
    if db.scalar(select(func.count(Claim.id)).join(Match, Match.id == Claim.match_id).where(col == report.id)):
        raise HTTPException(status.HTTP_409_CONFLICT, "Reports with claims cannot be deleted. Close the report instead.")
    audit(db, user.id, f"{kind}_report_deleted", f"{kind}_report", report.id)
    keys = [i.storage_key for i in report.images]
    db.delete(report)
    db.commit()
    delete_files(keys)
