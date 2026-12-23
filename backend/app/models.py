"""SQLAlchemy models for Findly AI.

Embeddings are intentionally not stored yet. Phase 2 adds an optional pgvector
column (with a Python cosine-similarity fallback) via a separate migration.
"""

import enum
import uuid
from datetime import date, datetime

from sqlalchemy import JSON, Boolean, CheckConstraint, Date, DateTime, Enum, Float, ForeignKey, Index, Integer, String, Text, UniqueConstraint, Uuid, func
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base


class UserRole(str, enum.Enum):
    user = "user"
    admin = "admin"


class AccountStatus(str, enum.Enum):
    active = "active"
    suspended = "suspended"


class ReportStatus(str, enum.Enum):
    pending_review = "pending_review"
    active = "active"
    matched = "matched"
    claimed = "claimed"
    resolved = "resolved"
    closed = "closed"
    hidden = "hidden"


class ReportType(str, enum.Enum):
    lost = "lost"
    found = "found"


class EmbeddingStatus(str, enum.Enum):
    pending = "pending"
    processing = "processing"
    done = "done"
    partial = "partial"  # matching ran but at least one model step failed
    failed = "failed"


class MatchStatus(str, enum.Enum):
    suggested = "suggested"
    valid = "valid"
    invalid = "invalid"
    claimed = "claimed"
    dismissed = "dismissed"


class ClaimStatus(str, enum.Enum):
    pending = "pending"
    under_review = "under_review"
    more_info = "more_info"
    approved = "approved"
    handover_pending = "handover_pending"
    rejected = "rejected"
    completed = "completed"


class NotificationType(str, enum.Enum):
    match_found = "match_found"
    claim_received = "claim_received"
    claim_approved = "claim_approved"
    claim_rejected = "claim_rejected"
    more_info_requested = "more_info_requested"
    report_status_changed = "report_status_changed"
    item_resolved = "item_resolved"
    handover_update = "handover_update"
    claim_message = "claim_message"
    saved_search_match = "saved_search_match"


def _enum(e: type[enum.Enum], name: str) -> Enum:
    return Enum(e, name=name, native_enum=False, length=32, values_callable=lambda x: [m.value for m in x])


class TimestampMixin:
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())


class User(TimestampMixin, Base):
    __tablename__ = "users"
    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    full_name: Mapped[str] = mapped_column(String(80))
    email: Mapped[str] = mapped_column(String(254), unique=True, index=True)
    password_hash: Mapped[str] = mapped_column(String(255))
    role: Mapped[UserRole] = mapped_column(_enum(UserRole, "user_role"), default=UserRole.user)
    profile_image: Mapped[str | None] = mapped_column(String(500))
    account_status: Mapped[AccountStatus] = mapped_column(_enum(AccountStatus, "account_status"), default=AccountStatus.active)
    phone: Mapped[str | None] = mapped_column(String(20))  # private, never public
    preferences: Mapped[dict | None] = mapped_column(JSON)
    is_demo: Mapped[bool] = mapped_column(Boolean, default=False)
    lost_reports: Mapped[list["LostItemReport"]] = relationship(back_populates="owner")
    found_reports: Mapped[list["FoundItemReport"]] = relationship(back_populates="owner")


class ItemCategory(Base):
    __tablename__ = "item_categories"
    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    name: Mapped[str] = mapped_column(String(60), unique=True)
    description: Mapped[str | None] = mapped_column(String(255))
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)


class _ReportColumns(TimestampMixin):
    """Columns shared by lost and found reports."""

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    title: Mapped[str] = mapped_column(String(100))
    description: Mapped[str] = mapped_column(Text)
    brand: Mapped[str | None] = mapped_column(String(60))
    color: Mapped[str] = mapped_column(String(30), index=True)
    distinguishing_features: Mapped[str | None] = mapped_column(Text)
    approximate_location: Mapped[str] = mapped_column(String(120))
    latitude: Mapped[float | None] = mapped_column(Float)  # private, never exposed publicly
    longitude: Mapped[float | None] = mapped_column(Float)  # private, never exposed publicly
    status: Mapped[ReportStatus] = mapped_column(_enum(ReportStatus, "report_status"), default=ReportStatus.active, index=True)
    processing_status: Mapped[EmbeddingStatus] = mapped_column(_enum(EmbeddingStatus, "processing_status"), default=EmbeddingStatus.pending)
    processing_error: Mapped[str | None] = mapped_column(String(255))
    text_embedding: Mapped[list | None] = mapped_column(JSON)
    text_embedding_model: Mapped[str | None] = mapped_column(String(120))
    is_demo: Mapped[bool] = mapped_column(Boolean, default=False)


