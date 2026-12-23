import json

import uuid

from sqlalchemy import select

from app.models import Match, Notification
from app.security import create_reset_token
from tests.conftest import png, report_data, today


def post_report(client, kind, category_id, files=None, **kw):
    data = report_data(category_id, **kw)
    data["lost_date" if kind == "lost" else "found_date"] = kw.get("when", today(-5 if kind == "lost" else -3))
    data.pop("when", None)
    return client.post(f"/api/v1/reports/{kind}", data={"data": json.dumps(data)}, files=[("images", ("x.png", f, "image/png")) for f in (files or [])])


# ---------- authentication ----------
def test_register_login_me_and_no_hash_leak(make_client):
    c = make_client()
    user = c.signup("Alice Khan", "alice@example.com")
    assert "password" not in json.dumps(user).lower() and user["role"] == "user"
    assert c.get("/api/v1/auth/me").json()["email"] == "alice@example.com"
    c.post("/api/v1/auth/logout")
    assert c.get("/api/v1/auth/me").status_code == 401
    assert c.login("alice@example.com", "Passw0rd123").status_code == 200


def test_invalid_credentials_duplicate_and_weak_password(make_client):
    c = make_client()
    c.signup("Alice Khan", "alice@example.com")
    assert c.login("alice@example.com", "wrong-pass1").status_code == 401
    assert c.login("nobody@example.com", "Passw0rd123").json()["error"]["message"] == "Invalid email or password"
    assert c.post("/api/v1/auth/register", json={"full_name": "Alice Two", "email": "ALICE@example.com", "password": "Passw0rd123"}).status_code == 409
    assert c.post("/api/v1/auth/register", json={"full_name": "Bob", "email": "bob@example.com", "password": "short"}).status_code == 422


def test_protected_endpoints_require_login(make_client):
    c = make_client()
    for path in ("/api/v1/users/me", "/api/v1/reports/mine", "/api/v1/matches", "/api/v1/claims/mine", "/api/v1/notifications"):
        assert c.get(path).status_code == 401


def test_login_rate_limit(make_client):
    c = make_client()
    codes = [c.login("x@example.com", "Passw0rd123").status_code for _ in range(12)]
    assert codes[-1] == 429


def test_password_reset_flow(make_client, env):
    c = make_client()
    c.signup("Alice Khan", "alice@example.com")
    with env.Session() as db:
        from app.models import User
        u = db.scalar(select(User).where(User.email == "alice@example.com"))
        token = create_reset_token(str(u.id), u.password_hash)
    assert c.post("/api/v1/auth/reset-password", json={"token": "garbage-token-value", "password": "NewPass123"}).status_code == 400
    assert c.post("/api/v1/auth/reset-password", json={"token": token, "password": "NewPass123"}).status_code == 200
    assert c.post("/api/v1/auth/reset-password", json={"token": token, "password": "Another123"}).status_code == 400  # single use
    assert c.login("alice@example.com", "NewPass123").status_code == 200
    r = c.post("/api/v1/auth/forgot-password", json={"email": "alice@example.com"})
    assert r.status_code == 200 and r.json()["email_configured"] is False


# ---------- reports and images ----------
def test_create_lost_report_with_image_and_ownership(make_client, category_id):
    a, b = make_client(), make_client()
    a.signup("Alice Khan", "alice@example.com")
    b.signup("Bob Ali", "bob@example.com")
    r = post_report(a, "lost", category_id, [png((200, 0, 0))])
    assert r.status_code == 201, r.text
    rep = r.json()
    assert rep["is_owner"] and len(rep["images"]) == 1 and rep["category"] == "Wallets"
    path = f"/api/v1/reports/lost/{rep['id']}"
    assert b.patch(path, json={"title": "Hacked title"}).status_code == 403
    assert b.delete(path).status_code == 403
    assert b.post(f"{path}/close", json={"resolution": "closed"}).status_code == 403
    assert a.patch(path, json={"title": "Black wallet, edited"}).json()["title"] == "Black wallet, edited"
    assert len(a.get("/api/v1/reports/mine?kind=lost").json()["items"]) == 1
    assert b.get("/api/v1/reports/mine?kind=lost").json()["items"] == []


