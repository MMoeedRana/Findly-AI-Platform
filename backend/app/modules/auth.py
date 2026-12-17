"""Authentication: registration, login (httpOnly cookie), logout, password reset."""

import logging
import uuid

from fastapi import APIRouter, Depends, HTTPException, Response, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.config import get_settings
from app.database import get_db
from app.deps import COOKIE_NAME, get_current_user
from app.models import AccountStatus, User
from app.schemas import ForgotRequest, LoginRequest, ResetRequest, UserCreate, UserOut
from app.security import RateLimiter, create_access_token, create_reset_token, decode_token, hash_password, verify_password
from app.services.emailer import email_configured, send_email
from app.services.records import audit

router = APIRouter(prefix="/auth", tags=["auth"])
log = logging.getLogger("findly.auth")
login_limit = RateLimiter(10, 60)
register_limit = RateLimiter(10, 60)
forgot_limit = RateLimiter(5, 60)


def _set_cookie(response: Response, user: User) -> None:
    s = get_settings()
    response.set_cookie(COOKIE_NAME, create_access_token(str(user.id)), httponly=True, samesite="lax", secure=s.cookie_secure,
                        max_age=s.access_token_expire_minutes * 60, path="/")


@router.post("/register", response_model=UserOut, status_code=status.HTTP_201_CREATED, dependencies=[Depends(register_limit)])
def register(body: UserCreate, response: Response, db: Session = Depends(get_db)):
    email = body.email.lower()
    if db.scalar(select(User.id).where(User.email == email)):
        raise HTTPException(status.HTTP_409_CONFLICT, "An account with this email already exists")
    user = User(full_name=body.full_name.strip(), email=email, password_hash=hash_password(body.password))
    db.add(user)
    db.commit()
    _set_cookie(response, user)
    return user


@router.post("/login", response_model=UserOut, dependencies=[Depends(login_limit)])
def login(body: LoginRequest, response: Response, db: Session = Depends(get_db)):
    user = db.scalar(select(User).where(User.email == body.email.lower()))
    if not user or not verify_password(body.password, user.password_hash):
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Invalid email or password")
    if user.account_status != AccountStatus.active:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "This account is suspended")
    _set_cookie(response, user)
    return user


@router.post("/logout", status_code=status.HTTP_204_NO_CONTENT)
def logout(response: Response):
    response.delete_cookie(COOKIE_NAME, path="/")


@router.get("/me", response_model=UserOut)
def me(user: User = Depends(get_current_user)):
    return user


@router.post("/forgot-password", dependencies=[Depends(forgot_limit)])
def forgot_password(body: ForgotRequest, db: Session = Depends(get_db)):
    """Always answers the same way so account existence is not revealed. Emails need SMTP settings."""
    user = db.scalar(select(User).where(User.email == body.email.lower()))
    if user and user.account_status == AccountStatus.active and email_configured():
        link = f"{get_settings().frontend_url}/reset-password?token={create_reset_token(str(user.id), user.password_hash)}"
        send_email(user.email, "Reset your Findly AI password", f"Open this link to choose a new password (valid for a short time):\n{link}")
    return {"message": "If an account exists for this email, a reset link will be sent.", "email_configured": email_configured()}


@router.post("/reset-password")
def reset_password(body: ResetRequest, db: Session = Depends(get_db)):
    data = decode_token(body.token, "reset")
    user = db.get(User, uuid.UUID(data["sub"])) if data else None
    if not user or user.password_hash[-12:] != data["fp"]:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "This reset link is invalid or has expired")
    user.password_hash = hash_password(body.password)
    audit(db, user.id, "password_reset", "user", user.id)
    db.commit()
    return {"message": "Password updated. You can now log in."}
