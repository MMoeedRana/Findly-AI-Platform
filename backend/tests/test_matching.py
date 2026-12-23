import json
from datetime import date

from sqlalchemy import select

from app.config import get_settings
from app.models import FoundItemReport, LostItemReport
from app.services import embeddings, matching
from app.services.embeddings import UnavailableEmbedder, keyword_vector
from tests.conftest import png, report_data, today

S = get_settings()


class R:  # minimal report stand-in for pure scoring functions
    def __init__(self, **kw):
        self.category_id, self.color, self.brand, self.title = "c1", "Black", None, "Leather wallet"
        self.latitude = self.longitude = None
        self.approximate_location = "Main Library"
        self.__dict__.update(kw)


def test_image_similarity_best_pair_and_safeguard():
    a, b, c = [1.0, 0.0], [0.99, 0.14], [0.0, 1.0]
    assert matching.image_score([a], [a], S.image_cosine_floor) == 1.0
    assert matching.image_score([a], [c], S.image_cosine_floor) == 0.0
    assert matching.image_score([], [a], S.image_cosine_floor) is None
    one_bad = matching.image_score([a, c], [b, b], S.image_cosine_floor)  # one odd photo does not dominate
    assert 0.5 < one_bad < matching.image_score([a], [b], S.image_cosine_floor)


def test_text_similarity_and_generic_words():
    same = matching.text_score(keyword_vector("black leather wallet"), keyword_vector("black leather wallet"))
    other = matching.text_score(keyword_vector("black leather wallet"), keyword_vector("silver laptop charger"))
    assert same > 0.99 and other < 0.2
    assert matching.tokens("the lost item thing") == set()  # generic words carry no evidence
    assert matching.text_score(None, [1.0]) is None


def test_attribute_comparison():
    full = matching.attribute_score(R(brand="Dell"), R(brand="dell"))
    assert full == 1.0
    assert matching.attribute_score(R(color="Black"), R(color="Red")) < full
    assert matching.attribute_score(R(category_id="c1"), R(category_id="c2")) < 0.7
    assert matching.attribute_score(R(brand="Dell"), R(brand="HP")) < full
    assert matching.attribute_score(R(color="Other"), R(color="Red")) > matching.attribute_score(R(color="Blue"), R(color="Red"))


def test_date_and_location_rules():
    d = date(2026, 1, 10)
    assert matching.date_compatibility(d, date(2026, 1, 9), 60) is None  # found before it was lost
    assert matching.date_compatibility(d, date(2026, 4, 1), 60) is None  # too long afterwards
    assert matching.date_compatibility(d, d, 60) == 1.0
    assert 0 < matching.date_compatibility(d, date(2026, 1, 20), 60) < 1
    assert matching.location_score(R(approximate_location="Main Library"), R(approximate_location="Library Block A")) > 0
    near = matching.location_score(R(latitude=31.40, longitude=73.07), R(latitude=31.401, longitude=73.07))
    far = matching.location_score(R(latitude=31.40, longitude=73.07), R(latitude=31.60, longitude=73.07))
    assert near == 1.0 and far == 0.0


def test_combined_score_weights_and_levels():
    full = matching.combine(matching.Scores(image=1, text=1, attributes=1, location=1, date=1), S)
    assert abs(full.combined - 1.0) < 1e-9
    img_only = matching.combine(matching.Scores(image=1, text=0, attributes=0, location=0, date=0), S)
    assert abs(img_only.combined - S.weight_image) < 1e-9  # weights are configurable, default 40 percent
    missing = matching.combine(matching.Scores(image=None, text=1, attributes=1, location=1, date=1), S)
    assert 0.8 <= missing.combined < 1.0 and "image similarity unavailable" in missing.notes  # missing signal is reported and discounted
    weak = matching.combine(matching.Scores(image=None, text=None, attributes=1, location=1, date=1), S)
    assert matching.level_for(weak.combined) != "strong"  # attributes and location alone are never a strong match
    assert matching.level_for(0.8) == "strong" and matching.level_for(0.6) == "potential" and matching.level_for(0.2) == "low"


def test_ranking_prefers_visually_similar_candidate(make_client, category_id, env):
    owner, f1, f2 = make_client(), make_client(), make_client()
    owner.signup("Olivia Owner", "owner@example.com")
    f1.signup("Finder One", "f1@example.com")
    f2.signup("Finder Two", "f2@example.com")
    for f, color in ((f1, (200, 0, 0)), (f2, (0, 0, 200))):
        data = report_data(category_id, found_date=today(-2), title="Black leather wallet")
        f.post("/api/v1/reports/found", data={"data": json.dumps(data)}, files=[("images", ("a.png", png(color), "image/png"))])
    lost = owner.post("/api/v1/reports/lost", data={"data": json.dumps(report_data(category_id, lost_date=today(-4)))}, files=[("images", ("a.png", png((200, 0, 0)), "image/png"))])
    assert lost.status_code == 201
    items = owner.get("/api/v1/matches?sort=score").json()["items"]
    scores = [m["combined_similarity"] for m in items]
    assert scores == sorted(scores, reverse=True) and items[0]["image_similarity"] > (items[-1]["image_similarity"] if len(items) > 1 else -1)


