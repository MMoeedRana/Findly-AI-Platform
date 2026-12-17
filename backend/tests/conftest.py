import io
from datetime import date, timedelta

import pytest
from fastapi.testclient import TestClient
from PIL import Image
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app import database, models  # noqa: F401
from app.config import get_settings
from app.database import Base, get_db
from app.main import app
from app.models import ItemCategory, User, UserRole
from app.modules import auth
from app.security import hash_password
from app.services import embeddings


def png(color: tuple[int, int, int]) -> bytes:
    buf = io.BytesIO()
    Image.new("RGB", (32, 32), color).save(buf, "PNG")
    return buf.getvalue()


class FakeEmbedder:
    """Deterministic stand-in for CLIP and Sentence Transformers so tests never download models."""

    image_model_id = "fake-image"
    text_model_id = "fake-text"

    def __init__(self):
        self.image_calls = 0

    def embed_image(self, data: bytes) -> list[float]:
        self.image_calls += 1
        r, g, b = Image.open(io.BytesIO(data)).convert("RGB").getpixel((0, 0))
        v = [float(r > 128), float(g > 128), float(b > 128)]
        return [x / (sum(v) ** 0.5 or 1) for x in v]

    def embed_text(self, text: str) -> list[float]:
        return embeddings.keyword_vector(text)


@pytest.fixture()
def env(tmp_path, monkeypatch):
    engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
    Base.metadata.create_all(engine)
    Session = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)

    def override():
        db = Session()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = override
    monkeypatch.setattr(database, "SessionLocal", Session)
    monkeypatch.setattr(get_settings(), "local_upload_directory", str(tmp_path / "uploads"))
    fake = FakeEmbedder()
    monkeypatch.setattr(embeddings, "_embedder", fake)
    for limiter in (auth.login_limit, auth.register_limit, auth.forgot_limit):
        limiter.reset()
    with Session() as db:
        for name in ("Electronics", "Wallets", "Keys"):
            db.add(ItemCategory(name=name))
        db.add(User(full_name="Admin", email="admin@example.com", password_hash=hash_password("Admin12345"), role=UserRole.admin))
        db.commit()
    yield type("Env", (), {"Session": Session, "embedder": fake, "fake_cls": FakeEmbedder})
    app.dependency_overrides.clear()


class Client:
    """A browser-like client with its own cookie jar."""

    def __init__(self):
        self.c = TestClient(app)

    def __getattr__(self, name):
        return getattr(self.c, name)

    def signup(self, name: str, email: str, password: str = "Passw0rd123"):
        r = self.c.post("/api/v1/auth/register", json={"full_name": name, "email": email, "password": password})
        assert r.status_code == 201, r.text
        return r.json()

    def login(self, email: str, password: str):
        return self.c.post("/api/v1/auth/login", json={"email": email, "password": password})


@pytest.fixture()
def make_client(env):
    return Client


@pytest.fixture()
def category_id(env):
    with env.Session() as db:
        return str(db.query(ItemCategory).filter_by(name="Wallets").one().id)


def report_data(category_id: str, **kw) -> dict:
    base = {"title": "Black leather wallet", "description": "Slim black leather wallet with a scratch on the flap", "category_id": category_id, "color": "Black",
            "approximate_location": "Main Library"}
    return {**base, **kw}


def today(offset: int = 0) -> str:
    return (date.today() + timedelta(days=offset)).isoformat()
