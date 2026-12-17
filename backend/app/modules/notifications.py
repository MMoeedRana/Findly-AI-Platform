"""Notifications module. Phase 2 implements: in-app notifications and read state."""

from fastapi import APIRouter, HTTPException, status

router = APIRouter(prefix="/notifications", tags=["notifications"])


@router.get("/status")
def module_status() -> dict[str, str]:
    """Honest placeholder: the module exists but has no functionality in Phase 1."""
    raise HTTPException(status_code=status.HTTP_501_NOT_IMPLEMENTED, detail="Notifications is planned for Phase 2.")