class LostItemReport(_ReportColumns, Base):
    __tablename__ = "lost_item_reports"
    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="RESTRICT"), index=True)
    category_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("item_categories.id"), index=True)
    lost_date: Mapped[date] = mapped_column(Date, index=True)
    additional_details: Mapped[str | None] = mapped_column(Text)
    owner: Mapped[User] = relationship(back_populates="lost_reports")
    category: Mapped[ItemCategory] = relationship()
    images: Mapped[list["ItemImage"]] = relationship(back_populates="lost_report", cascade="all, delete-orphan")


class FoundItemReport(_ReportColumns, Base):
    __tablename__ = "found_item_reports"
    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="RESTRICT"), index=True)
    category_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("item_categories.id"), index=True)
    found_date: Mapped[date] = mapped_column(Date, index=True)
    private_verification_details: Mapped[str | None] = mapped_column(Text)  # never public
    owner: Mapped[User] = relationship(back_populates="found_reports")
    category: Mapped[ItemCategory] = relationship()
    images: Mapped[list["ItemImage"]] = relationship(back_populates="found_report", cascade="all, delete-orphan")


class ItemImage(Base):
    __tablename__ = "item_images"
    __table_args__ = (
        CheckConstraint(
            "(report_type = 'lost' AND lost_report_id IS NOT NULL AND found_report_id IS NULL) OR "
            "(report_type = 'found' AND found_report_id IS NOT NULL AND lost_report_id IS NULL)",
            name="ck_item_images_one_report",
        ),
    )
    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    report_type: Mapped[ReportType] = mapped_column(_enum(ReportType, "report_type"))
    lost_report_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("lost_item_reports.id", ondelete="CASCADE"), index=True)
    found_report_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("found_item_reports.id", ondelete="CASCADE"), index=True)
    image_url: Mapped[str] = mapped_column(String(500))
    storage_key: Mapped[str] = mapped_column(String(255))
    image_mime_type: Mapped[str] = mapped_column(String(50))
    image_size: Mapped[int] = mapped_column(Integer)
    phash: Mapped[str | None] = mapped_column(String(16), index=True)  # perceptual hash, for duplicate detection only
    embedding: Mapped[list | None] = mapped_column(JSON)  # normalized vector; pgvector is a future optimization
    embedding_model: Mapped[str | None] = mapped_column(String(120))
    image_embedding_status: Mapped[EmbeddingStatus] = mapped_column(_enum(EmbeddingStatus, "embedding_status"), default=EmbeddingStatus.pending)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    lost_report: Mapped[LostItemReport | None] = relationship(back_populates="images")
    found_report: Mapped[FoundItemReport | None] = relationship(back_populates="images")


class Match(TimestampMixin, Base):
    __tablename__ = "matches"
    __table_args__ = (UniqueConstraint("lost_report_id", "found_report_id", name="uq_matches_pair"), Index("ix_matches_combined", "combined_similarity"))
    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    lost_report_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("lost_item_reports.id", ondelete="CASCADE"), index=True)
    found_report_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("found_item_reports.id", ondelete="CASCADE"), index=True)
    image_similarity: Mapped[float | None] = mapped_column(Float)
    text_similarity: Mapped[float | None] = mapped_column(Float)
    attribute_similarity: Mapped[float | None] = mapped_column(Float)
    location_similarity: Mapped[float | None] = mapped_column(Float)
    combined_similarity: Mapped[float | None] = mapped_column(Float)
    match_status: Mapped[MatchStatus] = mapped_column(_enum(MatchStatus, "match_status"), default=MatchStatus.suggested, index=True)
    explanation: Mapped[str | None] = mapped_column(Text)
    lost_report: Mapped[LostItemReport] = relationship()
    found_report: Mapped[FoundItemReport] = relationship()


class Claim(TimestampMixin, Base):
    __tablename__ = "claims"
    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    match_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("matches.id", ondelete="RESTRICT"), index=True)
    claimant_user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="RESTRICT"), index=True)
    message: Mapped[str] = mapped_column(Text)
    private_verification_details: Mapped[str | None] = mapped_column(Text)  # reviewers only
    status: Mapped[ClaimStatus] = mapped_column(_enum(ClaimStatus, "claim_status"), default=ClaimStatus.pending, index=True)
    admin_notes: Mapped[str | None] = mapped_column(Text)  # reviewer message, visible to the claimant
    handed_over_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))  # finder says the item was handed over
    received_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))  # claimant confirms they received it
    disputed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    dispute_note: Mapped[str | None] = mapped_column(Text)
    messages_blocked_by: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"))  # one participant stopped the conversation
    match: Mapped[Match] = relationship()
    claimant: Mapped[User] = relationship(foreign_keys=[claimant_user_id])
    events: Mapped[list["ClaimEvent"]] = relationship(order_by="ClaimEvent.created_at", back_populates="claim", cascade="all, delete-orphan", lazy="selectin")