def test_candidate_filtering_by_category_and_date(make_client, category_id, env):
    owner, finder = make_client(), make_client()
    owner.signup("Olivia Owner", "owner@example.com")
    finder.signup("Felix Finder", "finder@example.com")
    from app.models import ItemCategory
    with env.Session() as db:
        keys = str(db.scalar(select(ItemCategory.id).where(ItemCategory.name == "Keys")))
    finder.post("/api/v1/reports/found", data={"data": json.dumps(report_data(keys, found_date=today(-2)))})  # other category
    finder.post("/api/v1/reports/found", data={"data": json.dumps(report_data(category_id, found_date=today(-20)))})  # found before loss
    owner.post("/api/v1/reports/lost", data={"data": json.dumps(report_data(category_id, lost_date=today(-4)))})
    assert owner.get("/api/v1/matches").json()["total"] == 0


# ---------- model availability and retry ----------
def test_missing_models_are_reported_then_retry_succeeds(make_client, category_id, env, monkeypatch):
    monkeypatch.setattr(embeddings, "_embedder", UnavailableEmbedder())
    owner, finder = make_client(), make_client()
    owner.signup("Olivia Owner", "owner@example.com")
    finder.signup("Felix Finder", "finder@example.com")
    finder.post("/api/v1/reports/found", data={"data": json.dumps(report_data(category_id, found_date=today(-2)))}, files=[("images", ("a.png", png((200, 0, 0)), "image/png"))])
    lost = owner.post("/api/v1/reports/lost", data={"data": json.dumps(report_data(category_id, lost_date=today(-4)))}, files=[("images", ("a.png", png((200, 0, 0)), "image/png"))]).json()
    again = owner.get(f"/api/v1/reports/lost/{lost['id']}").json()
    assert again["processing_status"] == "failed" and "unavailable" in again["processing_error"].lower() or "disabled" in again["processing_error"].lower()
    m = owner.get("/api/v1/matches").json()["items"]
    assert m and m[0]["image_similarity"] is None and "image similarity unavailable" in m[0]["explanation"]  # honest about the missing signal
    # the model becomes available and the owner retries
    monkeypatch.setattr(embeddings, "_embedder", env.fake_cls())
    assert owner.post(f"/api/v1/matches/reprocess/lost/{lost['id']}").status_code == 202
    after = owner.get(f"/api/v1/reports/lost/{lost['id']}").json()
    assert after["processing_status"] == "done" and after["processing_error"] is None


def test_unchanged_images_are_not_recomputed(make_client, category_id, env):
    owner = make_client()
    owner.signup("Olivia Owner", "owner@example.com")
    lost = owner.post("/api/v1/reports/lost", data={"data": json.dumps(report_data(category_id, lost_date=today(-4)))}, files=[("images", ("a.png", png((200, 0, 0)), "image/png"))]).json()
    assert env.embedder.image_calls == 1
    owner.post(f"/api/v1/matches/reprocess/lost/{lost['id']}")
    owner.patch(f"/api/v1/reports/lost/{lost['id']}", json={"title": "Black wallet again"})
    assert env.embedder.image_calls == 1
    with env.Session() as db:
        assert db.scalar(select(LostItemReport)).images[0].image_embedding_status.value == "done"
        assert db.scalar(select(FoundItemReport)) is None


def test_color_families_brand_and_contradiction():
    from app.services import attributes as a

    assert a.color_similarity("Black", "black") == 1.0
    assert a.color_similarity("Navy", "Blue") == 0.7  # same family, not identical
    assert a.color_similarity("Black", "Red") == 0.0
    assert a.color_similarity("", "Red") == 0.5  # unknown is neither match nor contradiction
    assert a.brand_similarity("Unknown", "Dell") is None and a.brand_similarity("Dell", "Dell") == 1.0 and a.brand_similarity("Dell", "HP") == 0.0
    res = a.compare(R(color="Black", brand="Dell"), R(color="Red", brand="HP"), "Electronics", "Electronics")
    assert res.contradiction and res.score <= 0.25  # contradicting color AND brand can never look strong
    assert not a.compare(R(color="Black"), R(color="Red"), "Wallets", "Wallets").contradiction  # color alone is not a contradiction
    assert a.compatible_categories("Wallets") >= {"Bags", "Accessories"}
    assert "Keys" not in a.compatible_categories("Books")


def test_perceptual_hash_detects_duplicates_not_different_images():
    import io

    from PIL import Image, ImageDraw

    from app.services.storage import dhash, hamming

    def pic(shift):
        im = Image.new("RGB", (64, 64), "white")
        ImageDraw.Draw(im).rectangle((8 + shift, 8, 40 + shift, 56), fill="black")
        b = io.BytesIO()
        im.save(b, "PNG")
        return b.getvalue()

    a, a_again, other = dhash(pic(0)), dhash(pic(0)), dhash(pic(14))
    assert hamming(a, a_again) == 0 and hamming(a, other) > 3