def test_report_validation(make_client, category_id):
    a = make_client()
    a.signup("Alice Khan", "alice@example.com")
    assert post_report(a, "lost", category_id, when=today(5)).status_code == 422  # future date
    assert post_report(a, "lost", category_id, title="x").status_code == 422
    assert post_report(a, "lost", "00000000-0000-0000-0000-000000000000").status_code == 422
    assert post_report(a, "lost", category_id, [png((1, 2, 3))] * 6).status_code == 422  # too many images
    assert make_client().post("/api/v1/reports/lost", data={"data": "{}"}).status_code == 401


def test_invalid_images_are_rejected(make_client, category_id):
    a = make_client()
    a.signup("Alice Khan", "alice@example.com")
    fake_png = b"this is not an image, only named .png"
    assert post_report(a, "lost", category_id, [fake_png]).status_code == 422
    assert post_report(a, "lost", category_id, [b""]).status_code == 422
    assert post_report(a, "lost", category_id, [b"x" * (5 * 1024 * 1024 + 10)]).status_code == 422
    assert a.get("/api/v1/reports/mine?kind=lost").json()["total"] == 0  # nothing half-saved


def test_public_search_hides_private_data_and_paginates(make_client, category_id):
    a, anon = make_client(), make_client()
    a.signup("Finder One", "finder@example.com")
    data = report_data(category_id, latitude=31.4, longitude=73.1, private_verification_details="hidden card inside", found_date=today(-1))
    r = a.post("/api/v1/reports/found", data={"data": json.dumps(data)})
    assert r.status_code == 201
    pub = anon.get("/api/v1/reports?kind=found&q=wallet&page_size=1").json()
    assert pub["total"] == 1 and pub["items"][0]["latitude"] is None and pub["items"][0]["private_details"] is None and pub["items"][0]["owner_name"] is None
    assert "hidden card" not in json.dumps(pub)
    assert "hidden card" not in anon.get(f"/api/v1/reports/found/{r.json()['id']}").text
    assert a.get(f"/api/v1/reports/found/{r.json()['id']}").json()["private_details"] == "hidden card inside"
    assert anon.get("/api/v1/reports?kind=found&q=nothingmatches").json()["total"] == 0
    assert anon.get("/api/v1/reports?date_from=2030-01-01&date_to=2020-01-01").status_code == 422


# ---------- end to end ----------
def full_flow(make_client, category_id):
    owner, finder = make_client(), make_client()
    owner.signup("Olivia Owner", "owner@example.com")
    finder.signup("Felix Finder", "finder@example.com")
    lost = post_report(owner, "lost", category_id, [png((200, 0, 0))]).json()
    found = post_report(finder, "found", category_id, [png((220, 10, 10))], private_verification_details="Library card inside").json()
    return owner, finder, lost, found


