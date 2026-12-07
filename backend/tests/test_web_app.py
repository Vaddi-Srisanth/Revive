"""Local web-app checks with explicitly synthetic bundles and temporary files."""

import hashlib
import json
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from backend.app import model_loading, web_app
from backend.app.eligibility_policy import POLICY_VERSION
from backend.app.schemas import MODEL_FEATURES
from backend.app.web_app import FRONTEND_ASSETS, HTML_PAGES, create_web_app

CASE = json.loads(Path("data/samples/applicant_a.json").read_text())


class FictionalBundle:
    version = "synthetic-production-v1"
    support = {
        "categories": {"purpose": {"debt_consolidation": 1}},
        "numeric": {"loan_amnt": {"min": 500, "max": 35000},
                    "fico_range_low": {"min": 660, "max": 845}},
    }

    def __init__(self):
        self.calls = 0

    def predict(self, _features):
        self.calls += 1
        return 0.125  # Synthetic fixture only; never shipped as a scoring fallback.


@pytest.fixture
def client():
    with TestClient(create_web_app(loader=FictionalBundle)) as test_client:
        yield test_client


def assert_headers(response, *, cache="no-store"):
    assert response.headers["cache-control"] == cache
    assert response.headers["x-content-type-options"] == "nosniff"
    assert response.headers["referrer-policy"] == "no-referrer"
    assert response.headers["x-frame-options"] == "DENY"
    csp = response.headers["content-security-policy"]
    assert "default-src 'none'" in csp and "worker-src 'self'" in csp
    assert "frame-ancestors 'none'" in csp and "'unsafe-inline'" not in csp
    assert "'unsafe-eval'" not in csp
    assert "access-control-allow-origin" not in response.headers
    assert "set-cookie" not in response.headers


@pytest.mark.parametrize("path", ["/", *(f"/{page}" for page in HTML_PAGES)])
def test_six_exact_pages_and_root_support_get_and_head(client, path):
    response = client.get(path)
    assert response.status_code == 200
    assert response.headers["content-type"].startswith("text/html")
    assert "REVIVE" in response.text
    assert_headers(response)
    head = client.head(path)
    assert head.status_code == 200 and head.content == b""
    assert int(head.headers["content-length"]) == len(response.content)
    assert_headers(head)


@pytest.mark.parametrize("asset", sorted(FRONTEND_ASSETS))
def test_only_enumerated_assets_have_correct_mime_and_cache(client, asset):
    response = client.get(f"/assets/{asset}")
    assert response.status_code == 200
    expected_type = web_app.MEDIA_TYPES[Path(asset).suffix]
    assert response.headers["content-type"].split(";")[0] == expected_type
    expected_cache = ("public, max-age=3600" if asset.startswith("fonts/") else
                      "no-store" if asset == "js/workspace-worker.js" else "no-cache")
    assert_headers(response, cache=expected_cache)
    head = client.head(f"/assets/{asset}")
    assert head.status_code == 200 and head.content == b""
    assert_headers(head, cache=expected_cache)


@pytest.mark.parametrize("path", [
    "/frontend/", "/frontend/README.md", "/README.md", "/AGENTS.md", "/.git/config",
    "/.env", "/data/samples/applicant_a.json", "/backend/app/main.py", "/machine_learning/train_model.py",
    "/artifacts/revive_risk_pipeline.joblib", "/data/data_audit.json",
    "/model_manifest.json", "/revive_risk_pipeline.joblib", "/data_audit.json",
    "/assets/", "/assets/fonts/", "/assets/fonts/SOURCES.txt",
    "/assets/fonts/InstrumentSans-OFL.txt", "/assets/new.js", "/assets/.env",
    "/assets/js/%2e%2e/%2e%2e/README.md", "/assets/%2e%2e%2fREADME.md",
    "/assets/%252e%252e/README.md", "/assets/js%5c..%5cREADME.md",
    "/assets/js/api-client.js/extra", "/assets/js/api-client.js%00",
])
def test_private_unknown_and_encoded_paths_are_not_public(client, path):
    response = client.get(path)
    assert response.status_code == 404
    assert_headers(response)


def test_symlink_cannot_escape_asset_or_html_root(tmp_path):
    frontend = tmp_path / "frontend"
    assets = frontend / "assets" / "js"
    assets.mkdir(parents=True)
    private = tmp_path / "private.js"
    private.write_text("private-marker")
    try:
        (assets / "api-client.js").symlink_to(private)
    except OSError:
        pytest.skip("Creating symlinks is unavailable in this Windows account")
    (frontend / "index.html").symlink_to(private)
    with TestClient(create_web_app(loader=lambda: None, frontend_root=frontend)) as client:
        for path in ["/assets/js/api-client.js", "/", "/index.html"]:
            response = client.get(path)
            assert response.status_code == 404
            assert "private-marker" not in response.text


