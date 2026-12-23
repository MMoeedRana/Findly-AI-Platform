"""Claim workflow. Private verification details are visible only to the claimant, the found-report owner and admins."""

import math
import uuid
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.database import get_db
from app.deps import get_current_user
from app.models import AccountStatus, Claim, ClaimEvent, ClaimMessage, MessageReport, ClaimStatus, FoundItemReport, Match, MatchStatus, NotificationType, ReportStatus, User, UserRole
from app.schemas import ClaimCreate, ClaimEventOut, ClaimOut, ClaimRespond, ClaimReview, DisputeRequest, MessageCreate, MessageOut, Page
from app.services.records import audit, notify

router = APIRouter(prefix="/claims", tags=["claims"])
ACTIVE = (ClaimStatus.pending, ClaimStatus.under_review, ClaimStatus.more_info, ClaimStatus.approved, ClaimStatus.handover_pending)
# Status changes the reviewer (finder or admin) may make through /review. Handover and completion have their own endpoints
# that need confirmation from both people; only an administrator can force "completed" here, to settle a dispute.
TRANSITIONS = {
    ClaimStatus.pending: {"under_review", "more_info", "approved", "rejected"},
    ClaimStatus.under_review: {"more_info", "approved", "rejected"},
    ClaimStatus.more_info: {"under_review", "rejected"},
    ClaimStatus.approved: {"rejected"},
    ClaimStatus.handover_pending: set(),
}
ADMIN_EXTRA = {ClaimStatus.approved: {"completed"}, ClaimStatus.handover_pending: {"completed", "rejected"}}
LABELS = {"submitted": "Claim submitted", "under_review": "Claim under review", "more_info": "More information requested", "responded": "Response submitted",
          "approved": "Claim approved", "rejected": "Claim rejected", "handover_pending": "Handover marked by finder", "completed": "Receipt confirmed, claim completed",
          "disputed": "Dispute raised", "admin_completed": "Completed by administrator"}


def _role(claim: Claim, user: User) -> str:
    if user.role == UserRole.admin and claim.claimant_user_id != user.id and claim.match.found_report.user_id != user.id:
        return "admin"
    return "claimant" if claim.claimant_user_id == user.id else "finder"


def log_event(db: Session, claim: Claim, actor: User | None, role: str, event: str) -> None:
    claim.events.append(ClaimEvent(actor_user_id=actor.id if actor else None, actor_role=role, event=event))


def _is_reviewer(claim: Claim, user: User) -> bool:
    return user.role == UserRole.admin or claim.match.found_report.user_id == user.id


def claim_out(claim: Claim, user: User, db: Session | None = None) -> ClaimOut:
    reviewer = _is_reviewer(claim, user)
    mine = claim.claimant_user_id == user.id
    role = _role(claim, user)
    allowed = TRANSITIONS.get(claim.status, set()) | (ADMIN_EXTRA.get(claim.status, set()) if user.role == UserRole.admin else set())
    unread = 0
    if db is not None:
        unread = db.scalar(select(func.count()).select_from(ClaimMessage).where(ClaimMessage.claim_id == claim.id, ClaimMessage.sender_user_id != user.id, ClaimMessage.read_at.is_(None))) or 0
    return ClaimOut(id=claim.id, match_id=claim.match_id, item_title=claim.match.found_report.title, status=claim.status, message=claim.message,
                    private_verification_details=claim.private_verification_details if (reviewer or mine) else None,
                    reviewer_note=claim.admin_notes, claimant_name=claim.claimant.full_name if reviewer else None, can_review=reviewer and bool(allowed),
                    created_at=claim.created_at, updated_at=claim.updated_at,
                    timeline=[ClaimEventOut(event=LABELS.get(e.event, e.event), actor_role=e.actor_role, created_at=e.created_at) for e in claim.events],
                    handed_over_at=claim.handed_over_at, received_at=claim.received_at, disputed=claim.disputed_at is not None and claim.status != ClaimStatus.completed,
                    dispute_note=claim.dispute_note if (reviewer or mine) else None,
                    can_mark_handover=claim.status == ClaimStatus.approved and claim.match.found_report.user_id == user.id,
                    can_confirm_receipt=claim.status == ClaimStatus.handover_pending and mine,
                    can_dispute=claim.status == ClaimStatus.handover_pending and (mine or claim.match.found_report.user_id == user.id) and claim.disputed_at is None,
                    unread_messages=unread, role=role, messages_blocked=claim.messages_blocked_by is not None)