def test_end_to_end_match_claim_resolve(make_client, category_id, env):
    owner, finder, lost, found = full_flow(make_client, category_id)
    matches = owner.get("/api/v1/matches").json()
    assert matches["total"] == 1
    m = matches["items"][0]
    assert m["my_role"] == "lost_owner" and m["combined_similarity"] >= 0.55 and m["level"] in ("strong", "potential")
    assert m["found"]["private_details"] is None and "not proof of ownership" in m["explanation"]  # hidden detail stays hidden
    # both users are notified
    assert owner.get("/api/v1/notifications/unread-count").json()["count"] >= 1
    assert finder.get("/api/v1/notifications/unread-count").json()["count"] >= 1
    # claim
    r = owner.post("/api/v1/claims", json={"match_id": m["id"], "message": "This is my wallet, I lost it", "private_verification_details": "Has my student card"})
    assert r.status_code == 201
    cid = r.json()["id"]
    assert owner.post("/api/v1/claims", json={"match_id": m["id"], "message": "Second duplicate claim"}).status_code == 409
    assert owner.patch(f"/api/v1/claims/{cid}/review", json={"status": "approved"}).status_code == 403  # claimant cannot review
    received = finder.get("/api/v1/claims/received").json()["items"]
    assert received[0]["private_verification_details"] == "Has my student card"
    assert finder.patch(f"/api/v1/claims/{cid}/review", json={"status": "more_info", "note": "What card?"}).json()["status"] == "more_info"
    assert owner.post(f"/api/v1/claims/{cid}/respond", json={"message": "Student card number ends in 42"}).json()["status"] == "under_review"
    assert finder.patch(f"/api/v1/claims/{cid}/review", json={"status": "approved"}).json()["status"] == "approved"
    assert finder.patch(f"/api/v1/claims/{cid}/review", json={"status": "under_review"}).status_code == 409  # invalid transition
    # the finder cannot complete a claim alone; both sides must confirm the handover
    assert finder.patch(f"/api/v1/claims/{cid}/review", json={"status": "completed"}).status_code == 409
    assert owner.post(f"/api/v1/claims/{cid}/handover").status_code == 403  # only the finder marks the handover
    assert owner.post(f"/api/v1/claims/{cid}/confirm-receipt").status_code == 409  # nothing to confirm yet
    h = finder.post(f"/api/v1/claims/{cid}/handover").json()
    assert h["status"] == "handover_pending" and h["handed_over_at"]
    assert finder.post(f"/api/v1/claims/{cid}/confirm-receipt").status_code == 403  # the finder cannot confirm for the owner
    assert owner.get(f"/api/v1/reports/lost/{lost['id']}").json()["status"] == "claimed"
    done = owner.post(f"/api/v1/claims/{cid}/confirm-receipt").json()
    assert done["status"] == "completed" and done["received_at"]
    assert [e["event"] for e in done["timeline"]][0] == "Claim submitted" and done["timeline"][-1]["event"].startswith("Receipt confirmed")
    assert owner.get(f"/api/v1/reports/lost/{lost['id']}").json()["status"] == "resolved"
    assert finder.get(f"/api/v1/reports/found/{found['id']}").json()["status"] == "resolved"
    # admin dashboard reflects it
    admin = make_client()
    assert admin.login("admin@example.com", "Admin12345").status_code == 200
    stats = admin.get("/api/v1/admin/analytics").json()
    assert stats["totals"]["resolved_reports"] == 2 and stats["totals"]["matches"] == 1 and stats["resolution_rate"] == 1.0
    assert any(a["action"] == "claim_completed" for a in admin.get("/api/v1/admin/audit").json())


def test_claim_privacy_and_authorization(make_client, category_id):
    owner, finder, lost, found = full_flow(make_client, category_id)
    stranger = make_client()
    stranger.signup("Sam Stranger", "sam@example.com")
    mid = owner.get("/api/v1/matches").json()["items"][0]["id"]
    assert stranger.get(f"/api/v1/matches/{mid}").status_code == 404
    assert stranger.post("/api/v1/claims", json={"match_id": mid, "message": "I want this item please"}).status_code == 404
    cid = owner.post("/api/v1/claims", json={"match_id": mid, "message": "This is my wallet, I lost it", "private_verification_details": "secret detail"}).json()["id"]
    assert stranger.get(f"/api/v1/claims/{cid}").status_code == 404
    assert stranger.patch(f"/api/v1/claims/{cid}/review", json={"status": "approved"}).status_code == 404
    assert stranger.get("/api/v1/claims/mine").json()["items"] == []
    assert "secret detail" not in stranger.get(f"/api/v1/reports/found/{found['id']}").text


def test_no_duplicate_matches_and_recalculation(make_client, category_id, env):
    owner, finder, lost, found = full_flow(make_client, category_id)
    for _ in range(3):
        assert owner.post(f"/api/v1/matches/reprocess/lost/{lost['id']}").status_code == 202
        assert finder.post(f"/api/v1/matches/reprocess/found/{found['id']}").status_code == 202
    with env.Session() as db:
        assert len(db.scalars(select(Match)).all()) == 1
        notes = db.scalars(select(Notification).where(Notification.notification_type == "match_found")).all()
        assert len(notes) == 2  # one per user, not one per recalculation
    # editing the report keeps a single match and recomputes
    assert owner.patch(f"/api/v1/reports/lost/{lost['id']}", json={"description": "Slim black leather wallet, scratched flap, brown stitching"}).status_code == 200
    assert owner.get("/api/v1/matches").json()["total"] == 1


def test_reports_with_claims_cannot_be_deleted_and_no_self_match(make_client, category_id):
    owner, finder, lost, _ = full_flow(make_client, category_id)
    mid = owner.get("/api/v1/matches").json()["items"][0]["id"]
    owner.post("/api/v1/claims", json={"match_id": mid, "message": "This is my wallet, I lost it"})
    assert owner.delete(f"/api/v1/reports/lost/{lost['id']}").status_code == 409


