"""API regression tests using fictional applicants, injected bundles and temporary files."""

import json
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from backend.app.main import create_app

CASE = json.loads(Path("data/samples/applicant_a.json").read_text())
ROUTE = "/api/v1/assess"


class FictionalModel:
    version = "synthetic-test"
    support = {
        "categories": {"purpose": {"debt_consolidation": 1}},
        "numeric": {"fico_range_low": {"min": 660, "max": 845}},
    }

    def predict(self, features):
        assert features["delinq_2yrs"] == 0
        return 0.125


@pytest.fixture
def client():
    with TestClient(create_app(lambda: FictionalModel())) as test_client:
        yield test_client


def test_assessment_and_metadata(client):
    assert client.get("/health").json()["model_loaded"]
    assert client.get("/api/v1/metadata").json()["supported_term_months"] == [36]
    result = client.post(ROUTE, json=CASE).json()
    assert result["risk"]["predicted_chargeoff_probability"] == 0.125
    assert result["affordability"]["emi_usd"] == pytest.approx(498.214647)
    assert result["eligibility"]["status"] == "PASS"


@pytest.mark.parametrize("updates,status", [
    ({"fico_range_low": None}, "WITHHELD"),
    ({"purpose": "unfamiliar"}, "WITHHELD"),
    ({"emp_length": None, "revol_util": None}, "AVAILABLE"),
    ({"dti": 0, "existing_monthly_debt_usd": 0}, "AVAILABLE"),
    ({"fico_range_low": 650}, "AVAILABLE"),
])
def test_evidence_and_support(client, updates, status):
    result = client.post(ROUTE, json=CASE | updates).json()
    assert result["risk"]["status"] == status
    if status == "WITHHELD":
        assert result["risk"]["predicted_chargeoff_probability"] is None
        assert result["risk"]["reason_codes"]
    if updates == {"fico_range_low": 650}:
        assert result["support"]["warnings"]


@pytest.mark.parametrize("updates", [
    {"term_months": 60}, {"dti": 21}, {"annual_inc": "secret-value"},
])
def test_invalid_fields(client, updates):
    response = client.post(ROUTE, json=CASE | updates)
    assert response.status_code == 422
    assert "secret-value" not in response.text


def test_body_errors(client):
    assert client.post(ROUTE, content="{}").status_code == 415
    headers = {"Content-Type": "application/json"}
    assert client.post(ROUTE, content="{", headers=headers).status_code == 422
    assert client.post(ROUTE, content=" " * 65537, headers=headers).status_code == 413


def test_degraded():
    with TestClient(create_app(lambda: None)) as client:
        assert not client.get("/health").json()["model_loaded"]
        assert client.post(ROUTE, json=CASE).status_code == 503
        assert client.post(ROUTE, json=CASE | {"fico_range_low": None}).status_code == 200


def test_bundle_rejects_tampering_before_deserialization(tmp_path, monkeypatch):
    import hashlib

    from backend.app import model_loading
    from backend.app.schemas import MODEL_FEATURES

    def write(name, value):
        data = json.dumps(value).encode()
        (tmp_path / name).write_bytes(data)
        return hashlib.sha256(data).hexdigest()

    audit = write("audit.json", {"output_sha256": {"development.csv": "development"}})
    manifest = {
        "schema_version": 1, "features": list(MODEL_FEATURES), "units": model_loading.UNITS,
        "label_map": model_loading.LABELS, "positive_class": 1, "term_months": 36,
        "protocol": "revive-s2-v1", "scope": "authorized-local", "frozen": True,
        "model": "logistic", "calibration": "sigmoid", "environment": model_loading.environment(),
        "artifact": "revive_risk_pipeline.joblib", "artifact_sha256": "0" * 64,
        "input_sha256": {"development": "development"},
    }
    monkeypatch.setattr(model_loading, "AUDIT_HASH", audit)
    monkeypatch.setattr(model_loading, "MANIFEST_HASH", write("model_manifest.json", manifest))
    (tmp_path / manifest["artifact"]).write_bytes(b"invalid")
    monkeypatch.setattr(model_loading.joblib, "load", lambda *_: pytest.fail("unverified load"))
    with pytest.raises(ValueError, match="digest"):
        model_loading.load_bundle(tmp_path, tmp_path / "audit.json")
    (tmp_path / "model_manifest.json").write_text("{}")
    with pytest.raises(ValueError, match="digest"):
        model_loading.load_bundle(tmp_path, tmp_path / "audit.json")


def test_startup_and_scoring_errors_are_sanitized(caplog):
    def failed_load():
        raise ValueError("secret-path")

    with TestClient(create_app(failed_load)) as test_client:
        assert test_client.get("/health").json()["status"] == "degraded"

    class Broken(FictionalModel):
        def predict(self, features):
            raise ValueError("secret-borrower-data")

    with TestClient(create_app(Broken)) as test_client:
        assert test_client.post(ROUTE, json=CASE).status_code == 503
    assert "secret-path" not in caplog.text
    assert "secret-borrower-data" not in caplog.text


def test_dev_docs():
    with TestClient(create_app(FictionalModel, dev_docs=True)) as client:
        assert client.get("/docs").status_code == 200
        assert ROUTE in client.get("/openapi.json").json()["paths"]
        assert client.post(ROUTE, json=CASE).status_code == 200


def test_docs_off_by_default(client):
    assert client.get("/docs").status_code == 404
    assert client.get("/openapi.json").status_code == 404


def test_prediction_failure_degrades_health():
    class Broken(FictionalModel):
        def predict(self, features):
            return float("nan")

    with TestClient(create_app(Broken)) as client:
        assert client.get("/health").json()["status"] == "degraded"


@pytest.mark.parametrize("updates,code", [
    ({"fico_range_low": None}, "REQUIRED_EVIDENCE"),
    ({"fico_range_low": 650}, "MODEL_SUPPORT"),
])
def test_review_has_policy_reason(client, updates, code):
    eligibility = client.post(ROUTE, json=CASE | updates).json()["eligibility"]
    assert eligibility["status"] == "REVIEW"
    assert any(check["code"] == code and check["result"] == "REVIEW"
               for check in eligibility["checks"])


@pytest.mark.parametrize("value", ["-1", "NaN", "Infinity", "-Infinity", "1e999"])
def test_invalid_numeric_json(client, value):
    body = json.dumps(CASE).replace('"annual_inc": 60000', f'"annual_inc": {value}')
    assert client.post(ROUTE, content=body, headers={"content-type": "application/json"}).status_code == 422


def test_exact_body_limit(client):
    body = json.dumps(CASE).encode().ljust(65536)
    headers = {"content-type": "application/json"}
    assert client.post(ROUTE, content=body, headers=headers).status_code == 200
    assert client.post(ROUTE, content=body + b" ", headers=headers).status_code == 413


def test_body_disconnect():
    import asyncio

    async def request():
        messages = iter([{"type": "http.request", "body": b"{", "more_body": True},
                         {"type": "http.disconnect"}])
        sent = []

        async def receive():
            return next(messages)

        async def send(message):
            sent.append(message)

        app = create_app(FictionalModel)
        await app(
            {"type": "http", "method": "POST", "path": ROUTE, "root_path": "",
             "scheme": "http", "query_string": b"", "headers": [(b"content-type", b"application/json")]},
            receive, send,
        )
        assert sent[0]["status"] == 400

    asyncio.run(request())
