"""Lost and found reports module. Phase 2 implements: CRUD for /reports/lost, /reports/found and public search."""

from fastapi import APIRouter, HTTPException, status

router = APIRouter(prefix="/reports", tags=["reports"])


@router.get("/status")
def module_status() -> dict[str, str]:
    """Honest placeholder: the module exists but has no functionality in Phase 1."""
    raise HTTPException(status_code=status.HTTP_501_NOT_IMPLEMENTED, detail="Lost and found reports is planned for Phase 2.")
