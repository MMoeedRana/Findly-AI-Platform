"""Saved searches. A new report that matches a saved filter produces one notification for the saver. No private data is involved."""

import uuid

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.database import get_db
from app.deps import get_current_user
from app.models import ItemCategory, Notification, NotificationType, SavedSearch, User
from app.services.records import notify
from app.services.reports import model_for

router = APIRouter(prefix="/saved-searches", tags=["saved-searches"])
MAX_PER_USER = 20


class SavedSearchIn(BaseModel):
    name: str = Field(min_length=1, max_length=60)
    kind: str = Field(pattern="^(lost|found)$")
    q: str | None = Field(default=None, max_length=100)
    category_id: uuid.UUID | None = None
    exclude_category_id: uuid.UUID | None = None
    color: str | None = Field(default=None, max_length=40)
    location: str | None = Field(default=None, max_length=100)
    notify: bool = True


def _out(s: SavedSearch) -> dict:
    return {"id": s.id, "name": s.name, "kind": s.kind, "q": s.q, "category_id": s.category_id, "exclude_category_id": s.exclude_category_id, "color": s.color,
            "location": s.location, "notify": s.notify, "created_at": s.created_at}


@router.get("")
def list_saved(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return [_out(s) for s in db.scalars(select(SavedSearch).where(SavedSearch.user_id == user.id).order_by(SavedSearch.created_at.desc()))]


@router.post("", status_code=status.HTTP_201_CREATED)
def create_saved(body: SavedSearchIn, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    if db.scalar(select(func.count(SavedSearch.id)).where(SavedSearch.user_id == user.id)) >= MAX_PER_USER:
        raise HTTPException(status.HTTP_409_CONFLICT, f"You can save at most {MAX_PER_USER} searches")
    for cid in (body.category_id, body.exclude_category_id):
        if cid and not db.get(ItemCategory, cid):
            raise HTTPException(422, "Unknown category")
    s = SavedSearch(user_id=user.id, **body.model_dump(), )
    s.name, s.q = body.name.strip(), (body.q or "").strip() or None
    db.add(s)
    db.commit()
    return _out(s)


@router.patch("/{search_id}")
def toggle_saved(search_id: uuid.UUID, body: dict, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    s = db.get(SavedSearch, search_id)
    if not s or s.user_id != user.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Saved search not found")
    if isinstance(body.get("notify"), bool):
        s.notify = body["notify"]
    db.commit()
    return _out(s)


@router.delete("/{search_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_saved(search_id: uuid.UUID, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    s = db.get(SavedSearch, search_id)
    if not s or s.user_id != user.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Saved search not found")
    db.delete(s)
    db.commit()


def _matches(s: SavedSearch, report) -> bool:
    if s.category_id and report.category_id != s.category_id:
        return False
    if s.exclude_category_id and report.category_id == s.exclude_category_id:
        return False
    if s.color and s.color.lower() != (report.color or "").lower():
        return False
    if s.location and s.location.lower() not in (report.approximate_location or "").lower():
        return False
    if s.q:
        hay = " ".join(filter(None, [report.title, report.description, report.brand, report.color])).lower()
        if not all(w in hay for w in s.q.lower().split()):
            return False
    return True


def notify_saved_searches(db: Session, kind: str, report_id: uuid.UUID) -> int:
    """Called once after a report is created. A user is notified at most once per report and never about their own report."""
    report = db.get(model_for(kind), report_id)
    if not report:
        return 0
    sent = 0
    rel = {"related_lost_report_id" if kind == "lost" else "related_found_report_id": report.id}
    for s in db.scalars(select(SavedSearch).where(SavedSearch.kind == kind, SavedSearch.notify.is_(True), SavedSearch.user_id != report.user_id)):
        if not _matches(s, report):
            continue
        if db.scalar(select(Notification.id).where(Notification.user_id == s.user_id, Notification.notification_type == NotificationType.saved_search_match,
                                                   *(getattr(Notification, k) == v for k, v in rel.items()))):
            continue  # already told this user about this report
        notify(db, s.user_id, NotificationType.saved_search_match, "New report matches a saved search", f"A new {kind} report matches your saved search '{s.name}'.",
               lost_id=report.id if kind == "lost" else None, found_id=report.id if kind == "found" else None)
        sent += 1
    db.commit()
    return sent