def test_no_self_match(make_client, category_id):
    solo = make_client()
    solo.signup("Solo User", "solo@example.com")
    post_report(solo, "lost", category_id, [png((200, 0, 0))])
    post_report(solo, "found", category_id, [png((200, 0, 0))])
    assert solo.get("/api/v1/matches").json()["total"] == 0  # a user is never matched against their own report


# ---------- admin ----------
def test_admin_authorization_and_user_suspension(make_client, category_id):
    user, admin = make_client(), make_client()
    info = user.signup("Alice Khan", "alice@example.com")
    for path in ("/api/v1/admin/users", "/api/v1/admin/analytics", "/api/v1/admin/reports", "/api/v1/admin/claims", "/api/v1/admin/matches", "/api/v1/admin/audit"):
        assert user.get(path).status_code == 403
    assert make_client().get("/api/v1/admin/users").status_code == 401
    admin.login("admin@example.com", "Admin12345")
    users = admin.get("/api/v1/admin/users?q=alice").json()
    assert users["total"] == 1
    assert admin.post(f"/api/v1/admin/users/{info['id']}/suspend").json()["account_status"] == "suspended"
    assert user.get("/api/v1/users/me").status_code == 403  # existing session is blocked
    assert make_client().login("alice@example.com", "Passw0rd123").status_code == 403
    admin.post(f"/api/v1/admin/users/{info['id']}/reactivate")
    assert make_client().login("alice@example.com", "Passw0rd123").status_code == 200


def test_admin_moderation_and_match_review(make_client, category_id):
    owner, finder, lost, found = full_flow(make_client, category_id)
    admin = make_client()
    admin.login("admin@example.com", "Admin12345")
    assert admin.patch(f"/api/v1/admin/reports/found/{found['id']}/status", json={"status": "hidden"}).json()["status"] == "hidden"
    assert make_client().get(f"/api/v1/reports/found/{found['id']}").status_code == 404  # hidden from the public
    assert finder.get(f"/api/v1/reports/found/{found['id']}").status_code == 200  # still visible to its owner
    mid = admin.get("/api/v1/admin/matches").json()["items"][0]["id"]
    assert admin.patch(f"/api/v1/admin/matches/{mid}", json={"match_status": "invalid"}).json()["match_status"] == "invalid"
    assert owner.get("/api/v1/matches").json()["total"] == 0  # invalid suggestions are not shown to users


def test_profile_password_and_preferences(make_client):
    c = make_client()
    c.signup("Alice Khan", "alice@example.com")
    assert c.patch("/api/v1/users/me", json={"full_name": "Alice K", "phone": "+92 300 1234567", "preferences": {"email": True}}).json()["full_name"] == "Alice K"
    assert c.post("/api/v1/users/me/password", json={"current_password": "wrong", "new_password": "NewPass123"}).status_code == 400
    assert c.post("/api/v1/users/me/password", json={"current_password": "Passw0rd123", "new_password": "NewPass123"}).status_code == 204
    assert c.login("alice@example.com", "NewPass123").status_code == 200


def test_notifications_read_state(make_client, category_id):
    owner, finder, *_ = full_flow(make_client, category_id)
    items = owner.get("/api/v1/notifications").json()["items"]
    assert items and not items[0]["is_read"]
    assert finder.post(f"/api/v1/notifications/{items[0]['id']}/read").status_code == 404  # not their notification
    assert owner.post(f"/api/v1/notifications/{items[0]['id']}/read").status_code == 204
    owner.post("/api/v1/notifications/read-all")
    assert owner.get("/api/v1/notifications/unread-count").json()["count"] == 0


def test_error_format_hides_internals(make_client):
    r = make_client().get("/api/v1/reports/lost/not-a-uuid")
    assert r.status_code == 422 and r.json()["error"]["code"] == "validation_error"


def test_admin_categories_and_settings(make_client):
    admin = make_client()
    admin.login("admin@example.com", "Admin12345")
    assert admin.post("/api/v1/admin/categories", json={"name": "Umbrellas"}).status_code == 201
    assert admin.post("/api/v1/admin/categories", json={"name": "umbrellas"}).status_code == 409
    cid = [c for c in admin.get("/api/v1/admin/categories").json() if c["name"] == "Umbrellas"][0]["id"]
    assert admin.post(f"/api/v1/admin/categories/{cid}/toggle").json()["is_active"] is False
    assert "Umbrellas" not in [c["name"] for c in make_client().get("/api/v1/reports/categories").json()]
    cfg = admin.get("/api/v1/admin/settings").json()
    assert cfg["weights"]["image"] == 0.4 and "password" not in str(cfg).lower()


