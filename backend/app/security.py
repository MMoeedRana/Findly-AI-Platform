import time
from collections import defaultdict, deque
from datetime import datetime, timedelta, timezone

import bcrypt
import jwt
from fastapi import HTTPException, Request, status

from app.config import get_settings

ALGORITHM = "HS256"


def hash_password(password: str) -> str:
    return bcrypt.hashpw(password.encode()[:72], bcrypt.gensalt()).decode()


def verify_password(password: str, hashed: str) -> bool:
    try:
        return bcrypt.checkpw(password.encode()[:72], hashed.encode())
    except ValueError:
        return False


def _encode(payload: dict, minutes: int) -> str:
    s = get_settings()
    exp = datetime.now(timezone.utc) + timedelta(minutes=minutes)
    return jwt.encode({**payload, "exp": exp}, s.jwt_secret_key, algorithm=ALGORITHM)


def create_access_token(user_id: str) -> str:
    return _encode({"sub": user_id, "typ": "access"}, get_settings().access_token_expire_minutes)


def create_reset_token(user_id: str, password_hash: str) -> str:
    # The hash fingerprint makes the token single use: it stops working once the password changes.
    return _encode({"sub": user_id, "typ": "reset", "fp": password_hash[-12:]}, get_settings().reset_token_expire_minutes)


def decode_token(token: str, expected_type: str) -> dict | None:
    try:
        data = jwt.decode(token, get_settings().jwt_secret_key, algorithms=[ALGORITHM])
    except jwt.PyJWTError:
        return None
    return data if data.get("typ") == expected_type else None


class RateLimiter:
    """Small in-memory sliding-window limiter for sensitive endpoints (single process only)."""

    def __init__(self, limit: int, window_seconds: int):
        self.limit, self.window = limit, window_seconds
        self.hits: dict[str, deque[float]] = defaultdict(deque)

    def __call__(self, request: Request) -> None:
        key = request.client.host if request.client else "unknown"
        now = time.monotonic()
        q = self.hits[key]
        while q and now - q[0] > self.window:
            q.popleft()
        if len(q) >= self.limit:
            raise HTTPException(status.HTTP_429_TOO_MANY_REQUESTS, "Too many attempts. Please try again later.")
        q.append(now)

    def reset(self) -> None:
        self.hits.clear()