def get_claim(db: Session, claim_id: uuid.UUID, user: User) -> Claim:
    claim = db.get(Claim, claim_id)
    if not claim or not (claim.claimant_user_id == user.id or _is_reviewer(claim, user)):
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Claim not found")  # existence is not revealed to others
    return claim


def apply_review(db: Session, claim: Claim, actor: User, new: str, note: str | None) -> None:
    """Shared by owners and admins. Records the change, notifies both sides and updates report statuses."""
    new_status = ClaimStatus(new)
    allowed = TRANSITIONS.get(claim.status, set()) | (ADMIN_EXTRA.get(claim.status, set()) if actor.role == UserRole.admin else set())
    if new not in allowed:
        if new == "completed":
            raise HTTPException(status.HTTP_409_CONFLICT, "A claim is completed only after the finder hands the item over and the claimant confirms receipt")
        raise HTTPException(status.HTTP_409_CONFLICT, f"A {claim.status.value.replace('_', ' ')} claim cannot change to {new}")
    forced = new_status == ClaimStatus.completed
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
    log_event(db, claim, actor, _role(claim, actor), "admin_completed" if forced else new)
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
    log_event(db, claim, user, "claimant", "submitted")
    notify(db, m.found_report.user_id, NotificationType.claim_received, "New claim received", f"Someone submitted a claim for '{m.found_report.title}'.",
           lost_id=m.lost_report_id, found_id=m.found_report_id, match_id=m.id)
    audit(db, user.id, "claim_submitted", "claim", claim.id)
    db.commit()
    return claim_out(claim, user, db)


def _list(db: Session, stmt, user: User, page: int, size: int) -> Page[ClaimOut]:
    rows = db.scalars(stmt.order_by(Claim.created_at.desc())).all()
    chunk = rows[(page - 1) * size: page * size]
    return Page(items=[claim_out(c, user, db) for c in chunk], total=len(rows), page=page, page_size=size, pages=max(1, math.ceil(len(rows) / size)))