# ---------- branding ----------
def test_branding_public_read_admin_edit_and_validation(make_client):
    anon, admin, user = make_client(), make_client(), make_client()
    default = anon.get("/api/v1/branding").json()
    assert default["name"] == "Findly AI" and default["colors"]["primary"] == "#4f46e5"
    user.signup("Alice Khan", "alice@example.com")
    assert user.put("/api/v1/admin/branding", json=default).status_code == 403
    assert anon.put("/api/v1/admin/branding", json=default).status_code == 401
    admin.login("admin@example.com", "Admin12345")
    new = {**default, "name": "  Campus Finder ", "colors": {**default["colors"], "primary": "#B91C1C"}}
    new["links"] = {**default["links"], "public": [{"label": "Lost?", "href": "https://example.org/x", "icon": "link", "visible": True}]}
    r = admin.put("/api/v1/admin/branding", json=new)
    assert r.status_code == 200, r.text
    saved = anon.get("/api/v1/branding").json()
    assert saved["name"] == "Campus Finder" and saved["colors"]["primary"] == "#b91c1c" and saved["links"]["public"][0]["href"] == "https://example.org/x"
    bad_color = {**new, "colors": {**new["colors"], "accent": "red"}}
    assert admin.put("/api/v1/admin/branding", json=bad_color).status_code == 422
    for href in ("javascript:alert(1)", "//evil.example", "http://plain.example", "relative"):
        bad = {**new, "links": {**new["links"], "public": [{"label": "x", "href": href, "icon": "link", "visible": True}]}}
        assert admin.put("/api/v1/admin/branding", json=bad).status_code == 422, href
    assert admin.put("/api/v1/admin/branding", json={**new, "name": "x"}).status_code == 422


def test_branding_admin_links_cannot_lock_out_and_reset(make_client):
    admin, anon = make_client(), make_client()
    admin.login("admin@example.com", "Admin12345")
    b = admin.get("/api/v1/branding").json()
    b["links"]["admin"] = [{"label": "Users", "href": "/admin/users", "icon": "users", "visible": True}, {"label": "Branding", "href": "/admin/branding", "icon": "palette", "visible": False}]
    saved = admin.put("/api/v1/admin/branding", json=b).json()
    hrefs = {l["href"]: l["visible"] for l in saved["links"]["admin"]}
    assert hrefs["/admin"] and hrefs["/admin/branding"] and "/admin/users" in hrefs
    assert admin.post("/api/v1/admin/branding/reset").json()["links"]["admin"][0]["href"] == "/admin"
    assert anon.get("/api/v1/branding").json()["name"] == "Findly AI"


# ---------- storage: local and Cloudinary ----------
class FakeCloud:
    """Stands in for the Cloudinary SDK and the signed download so no network is used."""

    def __init__(self, monkeypatch):
        import cloudinary.uploader
        import httpx
        self.files, self.calls = {}, []
        monkeypatch.setattr(cloudinary.uploader, "upload", self.upload)
        monkeypatch.setattr(cloudinary.uploader, "destroy", self.destroy)
        monkeypatch.setattr(httpx, "get", self.get)

    def upload(self, data, **opts):
        self.calls.append(("upload", opts)); self.files[opts["public_id"]] = data
        if getattr(self, "fail", False):
            raise RuntimeError("network down")

    def destroy(self, public_id, **opts):
        self.calls.append(("destroy", {"public_id": public_id, **opts})); self.files.pop(public_id, None)

    def get(self, url, **_):
        import httpx
        self.calls.append(("download", url))
        public_id = next((k for k in self.files if k.split("/")[-1] in url), None)
        return httpx.Response(200, content=self.files[public_id]) if public_id else httpx.Response(404)


def use_cloudinary(monkeypatch, settings_obj):
    for k, v in (("storage_provider", "cloudinary"), ("cloudinary_cloud_name", "demo"), ("cloudinary_api_key", "key"), ("cloudinary_api_secret", "secret"), ("cloudinary_folder", "findly")):
        monkeypatch.setattr(settings_obj, k, v)


