"""Pydantic schemas. Password hashes and private verification data never appear in public schemas."""

import uuid
from datetime import date, datetime

from pydantic import BaseModel, ConfigDict, EmailStr, Field

from app.models import AccountStatus, ClaimStatus, ReportStatus, UserRole


class ORMModel(BaseModel):
    model_config = ConfigDict(from_attributes=True)


class UserCreate(BaseModel):
    full_name: str = Field(min_length=2, max_length=80)
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)


class UserPublic(ORMModel):
    id: uuid.UUID
    full_name: str
    email: EmailStr
    role: UserRole
    account_status: AccountStatus
    profile_image: str | None = None
    created_at: datetime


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


class FoundReportCreate(ReportBase):
    found_date: date
    private_verification_details: str | None = Field(default=None, max_length=500)


class ReportPublic(ORMModel):
    """Public view: no coordinates and no private verification details."""

    id: uuid.UUID
    title: str
    description: str
    brand: str | None
    color: str
    approximate_location: str
    status: ReportStatus
    created_at: datetime


class ClaimCreate(BaseModel):
    match_id: uuid.UUID
    message: str = Field(min_length=10, max_length=1000)
    private_verification_details: str | None = Field(default=None, max_length=1000)


class ClaimPublic(ORMModel):
    id: uuid.UUID
    match_id: uuid.UUID
    status: ClaimStatus
    created_at: datetime
