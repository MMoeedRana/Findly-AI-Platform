"""Pydantic schemas. Password hashes, coordinates and private verification data never appear in public output."""

import uuid
from datetime import date, datetime
from typing import Generic, Literal, TypeVar

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator

from app.models import AccountStatus, ClaimStatus, MatchStatus, ReportStatus, UserRole

T = TypeVar("T")
Kind = Literal["lost", "found"]


class ORMModel(BaseModel):
    model_config = ConfigDict(from_attributes=True)


class Page(BaseModel, Generic[T]):
    items: list[T]
    total: int
    page: int
    page_size: int
    pages: int


# ---------- auth and users ----------
def _strong(v: str) -> str:
    if not any(c.isalpha() for c in v) or not any(c.isdigit() for c in v):
        raise ValueError("Password must contain a letter and a number")
    return v


class UserCreate(BaseModel):
    full_name: str = Field(min_length=2, max_length=80)
    email: EmailStr
    password: str = Field(min_length=8, max_length=72)
    _check = field_validator("password")(_strong)


class LoginRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=1, max_length=72)


class ForgotRequest(BaseModel):
    email: EmailStr


class ResetRequest(BaseModel):
    token: str = Field(min_length=10)
    password: str = Field(min_length=8, max_length=72)
    _check = field_validator("password")(_strong)


class PasswordChange(BaseModel):
    current_password: str = Field(max_length=72)
    new_password: str = Field(min_length=8, max_length=72)
    _check = field_validator("new_password")(_strong)


class UserOut(ORMModel):
    id: uuid.UUID
    full_name: str
    email: EmailStr
    role: UserRole
    account_status: AccountStatus
    profile_image: str | None = None
    phone: str | None = None
    preferences: dict | None = None
    created_at: datetime


class UserUpdate(BaseModel):
    full_name: str | None = Field(default=None, min_length=2, max_length=80)
    phone: str | None = Field(default=None, max_length=20, pattern=r"^[0-9+\-\s]*$")
    preferences: dict[str, bool] | None = None


class AdminUserOut(ORMModel):
    id: uuid.UUID
    full_name: str
    email: EmailStr
    role: UserRole
    account_status: AccountStatus
    created_at: datetime
    report_count: int = 0


# ---------- reports ----------
def _check_date(d: date | None) -> date | None:
    if d is None:
        return d
    if d > date.today():
        raise ValueError("Date cannot be in the future")
    if d < date(2020, 1, 1):
        raise ValueError("Date is too far in the past")
    return d


class ReportBase(BaseModel):
    title: str = Field(min_length=3, max_length=100)
    description: str = Field(min_length=10, max_length=1000)
    category_id: uuid.UUID
    brand: str | None = Field(default=None, max_length=60)
    color: str = Field(min_length=1, max_length=30)
    distinguishing_features: str | None = Field(default=None, max_length=500)
    approximate_location: str = Field(min_length=3, max_length=120)
    latitude: float | None = Field(default=None, ge=-90, le=90)
    longitude: float | None = Field(default=None, ge=-180, le=180)


class LostReportCreate(ReportBase):
    lost_date: date
    additional_details: str | None = Field(default=None, max_length=500)

    _d = field_validator("lost_date")(_check_date)


class FoundReportCreate(ReportBase):
    found_date: date
    private_verification_details: str | None = Field(default=None, max_length=500)

    _d = field_validator("found_date")(_check_date)


class LostReportUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=3, max_length=100)
    description: str | None = Field(default=None, min_length=10, max_length=1000)
    category_id: uuid.UUID | None = None
    brand: str | None = Field(default=None, max_length=60)
    color: str | None = Field(default=None, min_length=1, max_length=30)
    distinguishing_features: str | None = Field(default=None, max_length=500)
    approximate_location: str | None = Field(default=None, min_length=3, max_length=120)
    latitude: float | None = Field(default=None, ge=-90, le=90)
    longitude: float | None = Field(default=None, ge=-180, le=180)
    lost_date: date | None = None
    additional_details: str | None = Field(default=None, max_length=500)
    _d = field_validator("lost_date")(_check_date)


class FoundReportUpdate(LostReportUpdate):
    found_date: date | None = None
    private_verification_details: str | None = Field(default=None, max_length=500)
    _f = field_validator("found_date")(_check_date)


class CloseRequest(BaseModel):
    resolution: Literal["resolved", "closed"] = "closed"


class ImageOut(BaseModel):
    id: uuid.UUID
    url: str


class ReportOut(BaseModel):
    """Public fields are always set. Owner-only fields are None for everyone else."""

    id: uuid.UUID
    kind: Kind
    title: str
    description: str
    category_id: uuid.UUID
    category: str
    brand: str | None
    color: str
    distinguishing_features: str | None
    approximate_location: str
    date: date
    status: ReportStatus
    created_at: datetime
    images: list[ImageOut]
    is_owner: bool = False
    processing_status: str | None = None
    processing_error: str | None = None
    latitude: float | None = None
    longitude: float | None = None
    private_details: str | None = None
    owner_name: str | None = None


# ---------- matches ----------
class MatchOut(BaseModel):
    id: uuid.UUID
    lost: ReportOut
    found: ReportOut
    image_similarity: float | None
    text_similarity: float | None
    attribute_similarity: float | None
    location_similarity: float | None
    combined_similarity: float | None
    level: Literal["strong", "potential", "low"]
    match_status: MatchStatus
    explanation: str | None
    my_role: Literal["lost_owner", "found_owner", "admin"]
    my_claim_status: ClaimStatus | None = None
    created_at: datetime


# ---------- claims ----------
class ClaimCreate(BaseModel):
    match_id: uuid.UUID
    message: str = Field(min_length=10, max_length=1000)
    private_verification_details: str | None = Field(default=None, max_length=1000)


class ClaimReview(BaseModel):
    status: Literal["under_review", "more_info", "approved", "rejected", "completed"]
    note: str | None = Field(default=None, max_length=500)


class ClaimRespond(BaseModel):
    message: str = Field(min_length=3, max_length=1000)


class ClaimEventOut(BaseModel):
    event: str
    actor_role: str
    created_at: datetime


class ClaimOut(BaseModel):
    id: uuid.UUID
    match_id: uuid.UUID
    item_title: str
    status: ClaimStatus
    message: str
    private_verification_details: str | None
    reviewer_note: str | None
    claimant_name: str | None
    can_review: bool
    created_at: datetime
    updated_at: datetime
    timeline: list[ClaimEventOut] = []
    handed_over_at: datetime | None = None
    received_at: datetime | None = None
    disputed: bool = False
    dispute_note: str | None = None
    can_mark_handover: bool = False
    can_confirm_receipt: bool = False
    can_dispute: bool = False
    unread_messages: int = 0
    messages_blocked: bool = False
    role: Literal["claimant", "finder", "admin"] = "claimant"


class DisputeRequest(BaseModel):
    note: str = Field(min_length=5, max_length=500)


class MessageCreate(BaseModel):
    body: str = Field(min_length=1, max_length=1000)


class MessageOut(BaseModel):
    id: uuid.UUID
    mine: bool
    sender_name: str
    sender_role: Literal["claimant", "finder", "admin"]
    body: str
    created_at: datetime
    read: bool


class NotificationOut(ORMModel):
    id: uuid.UUID
    title: str
    message: str
    notification_type: str
    related_lost_report_id: uuid.UUID | None
    related_found_report_id: uuid.UUID | None
    related_match_id: uuid.UUID | None
    is_read: bool
    created_at: datetime