@router.get("/mine", response_model=Page[ClaimOut])
def my_claims(page: int = Query(1, ge=1), page_size: int = Query(20, ge=1, le=50), user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return _list(db, select(Claim).where(Claim.claimant_user_id == user.id), user, page, page_size)


@router.get("/received", response_model=Page[ClaimOut])
def received_claims(page: int = Query(1, ge=1), page_size: int = Query(20, ge=1, le=50), user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    stmt = select(Claim).join(Match, Match.id == Claim.match_id).join(FoundItemReport, FoundItemReport.id == Match.found_report_id).where(FoundItemReport.user_id == user.id)
    return _list(db, stmt, user, page, page_size)


@router.get("/{claim_id}", response_model=ClaimOut)
def read_claim(claim_id: uuid.UUID, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return claim_out(get_claim(db, claim_id, user), user, db)


@router.patch("/{claim_id}/review", response_model=ClaimOut)
def review_claim(claim_id: uuid.UUID, body: ClaimReview, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    claim = get_claim(db, claim_id, user)
    if not _is_reviewer(claim, user):
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Only the report owner or an administrator can review this claim")
    apply_review(db, claim, user, body.status, body.note)
    db.commit()
    return claim_out(claim, user, db)


@router.post("/{claim_id}/respond", response_model=ClaimOut)
def respond(claim_id: uuid.UUID, body: ClaimRespond, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """The claimant adds details after more information was requested."""
    claim = get_claim(db, claim_id, user)
    if claim.claimant_user_id != user.id or claim.status != ClaimStatus.more_info:
        raise HTTPException(status.HTTP_409_CONFLICT, "No information was requested on this claim")
    claim.private_verification_details = f"{claim.private_verification_details or ''}\n{body.message.strip()}".strip()
    claim.status = ClaimStatus.under_review
    log_event(db, claim, user, "claimant", "responded")
    notify(db, claim.match.found_report.user_id, NotificationType.report_status_changed, "Claimant replied", f"More details were added to the claim on '{claim.match.found_report.title}'.",
           match_id=claim.match_id)
    audit(db, user.id, "claim_responded", "claim", claim.id)
    db.commit()
    return claim_out(claim, user, db)


@router.post("/{claim_id}/handover", response_model=ClaimOut)
def mark_handed_over(claim_id: uuid.UUID, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Step 1 of the return: the finder says the item was handed over. The claim is not complete until the claimant confirms."""
    claim = get_claim(db, claim_id, user)
    if claim.match.found_report.user_id != user.id:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Only the person who found the item can mark it as handed over")
    if claim.status != ClaimStatus.approved:
        raise HTTPException(status.HTTP_409_CONFLICT, "Only an approved claim can be marked as handed over")
    claim.status, claim.handed_over_at = ClaimStatus.handover_pending, datetime.now(timezone.utc)
    log_event(db, claim, user, "finder", "handover_pending")
    notify(db, claim.claimant_user_id, NotificationType.handover_update, "Please confirm you received your item", f"The finder marked '{claim.match.found_report.title}' as handed over. Confirm only if you really have it.",
           lost_id=claim.match.lost_report_id, found_id=claim.match.found_report_id, match_id=claim.match_id)
    audit(db, user.id, "claim_handover_marked", "claim", claim.id)
    db.commit()
    return claim_out(claim, user, db)


@router.post("/{claim_id}/confirm-receipt", response_model=ClaimOut)
def confirm_receipt(claim_id: uuid.UUID, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Step 2: only the claimant can complete the claim, and only after the finder marked the handover."""
    claim = get_claim(db, claim_id, user)
    if claim.claimant_user_id != user.id:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Only the claimant can confirm receipt")
    if claim.status != ClaimStatus.handover_pending:
        raise HTTPException(status.HTTP_409_CONFLICT, "The finder has not marked this item as handed over yet")
    m = claim.match
    claim.status, claim.received_at = ClaimStatus.completed, datetime.now(timezone.utc)
    m.lost_report.status = m.found_report.status = ReportStatus.resolved
    log_event(db, claim, user, "claimant", "completed")
    for uid in {claim.claimant_user_id, m.found_report.user_id}:
        notify(db, uid, NotificationType.item_resolved, "Item returned", f"'{m.found_report.title}' was returned. Both reports are now resolved.",
               lost_id=m.lost_report_id, found_id=m.found_report_id, match_id=m.id)
    audit(db, user.id, "claim_completed", "claim", claim.id)
    db.commit()
    return claim_out(claim, user, db)


@router.post("/{claim_id}/dispute", response_model=ClaimOut)
def dispute(claim_id: uuid.UUID, body: DisputeRequest, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Either person can flag a handover problem. Administrators are notified and can complete or reject the claim."""
    claim = get_claim(db, claim_id, user)
    if claim.status != ClaimStatus.handover_pending or claim.disputed_at is not None or _role(claim, user) == "admin":
        raise HTTPException(status.HTTP_409_CONFLICT, "This claim cannot be disputed")
    claim.disputed_at, claim.dispute_note = datetime.now(timezone.utc), body.note.strip()
    log_event(db, claim, user, _role(claim, user), "disputed")
    for admin in db.scalars(select(User).where(User.role == UserRole.admin, User.account_status == AccountStatus.active)):
        notify(db, admin.id, NotificationType.report_status_changed, "Handover dispute", f"A handover on '{claim.match.found_report.title}' needs review.", match_id=claim.match_id)
    audit(db, user.id, "claim_disputed", "claim", claim.id)
    db.commit()
    return claim_out(claim, user, db)


# ---------- claim messages ----------
@router.get("/{claim_id}/messages", response_model=list[MessageOut])
def list_messages(claim_id: uuid.UUID, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    claim = get_claim(db, claim_id, user)
    rows = db.scalars(select(ClaimMessage).where(ClaimMessage.claim_id == claim.id).order_by(ClaimMessage.created_at).limit(200)).all()
    now = datetime.now(timezone.utc)
    for r in rows:
        if r.sender_user_id != user.id and r.read_at is None:
            r.read_at = now
    db.commit()
    names = {"claimant": "Claimant", "finder": "Finder", "admin": "Administrator"}
    out = []
    for r in rows:
        role = "claimant" if r.sender_user_id == claim.claimant_user_id else "finder" if r.sender_user_id == claim.match.found_report.user_id else "admin"
        out.append(MessageOut(id=r.id, mine=r.sender_user_id == user.id, sender_name=names[role], sender_role=role, body=r.body, created_at=r.created_at, read=r.read_at is not None))
    return out


@router.post("/{claim_id}/messages", response_model=MessageOut, status_code=status.HTTP_201_CREATED)
def send_message(claim_id: uuid.UUID, body: MessageCreate, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    claim = get_claim(db, claim_id, user)
    if claim.status not in ACTIVE:
        raise HTTPException(status.HTTP_409_CONFLICT, "Messages are closed for this claim")
    if claim.messages_blocked_by and _role(claim, user) != "admin":
        raise HTTPException(status.HTTP_409_CONFLICT, "Messaging was stopped on this claim. Contact an administrator if this is a problem")
    text = body.body.strip()
    if not text:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "Write a message first")
    msg = ClaimMessage(claim_id=claim.id, sender_user_id=user.id, body=text)
    db.add(msg)
    db.flush()
    others = {claim.claimant_user_id, claim.match.found_report.user_id} - {user.id}
    for uid in others:
        notify(db, uid, NotificationType.claim_message, "New message on a claim", f"You have a new message about '{claim.match.found_report.title}'.", match_id=claim.match_id)
    db.commit()
    role = _role(claim, user)
    return MessageOut(id=msg.id, mine=True, sender_name="You", sender_role=role, body=msg.body, created_at=msg.created_at, read=False)


@router.post("/{claim_id}/messages/{message_id}/report", status_code=status.HTTP_202_ACCEPTED)
def report_message(claim_id: uuid.UUID, message_id: uuid.UUID, body: DisputeRequest, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Flag a message from the other person as abusive. Administrators are notified; the message stays in the record."""
    claim = get_claim(db, claim_id, user)
    msg = db.get(ClaimMessage, message_id)
    if not msg or msg.claim_id != claim.id or msg.sender_user_id == user.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Message not found")
    db.add(MessageReport(message_id=msg.id, reporter_user_id=user.id, reason=body.note.strip()))
    for admin in db.scalars(select(User).where(User.role == UserRole.admin, User.account_status == AccountStatus.active)):
        notify(db, admin.id, NotificationType.report_status_changed, "Message reported", "A claim message was reported as abusive.", match_id=claim.match_id)
    audit(db, user.id, "claim_message_reported", "claim_message", msg.id)
    db.commit()
    return {"message": "Reported. An administrator will review it."}


@router.post("/{claim_id}/block-messages", response_model=ClaimOut)
def block_messages(claim_id: uuid.UUID, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Either participant can stop further messages on a claim. The claim itself continues, and administrators can still write."""
    claim = get_claim(db, claim_id, user)
    if _role(claim, user) == "admin" or claim.messages_blocked_by:
        raise HTTPException(status.HTTP_409_CONFLICT, "Messaging is already stopped or cannot be stopped by you")
    claim.messages_blocked_by = user.id
    audit(db, user.id, "claim_messages_blocked", "claim", claim.id)
    db.commit()
    return claim_out(claim, user, db)