def test_cloudinary_storage_roundtrip_is_private_and_deletes(make_client, category_id, monkeypatch):
    from app.config import get_settings
    use_cloudinary(monkeypatch, get_settings()); cloud = FakeCloud(monkeypatch)
    a = make_client(); a.signup("Alice Khan", "alice@example.com")
    r = post_report(a, "lost", category_id, [png((200, 30, 30))])
    assert r.status_code == 201, r.text
    up = [o for c, o in cloud.calls if c == "upload"][0]
    assert up["type"] == "authenticated" and up["public_id"].startswith("findly/") and "." not in up["public_id"]
    image_url = r.json()["images"][0]["url"] if isinstance(r.json()["images"][0], dict) else r.json()["images"][0]
    served = a.get(image_url if image_url.startswith("/") else "/" + image_url.split("/api/v1", 1)[-1])
    assert served.status_code == 200 and served.content == png((200, 30, 30)) and served.headers["content-type"] == "image/png"
    assert "cloudinary" not in r.text.lower()  # the browser never receives a Cloudinary address
    rid = r.json()["id"]
    assert a.delete(f"/api/v1/reports/lost/{rid}").status_code == 204
    assert any(c == "destroy" and o["type"] == "authenticated" for c, o in cloud.calls) and not cloud.files


def test_cloudinary_not_configured_and_upload_failure(make_client, category_id, monkeypatch):
    from app.config import get_settings
    s = get_settings(); monkeypatch.setattr(s, "storage_provider", "cloudinary")
    a = make_client(); a.signup("Alice Khan", "alice@example.com")
    assert post_report(a, "lost", category_id, [png((200, 30, 30))]).status_code == 503
    use_cloudinary(monkeypatch, s); cloud = FakeCloud(monkeypatch); cloud.fail = True
    r = post_report(a, "lost", category_id, [png((200, 30, 30))])
    assert r.status_code == 502 and "network down" not in r.text
    assert a.get("/api/v1/reports/mine").json()["total"] == 0


def test_local_images_still_work_after_switching_to_cloudinary(make_client, category_id, monkeypatch):
    from app.config import get_settings
    s = get_settings(); a = make_client(); a.signup("Alice Khan", "alice@example.com")
    r = post_report(a, "lost", category_id, [png((30, 200, 30))])  # saved on local disk
    url = r.json()["images"][0]["url"] if isinstance(r.json()["images"][0], dict) else r.json()["images"][0]
    path = url if url.startswith("/") else "/" + url.split("/api/v1", 1)[-1]
    use_cloudinary(monkeypatch, s); FakeCloud(monkeypatch)
    assert a.get(path).status_code == 200  # served from the old local file, no cloud call needed


def test_claim_messages_dispute_and_admin_override(make_client, category_id):
    owner, finder, lost, found = full_flow(make_client, category_id)
    stranger = make_client()
    stranger.signup("Sam Stranger", "sam2@example.com")
    mid = owner.get("/api/v1/matches").json()["items"][0]["id"]
    cid = owner.post("/api/v1/claims", json={"match_id": mid, "message": "This is my wallet, I lost it", "private_verification_details": "card"}).json()["id"]
    # messages: only the two parties (and admins) can read or write
    assert owner.post(f"/api/v1/claims/{cid}/messages", json={"body": "When can we meet?"}).status_code == 201
    assert stranger.get(f"/api/v1/claims/{cid}/messages").status_code == 404
    assert stranger.post(f"/api/v1/claims/{cid}/messages", json={"body": "hello"}).status_code == 404
    assert finder.get(f"/api/v1/claims/{cid}").json()["unread_messages"] == 1
    msgs = finder.get(f"/api/v1/claims/{cid}/messages").json()
    assert msgs[0]["body"] == "When can we meet?" and msgs[0]["mine"] is False and msgs[0]["sender_role"] == "claimant"
    assert finder.get(f"/api/v1/claims/{cid}").json()["unread_messages"] == 0  # reading marks as read
    finder.patch(f"/api/v1/claims/{cid}/review", json={"status": "approved"})
    finder.post(f"/api/v1/claims/{cid}/handover")
    # dispute needs a reason, can be raised once, and an administrator settles it
    assert owner.post(f"/api/v1/claims/{cid}/dispute", json={"note": "no"}).status_code == 422
    assert owner.post(f"/api/v1/claims/{cid}/dispute", json={"note": "I never received the item"}).json()["disputed"] is True
    assert owner.post(f"/api/v1/claims/{cid}/dispute", json={"note": "I never received the item"}).status_code == 409
    admin = make_client()
    admin.login("admin@example.com", "Admin12345")
    assert admin.get(f"/api/v1/claims/{cid}/messages").status_code == 200
    r = admin.patch(f"/api/v1/admin/claims/{cid}", json={"status": "rejected", "note": "Item not received"}).json()
    assert r["status"] == "rejected"
    assert owner.get(f"/api/v1/reports/lost/{lost['id']}").json()["status"] == "active"
    assert owner.post(f"/api/v1/claims/{cid}/messages", json={"body": "still there?"}).status_code == 409  # closed


