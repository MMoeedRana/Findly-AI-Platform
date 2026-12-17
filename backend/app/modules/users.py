"""Users module. Phase 2 implements: current profile, profile update, password change, preferences."""

from fastapi import APIRouter, HTTPException, status

router = APIRouter(prefix="/users", tags=["users"])


@router.get("/status")
def module_status() -> dict[str, str]:
    """Honest placeholder: the module exists but has no functionality in Phase 1."""
    raise HTTPException(status_code=status.HTTP_501_NOT_IMPLEMENTED, detail="Users is planned for Phase 2.")