class ClaimEvent(Base):
    """Append-only history of claim status changes. Rows are only ever inserted."""
    __tablename__ = "claim_events"
    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    claim_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("claims.id", ondelete="CASCADE"), index=True)
    actor_user_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"))
    actor_role: Mapped[str] = mapped_column(String(16))  # claimant | finder | admin | system
    event: Mapped[str] = mapped_column(String(40))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    claim: Mapped[Claim] = relationship(back_populates="events")


class ClaimMessage(Base):
    """Messages inside a claim. Only the claimant, the finder and administrators can read or write them."""
    __tablename__ = "claim_messages"
    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    claim_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("claims.id", ondelete="CASCADE"), index=True)
    sender_user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    body: Mapped[str] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    read_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    sender: Mapped[User] = relationship()


class Notification(Base):
    __tablename__ = "notifications"
    __table_args__ = (Index("ix_notifications_user_unread", "user_id", "is_read"),)
    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    title: Mapped[str] = mapped_column(String(120))
    message: Mapped[str] = mapped_column(String(500))
    notification_type: Mapped[NotificationType] = mapped_column(_enum(NotificationType, "notification_type"))
    related_lost_report_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("lost_item_reports.id", ondelete="SET NULL"))
    related_found_report_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("found_item_reports.id", ondelete="SET NULL"))
    related_match_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("matches.id", ondelete="SET NULL"))
    is_read: Mapped[bool] = mapped_column(Boolean, default=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class AuditLog(Base):
    __tablename__ = "audit_logs"
    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    actor_user_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"), index=True)
    action: Mapped[str] = mapped_column(String(80), index=True)
    entity_type: Mapped[str] = mapped_column(String(40))
    entity_id: Mapped[uuid.UUID | None] = mapped_column(Uuid)
    event_metadata: Mapped[dict | None] = mapped_column("metadata", JSON)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class PlatformSetting(Base):
    """Admin-editable settings stored as JSON, one row per key (currently only "branding")."""
    __tablename__ = "platform_settings"
    key: Mapped[str] = mapped_column(String(40), primary_key=True)
    value: Mapped[dict] = mapped_column(JSON)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())


class ProcessingJob(Base):
    """Database-backed queue for AI processing. A separate worker (or the API in inline mode) claims queued rows."""
    __tablename__ = "processing_jobs"
    __table_args__ = (Index("ix_processing_jobs_queue", "status", "created_at"),)
    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    kind: Mapped[str] = mapped_column(String(8))  # lost | found
    report_id: Mapped[uuid.UUID] = mapped_column(Uuid, index=True)
    status: Mapped[str] = mapped_column(String(16), default="queued", index=True)  # queued | running | done | failed
    attempts: Mapped[int] = mapped_column(Integer, default=0)
    max_attempts: Mapped[int] = mapped_column(Integer, default=3)
    last_error: Mapped[str | None] = mapped_column(String(255))  # short reason, never a stack trace
    locked_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    finished_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class SavedSearch(Base):
    """A user's saved filter. When a new report matches it, the user gets one notification (unless they turned this off)."""
    __tablename__ = "saved_searches"
    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    name: Mapped[str] = mapped_column(String(60))
    kind: Mapped[str] = mapped_column(String(8))  # lost | found: the type of report to watch for
    q: Mapped[str | None] = mapped_column(String(100))
    category_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("item_categories.id", ondelete="SET NULL"))
    exclude_category_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("item_categories.id", ondelete="SET NULL"))
    color: Mapped[str | None] = mapped_column(String(40))
    location: Mapped[str | None] = mapped_column(String(100))
    notify: Mapped[bool] = mapped_column(Boolean, default=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class MessageReport(Base):
    """A participant reports a claim message as abusive. Administrators review these."""
    __tablename__ = "message_reports"
    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    message_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("claim_messages.id", ondelete="CASCADE"), index=True)
    reporter_user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    reason: Mapped[str] = mapped_column(String(300))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