def test_duplicate_photo_is_rejected_and_job_queue_is_idempotent(make_client, category_id):
    from app import database
    from app.models import ProcessingJob
    from sqlalchemy import select

    c = make_client()
    c.signup("Dana Duplicate", "dana@example.com")
    body = report_data(category_id)
    r = c.post("/api/v1/reports/lost", data={"data": json.dumps({**body, "lost_date": today(-1)})}, files=[("images", ("a.png", png((0, 0, 0)), "image/png"))])
    assert r.status_code == 201, r.text
    rid = r.json()["id"]
    dup = c.post(f"/api/v1/images/lost/{rid}", files=[("files", ("b.png", png((0, 0, 0)), "image/png"))])
    assert dup.status_code == 422 and "duplicates" in dup.text
    with database.SessionLocal() as db:
        jobs = db.scalars(select(ProcessingJob).where(ProcessingJob.report_id == uuid.UUID(rid))).all()
        assert len(jobs) >= 1 and all(j.status in ("done", "queued") for j in jobs)


def test_admin_ai_endpoints_and_csv_export(make_client, category_id):
    owner, finder, lost, found = full_flow(make_client, category_id)
    admin = make_client()
    admin.login("admin@example.com", "Admin12345")
    st = admin.get("/api/v1/admin/ai/status").json()
    assert st["weights"]["image"] == 0.4 and st["jobs"]["failed"] == 0 and "image_model" in st
    jobs = admin.get("/api/v1/admin/ai/jobs").json()
    assert jobs["total"] >= 2 and all(j["status"] == "done" for j in jobs["items"])
    assert owner.get("/api/v1/admin/ai/status").status_code == 403 and owner.get("/api/v1/admin/export/reports.csv").status_code == 403
    csv_text = admin.get("/api/v1/admin/export/reports.csv").text
    assert csv_text.startswith("type,id,title") and "latitude" not in csv_text and "private" not in csv_text.lower()
    assert admin.post(f"/api/v1/admin/ai/jobs/{jobs['items'][0]['id']}/retry").status_code == 202
    assert any(a["action"] == "export_reports_csv" for a in admin.get("/api/v1/admin/audit").json())


def test_branding_logo_and_favicon_upload(make_client):
    import io

    from PIL import Image

    admin = make_client()
    admin.login("admin@example.com", "Admin12345")
    user = make_client()
    user.signup("Una User", "una@example.com")
    big = io.BytesIO()
    Image.new("RGB", (800, 600), (30, 60, 200)).save(big, "PNG")
    assert user.post("/api/v1/admin/branding/logo", files={"file": ("l.png", big.getvalue(), "image/png")}).status_code == 403
    assert admin.post("/api/v1/admin/branding/logo", files={"file": ("x.png", b"<svg onload=alert(1)>", "image/svg+xml")}).status_code == 422  # not a raster image
    assert admin.post("/api/v1/admin/branding/logo", files={"file": ("big.png", b"0" * (2 * 1024 * 1024 + 5), "image/png")}).status_code == 413
    r = admin.post("/api/v1/admin/branding/logo", files={"file": ("l.png", big.getvalue(), "image/png")})
    assert r.status_code == 200 and r.json()["logo"].startswith("data:image/png;base64,")
    assert admin.post("/api/v1/admin/branding/favicon", files={"file": ("f.png", big.getvalue(), "image/png")}).json()["favicon"]
    # anonymous visitors see it, and saving the text settings keeps the images
    pub = make_client().get("/api/v1/branding").json()
    assert pub["logo"] and pub["favicon"]
    saved = admin.put("/api/v1/admin/branding", json={**{k: pub[k] for k in ("name", "tagline", "footer_text", "colors", "links")}, "name": "Campus Finder", "logo": None}).json()
    assert saved["name"] == "Campus Finder" and saved["logo"] == pub["logo"]  # a client cannot overwrite or clear the image through PUT
    assert admin.delete("/api/v1/admin/branding/logo").json()["logo"] is None