def test_symlinked_assets_directory_cannot_escape_frontend(tmp_path):
    frontend = tmp_path / "frontend"
    frontend.mkdir()
    outside = tmp_path / "outside"
    (outside / "js").mkdir(parents=True)
    (outside / "js/api-client.js").write_text("private-marker")
    try:
        (frontend / "assets").symlink_to(outside, target_is_directory=True)
    except OSError:
        pytest.skip("Creating symlinks is unavailable in this Windows account")
    with TestClient(create_web_app(loader=lambda: None, frontend_root=frontend)) as client:
        assert client.get("/assets/js/api-client.js").status_code == 404


def test_allowed_filename_cannot_alias_unpublished_file_inside_assets(tmp_path):
    frontend = tmp_path / "frontend"
    assets = frontend / "assets" / "js"
    assets.mkdir(parents=True)
    (assets / "private.json").write_text("private-marker")
    try:
        (assets / "api-client.js").symlink_to(assets / "private.json")
    except OSError:
        pytest.skip("Creating symlinks is unavailable in this Windows account")
    with TestClient(create_web_app(loader=lambda: None, frontend_root=frontend)) as client:
        response = client.get("/assets/js/api-client.js")
        assert response.status_code == 404 and "private-marker" not in response.text


def test_canonical_slash_redirect_preserves_existing_router_behavior(client):
    response = client.get("/index.html/", follow_redirects=False)
    assert response.status_code == 307
    assert response.headers["location"].endswith("/index.html")
    assert_headers(response)


def test_development_documentation_stays_disabled_even_when_environment_enables_it(monkeypatch):
    monkeypatch.setenv("REVIVE_DEV_DOCS", "1")
    with TestClient(create_web_app(loader=FictionalBundle)) as client:
        for path in ["/docs", "/openapi.json", "/redoc", "/docs/oauth2-redirect"]:
            response = client.get(path)
            assert response.status_code == 404
            assert_headers(response)
        assert client.post("/api/v1/stability", json={}).status_code == 404


def test_production_preserves_genuine_api_contract_and_no_inference_for_additive_routes():
    bundle = FictionalBundle()
    with TestClient(create_web_app(loader=lambda: bundle)) as client:
        assert bundle.calls == 1  # Original main.py readiness prediction.
        assert client.get("/readyz").json() == {"status": "ready"}
        health = client.get("/health").json()
        assert health["status"] == "ok" and health["model_loaded"] is True
        assert client.get("/api/v1/metadata").json()["supported_term_months"] == [36]
        response = client.post("/api/v1/assess", json=CASE)
        assert response.status_code == 200
        assert response.json()["risk"]["predicted_chargeoff_probability"] == 0.125
        assert response.json()["affordability"]["emi_usd"] == pytest.approx(498.214647192768)
        assert bundle.calls == 2
        withheld = client.post("/api/v1/assess", json=CASE | {"fico_range_low": None})
        assert withheld.json()["risk"]["status"] == "WITHHELD"
        assert withheld.json()["risk"]["predicted_chargeoff_probability"] is None
        context = {
            "request_id": "synthetic-production-request", "assessment_id": "synthetic-assessment",
            "application": CASE, "expected_model_version": bundle.version,
            "expected_policy_version": POLICY_VERSION,
        }
        evidence = client.post("/api/v1/evidence/priority", json=context)
        assert evidence.status_code == 200 and evidence.json()["prediction_not_run"] is True
        alternatives = client.post("/api/v1/alternatives", json=context | {
            "minimum_financing_need_usd": 10000,
        })
        assert alternatives.status_code == 200
        assert alternatives.json()["risk_comparison_status"] == "NOT_COMPUTED"
        assert [row["loan_amnt"] for row in alternatives.json()["alternatives"]] == [13500, 12000, 10000]
        assert bundle.calls == 2
        for response in [client.get("/readyz"), evidence, alternatives, withheld]:
            assert_headers(response)


