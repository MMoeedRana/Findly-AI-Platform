"""Administration module. Phase 2 implements: users, reports, claims, matches, analytics and audit log."""

from fastapi import APIRouter, HTTPException, status

router = APIRouter(prefix="/admin", tags=["admin"])


@router.get("/status")
def module_status() -> dict[str, str]:
    """Honest placeholder: the module exists but has no functionality in Phase 1."""
    raise HTTPException(status_code=status.HTTP_501_NOT_IMPLEMENTED, detail="Administration is planned for Phase 2.")
