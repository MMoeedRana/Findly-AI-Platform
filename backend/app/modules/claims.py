"""Claim workflow. Private verification details are visible only to the claimant, the found-report owner and admins."""

import math
import uuid

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.database import get_db
from app.deps import get_current_user
from app.models import Claim, ClaimStatus, FoundItemReport, Match, MatchStatus, NotificationType, ReportStatus, User, UserRole
from app.schemas import ClaimCreate, ClaimOut, ClaimRespond, ClaimReview, Page
from app.services.records import audit, notify

router = APIRouter(prefix="/claims", tags=["claims"])
ACTIVE = (ClaimStatus.pending, ClaimStatus.under_review, ClaimStatus.more_info, ClaimStatus.approved)
TRANSITIONS = {
    ClaimStatus.pending: {"under_review", "more_info", "approved", "rejected"},
    ClaimStatus.under_review: {"more_info", "approved", "rejected"},
    ClaimStatus.more_info: {"under_review", "rejected"},
    ClaimStatus.approved: {"completed", "rejected"},
}


def _is_reviewer(claim: Claim, user: User) -> bool:
    return user.role == UserRole.admin or claim.match.found_report.user_id == user.id


def claim_out(claim: Claim, user: User) -> ClaimOut:
    reviewer = _is_reviewer(claim, user)
    mine = claim.claimant_user_id == user.id
    return ClaimOut(id=claim.id, match_id=claim.match_id, item_title=claim.match.found_report.title, status=claim.status, message=claim.message,
                    private_verification_details=claim.private_verification_details if (reviewer or mine) else None,
                    reviewer_note=claim.admin_notes, claimant_name=claim.claimant.full_name if reviewer else None, can_review=reviewer and claim.status in TRANSITIONS,
                    created_at=claim.created_at, updated_at=claim.updated_at)


def get_claim(db: Session, claim_id: uuid.UUID, user: User) -> Claim:
    claim = db.get(Claim, claim_id)
    if not claim or not (claim.claimant_user_id == user.id or _is_reviewer(claim, user)):
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Claim not found")  # existence is not revealed to others
    return claim


def apply_review(db: Session, claim: Claim, actor: User, new: str, note: str | None) -> None:
    """Shared by owners and admins. Records the change, notifies both sides and updates report statuses."""
    new_status = ClaimStatus(new)
    if new not in TRANSITIONS.get(claim.status, set()):
        raise HTTPException(status.HTTP_409_CONFLICT, f"A {claim.status.value} claim cannot change to {new}")
    m, lost, found = claim.match, claim.match.lost_report, claim.match.found_report
    claim.status = new_status
    if note:
        claim.admin_notes = note
    if new_status == ClaimStatus.approved:
        lost.status = found.status = ReportStatus.claimed
        m.match_status = MatchStatus.claimed
    elif new_status == ClaimStatus.completed:
        lost.status = found.status = ReportStatus.resolved
    elif new_status == ClaimStatus.rejected:
        if lost.status == ReportStatus.claimed:
            lost.status = found.status = ReportStatus.active
        m.match_status = MatchStatus.suggested if m.match_status == MatchStatus.claimed else m.match_status
    kinds = {ClaimStatus.approved: (NotificationType.claim_approved, "Claim approved"), ClaimStatus.rejected: (NotificationType.claim_rejected, "Claim rejected"),
             ClaimStatus.more_info: (NotificationType.more_info_requested, "More information requested"),
             ClaimStatus.completed: (NotificationType.item_resolved, "Item marked as returned"), ClaimStatus.under_review: (NotificationType.report_status_changed, "Claim under review")}
    ntype, title = kinds[new_status]
    for uid in {claim.claimant_user_id, found.user_id}:
        notify(db, uid, ntype, title, f"The claim on '{found.title}' is now: {new_status.value.replace('_', ' ')}.", lost_id=lost.id, found_id=found.id, match_id=m.id)
    audit(db, actor.id, f"claim_{new}", "claim", claim.id, {"note_provided": bool(note)})  # note text is private and not logged


