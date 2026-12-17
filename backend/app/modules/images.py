"""Images module. Phase 2 implements: validated uploads and the storage adapter."""

from fastapi import APIRouter, HTTPException, status

router = APIRouter(prefix="/images", tags=["images"])


@router.get("/status")
def module_status() -> dict[str, str]:
    """Honest placeholder: the module exists but has no functionality in Phase 1."""
    raise HTTPException(status_code=status.HTTP_501_NOT_IMPLEMENTED, detail="Images is planned for Phase 2.")
