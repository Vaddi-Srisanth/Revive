import json
from pathlib import Path
from unittest.mock import MagicMock
from uuid import uuid4

import pytest
from starlette.testclient import TestClient

pytest.importorskip("sqlalchemy")
pytest.importorskip("mysql.connector")

from sqlalchemy import insert, select, text  # noqa: E402
from sqlalchemy.exc import OperationalError  # noqa: E402

from backend.app.review_records import PREFIX, create_review_app, mysql_engine, records  # noqa: E402

TOKEN = "fictional-test-token-" + "a" * 32
HEADERS = {"Authorization": f"Bearer {TOKEN}"}
PAYLOAD = {"applicant_label": "Fictional review test", "review_notes": "Synthetic notes only."}
CONFIG = Path(__file__).resolve().parents[2] / "secrets" / "reviews" / "credentials.json"


def client(engine=None, **kwargs):
    return TestClient(create_review_app(engine=engine, access_token=TOKEN),
                      base_url="http://127.0.0.1:8001", client=("127.0.0.1", 50000), **kwargs)


@pytest.mark.parametrize("method,path", [
    ("GET", ""), ("POST", ""), ("GET", f"/{uuid4()}"),
    ("PATCH", f"/{uuid4()}"), ("DELETE", f"/{uuid4()}"),
])
def test_all_operations_require_token(method, path):
    with client() as api:
        assert api.request(method, PREFIX + path).status_code == 401
        assert api.request(method, PREFIX + path, headers={"Authorization": "Bearer wrong"}).status_code == 401


@pytest.mark.parametrize("header", [
    {"Host": "public.example"}, {"Origin": "https://public.example"},
    {"X-Forwarded-For": "127.0.0.1"}, {"Forwarded": "for=127.0.0.1"},
])
def test_rejects_public_host_origin_and_proxy(header):
    with client() as api:
        assert api.get(PREFIX, headers=HEADERS | header).status_code in (400, 403)


@pytest.mark.parametrize("data", [
    {"applicant_label": " "}, {"applicant_label": "x" * 65},
    PAYLOAD | {"predicted_probability": 0.5},
    PAYLOAD | {"review_notes": "x" * 1001}, PAYLOAD | {"applicant_label": 8},
])
def test_invalid_create(data):
    with client() as api:
        assert api.post(PREFIX, headers=HEADERS, json=data).status_code == 422


def test_missing_database_body_limit_and_invalid_paths():
    with client() as api:
        assert api.get(PREFIX, headers=HEADERS).status_code == 503
        assert api.post(PREFIX, headers=HEADERS, json=PAYLOAD).status_code == 503
        assert api.post(PREFIX, headers=HEADERS, content="bad").status_code == 415
        json_headers = HEADERS | {"Content-Type": "application/json"}
        assert api.post(PREFIX, headers=json_headers, content="x" * 8193).status_code == 413
        assert api.get(f"{PREFIX}/bad", headers=HEADERS).status_code == 422
        assert api.get(f"{PREFIX}?limit=51", headers=HEADERS).status_code == 422
        assert api.patch(f"{PREFIX}/{uuid4()}", headers=HEADERS,
                         json=PAYLOAD | {"workflow_status": "INVALID"}).status_code == 422


def test_transaction_exits_with_error_and_hides_driver_details():
    engine = MagicMock()
    connection = engine.begin.return_value.__enter__.return_value
    connection.execute.side_effect = OperationalError("INSERT", {}, RuntimeError("private"))
    with client(engine) as api:
        response = api.post(PREFIX, headers=HEADERS, json=PAYLOAD)
    assert response.status_code == 503
    assert "private" not in response.text
    args = engine.begin.return_value.__exit__.call_args.args
    assert args[0] is OperationalError


@pytest.mark.skipif(not CONFIG.is_file(), reason="Dedicated review MySQL is not provisioned")
def test_real_mysql_crud_and_app_restart():
    password = json.loads(CONFIG.read_text(encoding="utf-8"))["db_password"]
    engine = mysql_engine(password)
    record_id = None
    sample = PAYLOAD | {"applicant_label": f"Fictional QA {uuid4()}"}
    try:
        with engine.connect() as connection:
            assert connection.execute(text("SELECT VERSION()")).scalar_one().startswith("8.0.")
        with client(engine) as api:
            created = api.post(PREFIX, headers=HEADERS, json=sample)
            assert created.status_code == 201
            record_id = created.json()["id"]
            path = f"{PREFIX}/{record_id}"
            assert created.json()["workflow_status"] == "OPEN"
            assert api.patch(path, headers=HEADERS,
                             json=sample | {"workflow_status": "CLOSED"}).status_code == 409
            assert api.get(path, headers=HEADERS).json()["workflow_status"] == "OPEN"
            with engine.connect() as connection:
                assert connection.execute(select(records.c.applicant_label).where(
                    records.c.id == record_id)).scalar_one() == sample["applicant_label"]
            # A real server rollback must undo the insert when a later statement fails.
            temporary_id = str(uuid4())
            original = created.json()
            with pytest.raises(RuntimeError, match="Test rollback"):
                with engine.begin() as connection:
                    connection.execute(insert(records).values(**(original | {"id": temporary_id})))
                    raise RuntimeError("Test rollback")
            assert api.get(f"{PREFIX}/{temporary_id}", headers=HEADERS).status_code == 404
        # New app, engine and connection pool simulate a serving process restart.
        with client(mysql_engine(password)) as restarted:
            assert restarted.get(path, headers=HEADERS).json() == created.json()
            assert record_id in {r["id"] for r in restarted.get(
                PREFIX + "?limit=50", headers=HEADERS).json()}
            changed = {"workflow_status": "IN_REVIEW", "review_notes": "Edited synthetic note."}
            response = restarted.patch(path, headers=HEADERS, json=changed)
            assert response.status_code == 200 and response.json()["review_notes"] == changed["review_notes"]
            assert response.json()["applicant_label"] == sample["applicant_label"]
            assert restarted.get(path, headers=HEADERS).json()["workflow_status"] == "IN_REVIEW"
            assert restarted.patch(path, headers=HEADERS, json={}).status_code == 422
            assert restarted.patch(path, headers=HEADERS, json={"review_notes": None}).status_code == 422
            assert restarted.delete(path, headers=HEADERS).status_code == 204
            assert restarted.get(path, headers=HEADERS).status_code == 404
            assert restarted.delete(path, headers=HEADERS).status_code == 404
            with engine.connect() as connection:
                assert connection.execute(select(records.c.id).where(
                    records.c.id == record_id)).scalar_one_or_none() is None
            record_id = None
    finally:
        if record_id:
            with client(mysql_engine(password)) as cleanup:
                cleanup.delete(f"{PREFIX}/{record_id}", headers=HEADERS)
        engine.dispose()