def test_saved_search_notifies_once_and_respects_preferences(make_client, category_id):
    watcher, poster = make_client(), make_client()
    watcher.signup("Wanda Watcher", "wanda@example.com")
    poster.signup("Paul Poster", "paul@example.com")
    r = watcher.post("/api/v1/saved-searches", json={"name": "Black wallet", "kind": "found", "q": "wallet", "color": "Black"})
    assert r.status_code == 201
    assert watcher.post("/api/v1/saved-searches", json={"name": "bad", "kind": "other"}).status_code == 422
    poster.post("/api/v1/reports/found", data={"data": json.dumps({**report_data(category_id), "found_date": today(-1)})})
    poster.post("/api/v1/reports/found", data={"data": json.dumps({**report_data(category_id, title="Red umbrella", color="Red", description="Red umbrella left in hall"), "found_date": today(-1)})})
    notes = watcher.get("/api/v1/notifications").json()["items"]
    assert [n["notification_type"] for n in notes].count("saved_search_match") == 1  # only the matching report
    assert poster.get("/api/v1/saved-searches").json() == [] and watcher.delete(f"/api/v1/saved-searches/{r.json()['id']}").status_code == 204
    # a user who turned saved-search alerts off gets nothing
    watcher.post("/api/v1/saved-searches", json={"name": "again", "kind": "found", "q": "wallet"})
    watcher.patch("/api/v1/users/me", json={"preferences": {"saved": False}})
    poster.post("/api/v1/reports/found", data={"data": json.dumps({**report_data(category_id), "found_date": today(-1)})})
    assert [n["notification_type"] for n in watcher.get("/api/v1/notifications").json()["items"]].count("saved_search_match") == 1


def test_message_abuse_report_block_thumbnail_and_exports(make_client, category_id):
    owner, finder, lost, found = full_flow(make_client, category_id)
    mid = owner.get("/api/v1/matches").json()["items"][0]["id"]
    cid = owner.post("/api/v1/claims", json={"match_id": mid, "message": "This is my wallet, I lost it", "private_verification_details": "card"}).json()["id"]
    msg = owner.post(f"/api/v1/claims/{cid}/messages", json={"body": "give it to me now"}).json()
    assert owner.post(f"/api/v1/claims/{cid}/messages/{msg['id']}/report", json={"note": "abusive tone"}).status_code == 404  # cannot report your own message
    assert finder.post(f"/api/v1/claims/{cid}/messages/{msg['id']}/report", json={"note": "abusive tone"}).status_code == 202
    assert finder.post(f"/api/v1/claims/{cid}/block-messages").json()["messages_blocked"] is True
    assert owner.post(f"/api/v1/claims/{cid}/messages", json={"body": "hello?"}).status_code == 409
    admin = make_client()
    admin.login("admin@example.com", "Admin12345")
    assert admin.post(f"/api/v1/claims/{cid}/messages", json={"body": "An admin is looking at this."}).status_code == 201
    an = admin.get("/api/v1/admin/analytics").json()
    assert an["claims"]["total"] == 1 and an["matches"]["suggested"] >= 1 and an["claims"]["confirmed_returns"] == 0 and "color_distribution" in an
    for name in ("claims", "matches"):
        r = admin.get(f"/api/v1/admin/export/{name}.csv")
        assert r.status_code == 200 and "private" not in r.text.lower() and owner.get(f"/api/v1/admin/export/{name}.csv").status_code == 403
    img = owner.get(f"/api/v1/reports/lost/{lost['id']}").json()["images"]
    if img:
        t = owner.get(img[0]["url"] + "?w=128")
        assert t.status_code == 200 and t.headers["content-type"] == "image/jpeg"
