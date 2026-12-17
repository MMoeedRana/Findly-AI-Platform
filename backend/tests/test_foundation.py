from fastapi.testclient import TestClient
from sqlalchemy import create_engine, inspect

from app import models  # noqa: F401  (registers tables)
from app.database import Base
from app.main import app

client = TestClient(app)


def test_health():
    assert client.get("/health").json()["status"] == "ok"


def test_unimplemented_modules_are_honest():
    for name in ("auth", "users", "reports", "images", "matching", "claims", "notifications", "admin"):
        assert client.get(f"/api/v1/{name}/status").status_code == 501


def test_schema_creates_all_entities():
    engine = create_engine("sqlite://")
    Base.metadata.create_all(engine)
    tables = set(inspect(engine).get_table_names())
    expected = {"users", "item_categories", "lost_item_reports", "found_item_reports", "item_images", "matches", "claims", "notifications", "audit_logs"}
    assert expected <= tables
