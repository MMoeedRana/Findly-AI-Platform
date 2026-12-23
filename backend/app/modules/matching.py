"""Match suggestions for the current user and retry of failed processing."""

import math
import uuid

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Query, status
from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from app.database import get_db
from app.deps import get_current_user
from app.models import Claim, ClaimStatus, FoundItemReport, LostItemReport, Match, MatchStatus, User
from app.schemas import Kind, MatchOut, Page
from app.services.matching import level_for
from app.services.reports import get_owned, to_out
from app.services.jobs import enqueue

router = APIRouter(prefix="/matches", tags=["matching"])
VISIBLE = (MatchStatus.suggested, MatchStatus.valid, MatchStatus.claimed)


def match_out(db: Session, m: Match, user: User) -> MatchOut:
    role = "admin" if user.role.value == "admin" and user.id not in (m.lost_report.user_id, m.found_report.user_id) else \
        ("lost_owner" if m.lost_report.user_id == user.id else "found_owner")
    claim = db.scalar(select(Claim.status).where(Claim.match_id == m.id, Claim.claimant_user_id == user.id).order_by(Claim.created_at.desc()))
    lost_view = to_out(m.lost_report, "lost", user)
    found_view = to_out(m.found_report, "found", user)
    if role == "lost_owner":
        found_view.private_details = None  # hidden details of the found item are never revealed to a claimant
    return MatchOut(id=m.id, lost=lost_view, found=found_view, image_similarity=m.image_similarity, text_similarity=m.text_similarity,
                    attribute_similarity=m.attribute_similarity, location_similarity=m.location_similarity, combined_similarity=m.combined_similarity,
                    level=level_for(m.combined_similarity), match_status=m.match_status, explanation=m.explanation, my_role=role,
                    my_claim_status=claim, created_at=m.created_at)


@router.get("", response_model=Page[MatchOut])
def list_matches(q: str | None = Query(None, max_length=100), report_id: uuid.UUID | None = None, category_id: uuid.UUID | None = None, level: str | None = Query(None, pattern="^(strong|potential|low)$"),
                 sort: str = Query("score", pattern="^(score|newest)$"), page: int = Query(1, ge=1), page_size: int = Query(10, ge=1, le=50),
                 user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    stmt = (select(Match).join(LostItemReport, LostItemReport.id == Match.lost_report_id).join(FoundItemReport, FoundItemReport.id == Match.found_report_id)
            .where(Match.match_status.in_(VISIBLE), or_(LostItemReport.user_id == user.id, FoundItemReport.user_id == user.id)))
    if report_id:
        stmt = stmt.where(or_(Match.lost_report_id == report_id, Match.found_report_id == report_id))
    if category_id:
        stmt = stmt.where(LostItemReport.category_id == category_id)
    if q:
        like = f"%{q.strip()}%"
        stmt = stmt.where(or_(LostItemReport.title.ilike(like), FoundItemReport.title.ilike(like)))
    rows = db.scalars(stmt.order_by(Match.combined_similarity.desc().nulls_last() if sort == "score" else Match.created_at.desc())).all()
    if level:
        rows = [m for m in rows if level_for(m.combined_similarity) == level]
    total = len(rows)
    chunk = rows[(page - 1) * page_size: page * page_size]
    return Page(items=[match_out(db, m, user) for m in chunk], total=total, page=page, page_size=page_size, pages=max(1, math.ceil(total / page_size)))


@router.get("/{match_id}", response_model=MatchOut)
def read_match(match_id: uuid.UUID, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    m = db.get(Match, match_id)
    if not m or user.id not in (m.lost_report.user_id, m.found_report.user_id) and user.role.value != "admin":
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Match not found")
    return match_out(db, m, user)


@router.post("/reprocess/{kind}/{report_id}", status_code=status.HTTP_202_ACCEPTED)
def reprocess(kind: Kind, report_id: uuid.UUID, tasks: BackgroundTasks, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Retry embedding and matching, for example after a model failed to load."""
    report = get_owned(db, kind, report_id, user)
    enqueue(kind, report.id, tasks)
    return {"message": "Processing restarted", "report_id": report.id}