def test_unavailable_model_keeps_frontend_and_withheld_finance_safe():
    with TestClient(create_web_app(loader=lambda: None)) as client:
        assert client.get("/health").json()["status"] == "degraded"
        response = client.get("/readyz")
        assert response.status_code == 503 and response.json() == {"status": "unavailable"}
        assert_headers(response)
        assert client.post("/api/v1/assess", json=CASE).status_code == 503
        withheld = client.post("/api/v1/assess", json=CASE | {"fico_range_low": None})
        assert withheld.status_code == 200 and withheld.json()["risk"]["status"] == "WITHHELD"
        assert client.get("/").status_code == 200


def test_default_factory_reuses_the_canonical_verified_loader(monkeypatch):
    calls = []

    def verified_loader():
        calls.append("canonical-loader")
        return FictionalBundle()

    monkeypatch.setattr(web_app, "load_bundle", verified_loader)
    with TestClient(create_web_app()) as client:
        assert client.get("/readyz").status_code == 200
    assert calls == ["canonical-loader"]


@pytest.mark.parametrize("failure", ["missing", "tampered_manifest", "tampered_model", "wrong_environment"])
def test_unverified_or_incompatible_bundle_fails_closed_before_deserialization(tmp_path, monkeypatch,
                                                                            failure, caplog):
    def write_json(name, value):
        data = json.dumps(value).encode()
        (tmp_path / name).write_bytes(data)
        return hashlib.sha256(data).hexdigest()

    audit_hash = write_json("data_audit.json", {
        "output_sha256": {"development.csv": "synthetic-development"},
        "development": FictionalBundle.support,
    })
    manifest = {
        "schema_version": 1, "features": list(MODEL_FEATURES), "units": model_loading.UNITS,
        "label_map": model_loading.LABELS, "positive_class": 1, "term_months": 36,
        "protocol": "revive-s2-v1", "scope": "authorized-local", "frozen": True,
        "model": "logistic", "calibration": "sigmoid", "environment": model_loading.environment(),
        "artifact": "revive_risk_pipeline.joblib", "artifact_sha256": "0" * 64,
        "input_sha256": {"development": "synthetic-development"},
    }
    if failure == "wrong_environment":
        manifest["environment"] = {"python": "unsupported-synthetic-runtime"}
    # Only these synthetic temporary fixture digests are patched; real pins stay untouched.
    monkeypatch.setattr(model_loading, "AUDIT_HASH", audit_hash)
    monkeypatch.setattr(model_loading, "MANIFEST_HASH", write_json("model_manifest.json", manifest))
    (tmp_path / "revive_risk_pipeline.joblib").write_bytes(b"synthetic-untrusted-bytes")
    if failure == "missing":
        (tmp_path / "model_manifest.json").unlink()
    elif failure == "tampered_manifest":
        (tmp_path / "model_manifest.json").write_text("{}")
    monkeypatch.setattr(model_loading.joblib, "load", lambda *_: pytest.fail("unverified deserialization"))
    with TestClient(create_web_app(loader=lambda: model_loading.load_bundle(
        run=tmp_path, audit=tmp_path / "data_audit.json",
    ))) as client:
        assert client.get("/readyz").status_code == 503
        assert client.get("/health").json()["model_loaded"] is False
        assert client.post("/api/v1/assess", json=CASE).status_code == 503
    assert str(tmp_path) not in caplog.text and "synthetic-untrusted-bytes" not in caplog.text


@pytest.mark.parametrize("method,path,kwargs,status", [
    ("GET", "/health", {}, 200), ("GET", "/api/v1/metadata", {}, 200),
    ("POST", "/api/v1/assess", {"json": {"annual_inc": "private-input-marker"}}, 422),
    ("POST", "/api/v1/assess", {"content": "{}"}, 415),
    ("POST", "/api/v1/assess", {"content": " " * 65537,
                                  "headers": {"content-type": "application/json"}}, 413),
    ("POST", "/index.html", {}, 405), ("GET", "/not-a-page", {}, 404),
])
def test_success_and_error_responses_are_private_and_have_security_headers(client, method, path,
                                                                         kwargs, status, caplog):
    response = client.request(method, path, **kwargs)
    assert response.status_code == status
    assert_headers(response)
    assert "private-input-marker" not in response.text + caplog.text


def test_security_headers_also_wrap_unhandled_errors():
    app = create_web_app(loader=lambda: None)

    @app.app.get("/synthetic-test-error")
    def broken():
        raise RuntimeError("private-error-marker")

    with TestClient(app, raise_server_exceptions=False) as client:
        response = client.get("/synthetic-test-error")
        assert response.status_code == 500
        assert "private-error-marker" not in response.text
        assert_headers(response)
