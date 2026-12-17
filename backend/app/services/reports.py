"""Shared report helpers: model lookup, privacy-aware serialization and background processing."""

import logging
import uuid

from fastapi import HTTPException, status
from sqlalchemy.orm import Session

from app import database
from app.models import FoundItemReport, LostItemReport, ReportStatus, User, UserRole
from app.schemas import ImageOut, ReportOut
from app.services import embeddings
from app.services.matching import process_report

log = logging.getLogger("findly.processing")
PUBLIC_STATUSES = (ReportStatus.active, ReportStatus.matched, ReportStatus.claimed, ReportStatus.resolved)
EDITABLE = (ReportStatus.active, ReportStatus.pending_review, ReportStatus.matched)


def model_for(kind: str):
    return LostItemReport if kind == "lost" else FoundItemReport


def is_admin(user: User | None) -> bool:
    return bool(user and user.role == UserRole.admin)


def can_view(report, user: User | None) -> bool:
    return report.status in PUBLIC_STATUSES or bool(user and (report.user_id == user.id or is_admin(user)))


def get_report(db: Session, kind: str, report_id: uuid.UUID):
    report = db.get(model_for(kind), report_id)
    if not report:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Report not found")
    return report


def get_owned(db: Session, kind: str, report_id: uuid.UUID, user: User):
    report = get_report(db, kind, report_id)
    if report.user_id != user.id:  # report existence is not hidden from owners only, but changes are
        raise HTTPException(status.HTTP_403_FORBIDDEN, "You can only manage your own reports")
    return report


def to_out(report, kind: str, viewer: User | None = None) -> ReportOut:
    """Public fields for everyone. Coordinates, private details and processing info only for owner or admin."""
    owner = bool(viewer and report.user_id == viewer.id)
    privileged = owner or is_admin(viewer)
    return ReportOut(
        id=report.id, kind=kind, title=report.title, description=report.description, category_id=report.category_id,
        category=report.category.name, brand=report.brand, color=report.color,
        distinguishing_features=report.distinguishing_features, approximate_location=report.approximate_location,
        date=report.lost_date if kind == "lost" else report.found_date, status=report.status, created_at=report.created_at,
        images=[ImageOut(id=i.id, url=f"/api/v1/images/{i.id}/file") for i in report.images], is_owner=owner,
        processing_status=report.processing_status.value if privileged else None,
        processing_error=report.processing_error if privileged else None,
        latitude=report.latitude if privileged else None, longitude=report.longitude if privileged else None,
        private_details=(report.additional_details if kind == "lost" else report.private_verification_details) if privileged else None,
        owner_name=report.owner.full_name if privileged else None,
    )


def run_processing(kind: str, report_id: uuid.UUID) -> None:
    """Background task: embeddings, matching and notifications. Failures are recorded on the report, never hidden."""
    db = database.SessionLocal()
    try:
        process_report(db, kind, report_id, embeddings.get_embedder())
    except Exception as exc:
        log.exception("Processing failed for %s report", kind)
        db.rollback()
        report = db.get(model_for(kind), report_id)
        if report:
            report.processing_status = "failed"
            report.processing_error = f"Processing error: {type(exc).__name__}"
            db.commit()
    finally:
        db.close()
