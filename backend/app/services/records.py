"""Helpers that write notifications and audit-log rows. Callers commit."""

import uuid

from sqlalchemy.orm import Session

from app.models import AuditLog, Notification, NotificationType, User

N = NotificationType
# Preference switches on the settings page. Types not listed here (disputes, account notices) are always delivered.
PREF_KEYS = {N.match_found: "match", N.claim_received: "claim", N.claim_approved: "claim", N.claim_rejected: "claim", N.more_info_requested: "claim", N.handover_update: "claim",
             N.claim_message: "claim", N.item_resolved: "claim", N.saved_search_match: "saved"}


def notify(db: Session, user_id: uuid.UUID, ntype: NotificationType, title: str, message: str, *, lost_id=None, found_id=None, match_id=None) -> None:
    user = db.get(User, user_id)
    key = PREF_KEYS.get(ntype)
    if user and key and (user.preferences or {}).get(key) is False:
        return  # the user turned this kind of notification off
    db.add(Notification(user_id=user_id, notification_type=ntype, title=title, message=message,
                        related_lost_report_id=lost_id, related_found_report_id=found_id, related_match_id=match_id))


def audit(db: Session, actor_id: uuid.UUID | None, action: str, entity_type: str, entity_id: uuid.UUID | None = None, meta: dict | None = None) -> None:
    db.add(AuditLog(actor_user_id=actor_id, action=action, entity_type=entity_type, entity_id=entity_id, event_metadata=meta))