@router.post("", response_model=ClaimOut, status_code=status.HTTP_201_CREATED)
def create_claim(body: ClaimCreate, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    m = db.get(Match, body.match_id)
    if not m or m.lost_report.user_id != user.id:  # only the owner of the lost report can claim its match
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Match not found")
    if m.match_status in (MatchStatus.invalid, MatchStatus.dismissed) or m.found_report.status not in (ReportStatus.active, ReportStatus.matched):
        raise HTTPException(status.HTTP_409_CONFLICT, "This match is no longer available for claims")
    if db.scalar(select(Claim.id).where(Claim.match_id == m.id, Claim.claimant_user_id == user.id, Claim.status.in_(ACTIVE))):
        raise HTTPException(status.HTTP_409_CONFLICT, "You already have an open claim for this match")
    claim = Claim(match_id=m.id, claimant_user_id=user.id, message=body.message.strip(),
                  private_verification_details=(body.private_verification_details or "").strip() or None)
    db.add(claim)
    db.flush()
    notify(db, m.found_report.user_id, NotificationType.claim_received, "New claim received", f"Someone submitted a claim for '{m.found_report.title}'.",
           lost_id=m.lost_report_id, found_id=m.found_report_id, match_id=m.id)
    audit(db, user.id, "claim_submitted", "claim", claim.id)
    db.commit()
    return claim_out(claim, user)


def _list(db: Session, stmt, user: User, page: int, size: int) -> Page[ClaimOut]:
    rows = db.scalars(stmt.order_by(Claim.created_at.desc())).all()
    chunk = rows[(page - 1) * size: page * size]
    return Page(items=[claim_out(c, user) for c in chunk], total=len(rows), page=page, page_size=size, pages=max(1, math.ceil(len(rows) / size)))


@router.get("/mine", response_model=Page[ClaimOut])
def my_claims(page: int = Query(1, ge=1), page_size: int = Query(20, ge=1, le=50), user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return _list(db, select(Claim).where(Claim.claimant_user_id == user.id), user, page, page_size)


@router.get("/received", response_model=Page[ClaimOut])
def received_claims(page: int = Query(1, ge=1), page_size: int = Query(20, ge=1, le=50), user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    stmt = select(Claim).join(Match, Match.id == Claim.match_id).join(FoundItemReport, FoundItemReport.id == Match.found_report_id).where(FoundItemReport.user_id == user.id)
    return _list(db, stmt, user, page, page_size)


@router.get("/{claim_id}", response_model=ClaimOut)
def read_claim(claim_id: uuid.UUID, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return claim_out(get_claim(db, claim_id, user), user)


@router.patch("/{claim_id}/review", response_model=ClaimOut)
def review_claim(claim_id: uuid.UUID, body: ClaimReview, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    claim = get_claim(db, claim_id, user)
    if not _is_reviewer(claim, user):
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Only the report owner or an administrator can review this claim")
    apply_review(db, claim, user, body.status, body.note)
    db.commit()
    return claim_out(claim, user)


@router.post("/{claim_id}/respond", response_model=ClaimOut)
def respond(claim_id: uuid.UUID, body: ClaimRespond, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """The claimant adds details after more information was requested."""
    claim = get_claim(db, claim_id, user)
    if claim.claimant_user_id != user.id or claim.status != ClaimStatus.more_info:
        raise HTTPException(status.HTTP_409_CONFLICT, "No information was requested on this claim")
    claim.private_verification_details = f"{claim.private_verification_details or ''}\n{body.message.strip()}".strip()
    claim.status = ClaimStatus.under_review
    notify(db, claim.match.found_report.user_id, NotificationType.report_status_changed, "Claimant replied", f"More details were added to the claim on '{claim.match.found_report.title}'.",
           match_id=claim.match_id)
    audit(db, user.id, "claim_responded", "claim", claim.id)
    db.commit()
    return claim_out(claim, user)
