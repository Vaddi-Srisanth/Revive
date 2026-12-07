"""External smoke-client safeguards with synthetic HTTP responses; no network."""

import json
from copy import deepcopy
from pathlib import Path
from urllib.error import HTTPError

import pytest

from local_execution import check_readiness as readiness

ORIGIN = "https://approved.example"
CASE = json.loads((Path(__file__).resolve().parents[2] / "data/samples/applicant_a.json").read_text())


class SyntheticResponse:
    def __init__(self, payload, *, status=200, content_type="application/json"):
        self.content = payload if isinstance(payload, bytes) else json.dumps(payload).encode()
        self.status = status
        self.headers = {"Content-Type": content_type}
        self.read_limits = []

    def __enter__(self):
        return self

    def __exit__(self, *_args):
        return False

    def read(self, limit):
        self.read_limits.append(limit)
        return self.content[:limit]


class SyntheticOpener:
    def __init__(self, responses):
        self.responses = responses
        self.requests = []

    def open(self, request, *, timeout):
        self.requests.append((request, timeout))
        next_response = self.responses[len(self.requests) - 1]
        if isinstance(next_response, Exception):
            raise next_response
        return next_response


@pytest.fixture
def transport(tmp_path, monkeypatch):
    root = tmp_path / "synthetic-smoke-root"
    (root / "data/samples").mkdir(parents=True)
    (root / "data/samples/applicant_a.json").write_text(json.dumps(CASE))
    monkeypatch.setattr(readiness, "ROOT", root)
    responses = [
        SyntheticResponse({"status": "ready"}),
        SyntheticResponse({"status": "ok", "model_loaded": True,
                           "model_version": "synthetic-smoke-v1", "policy_version": "demo-policy-v1"}),
        SyntheticResponse({"model_version": "synthetic-smoke-v1", "policy_version": "demo-policy-v1",
                           "currency": "USD", "supported_term_months": [36],
                           "illustrative_apr": 0.12, "illustrative_max_burden_pct": 40}),
        SyntheticResponse({"assessment_id": "synthetic-assessment", "risk": {
            "status": "AVAILABLE", "model_version": "synthetic-smoke-v1",
            "predicted_chargeoff_probability": 0.125,  # Explicit synthetic transport fixture.
        }}),
        SyntheticResponse({"risk": {"status": "WITHHELD", "predicted_chargeoff_probability": None}}),
        SyntheticResponse({"prediction_not_run": True}),
        SyntheticResponse({"prediction_not_run": True, "risk_comparison_status": "NOT_COMPUTED",
                           "alternatives": [{}, {}, {}]}),
    ]
    opener = SyntheticOpener(responses)

    def build_opener(*handlers):
        assert len(handlers) == 1 and isinstance(handlers[0], readiness.NoRedirects)
        return opener

    monkeypatch.setattr(readiness.urllib.request, "build_opener", build_opener)
    return opener


@pytest.mark.parametrize("origin", [
    "https://approved.example", "https://approved.example/", "https://approved.example:443",
    "http://127.0.0.1:8000", "http://localhost:8000/", "http://[::1]:8000",
])
def test_only_https_or_exact_loopback_http_origins_are_accepted(origin):
    assert readiness.check_origin(origin) == origin.rstrip("/")


@pytest.mark.parametrize("origin", [
    "http://approved.example", "http://192.168.1.1", "http://127.0.0.1.evil.example",
    "http://2130706433", "ftp://approved.example", "file:///tmp/model.joblib", "approved.example",
    "https://user:secret@approved.example", "https://user@approved.example",
    "https://@approved.example", "https://:secret@approved.example",
    "https://approved.example/assessment.html", "https://approved.example/?borrower=private",
    "https://approved.example/#private", "https:///", "https://[invalid",
])
def test_credentials_non_origins_and_unapproved_cleartext_fail_before_network(monkeypatch, origin):
    monkeypatch.setattr(readiness.urllib.request, "build_opener",
                        lambda *_: pytest.fail("invalid origin reached transport"))
    with pytest.raises(ValueError):
        readiness.smoke(origin)


@pytest.mark.parametrize("timeout", [0, -1, 60.01, float("inf"), float("-inf"), float("nan")])
def test_invalid_timeouts_fail_before_network(monkeypatch, timeout):
    monkeypatch.setattr(readiness.urllib.request, "build_opener",
                        lambda *_: pytest.fail("invalid timeout reached transport"))
    with pytest.raises(ValueError, match="Timeout"):
        readiness.smoke(ORIGIN, timeout=timeout)


def test_success_uses_only_public_fictional_case_and_bounded_json_requests(transport):
    result = readiness.smoke(ORIGIN + "/", timeout=7.5)
    assert result["origin"] == ORIGIN and result["readiness"] == {"status": "ready"}
    assert result["fictional_assessment"]["risk"]["predicted_chargeoff_probability"] == 0.125
    assert result["missing_fico_assessment"]["risk"]["predicted_chargeoff_probability"] is None
    assert result["warm_assessment_seconds"] >= 0 and result["smoke_seconds"] >= 0
    assert [request.full_url.removeprefix(ORIGIN) for request, _ in transport.requests] == [
        "/readyz", "/health", "/api/v1/metadata", "/api/v1/assess", "/api/v1/assess",
        "/api/v1/evidence/priority", "/api/v1/alternatives",
    ]
    assert all(timeout == 7.5 for _, timeout in transport.requests)
    assert all(response.read_limits == [readiness.MAX_RESPONSE + 1] for response in transport.responses)
    bodies = [json.loads(request.data) for request, _ in transport.requests if request.data]
    first, missing, evidence, alternatives = bodies
    assert {key: value for key, value in first.items() if key != "request_id"} == CASE
    expected_missing = deepcopy(CASE) | {"fico_range_low": None}
    assert {key: value for key, value in missing.items() if key != "request_id"} == expected_missing
    assert first["request_id"] != missing["request_id"]
    for body in [evidence, alternatives]:
        assert body["application"] == first
        assert body["assessment_id"] == "synthetic-assessment"
        assert body["expected_model_version"] == "synthetic-smoke-v1"
        assert body["expected_policy_version"] == "demo-policy-v1"
    assert alternatives["minimum_financing_need_usd"] == 10000 and alternatives["max_candidates"] == 3
    for request, _ in transport.requests:
        assert "Authorization" not in request.headers and "Cookie" not in request.headers
        assert request.headers["Accept"] == "application/json"
        if request.data:
            assert request.headers["Content-type"] == "application/json"


@pytest.mark.parametrize("payload", [{}, {"status": "unavailable"}, {"status": "ready-ish"}])
def test_http_success_without_ready_payload_is_not_accepted(transport, payload):
    transport.responses[0] = SyntheticResponse(payload)
    with pytest.raises(ValueError, match="ready|readiness|Ready"):
        readiness.smoke(ORIGIN)
    assert len(transport.requests) <= 3
    assert all(request.data is None for request, _ in transport.requests)


@pytest.mark.parametrize("payload", [None, [], "private-server-marker", 0, True])
def test_json_scalars_and_arrays_fail_safely_as_malformed_contracts(transport, payload):
    transport.responses[0] = SyntheticResponse(payload)
    with pytest.raises(ValueError):
        readiness.smoke(ORIGIN)


@pytest.mark.parametrize("content_type", ["text/html", "application/json-invalid", "text/plain;application/json"])
def test_non_json_media_type_is_rejected(transport, content_type):
    transport.responses[0] = SyntheticResponse({"status": "ready"}, content_type=content_type)
    with pytest.raises(ValueError):
        readiness.smoke(ORIGIN)


def test_json_charset_media_type_is_supported(transport):
    transport.responses[0].headers["Content-Type"] = "application/json; charset=utf-8"
    assert readiness.smoke(ORIGIN)["readiness"] == {"status": "ready"}


@pytest.mark.parametrize("content", [b"{", b"private-server-marker", b"\xff", b" " * (readiness.MAX_RESPONSE + 1)])
def test_malformed_or_oversized_response_is_rejected(transport, content):
    response = SyntheticResponse(content)
    transport.responses[0] = response
    with pytest.raises(ValueError):
        readiness.smoke(ORIGIN)
    assert response.read_limits == [readiness.MAX_RESPONSE + 1]


@pytest.mark.parametrize("status", [204, 301, 302, 307, 400, 503])
def test_non_success_http_responses_do_not_continue(transport, status):
    transport.responses[0] = SyntheticResponse({"status": "ready"}, status=status)
    with pytest.raises(ValueError):
        readiness.smoke(ORIGIN)
    assert len(transport.requests) == 1


def test_redirect_handler_never_sends_fictional_payload_to_another_origin():
    handler = readiness.NoRedirects()
    with pytest.raises(ValueError, match="redirect"):
        handler.redirect_request(None, None, 307, "Temporary Redirect", {}, "https://other.example")


@pytest.mark.parametrize("error", [TimeoutError("private-timeout-marker"),
                                  OSError("private-network-marker"),
                                  HTTPError(ORIGIN, 503, "private-http-marker", {}, None)])
def test_transport_failure_stops_without_additional_requests(transport, error):
    transport.responses[0] = error
    with pytest.raises(type(error)):
        readiness.smoke(ORIGIN)
    assert len(transport.requests) == 1


@pytest.mark.parametrize("updates", [
    {"model_version": "different-model"}, {"currency": "INR"}, {"supported_term_months": [60]},
    {"illustrative_apr": 0.15}, {"illustrative_max_burden_pct": 50},
])
def test_changed_model_or_financial_context_is_rejected_before_assessment(transport, updates):
    metadata = json.loads(transport.responses[2].content) | updates
    transport.responses[2] = SyntheticResponse(metadata)
    with pytest.raises(ValueError, match="context"):
        readiness.smoke(ORIGIN)
    assert len(transport.requests) == 3


@pytest.mark.parametrize("probability", [None, True, -0.01, 1.01, float("nan"), float("inf"), "0.125"])
def test_missing_invalid_or_nonfinite_risk_never_becomes_a_success(transport, probability):
    result = json.loads(transport.responses[3].content)
    result["risk"]["predicted_chargeoff_probability"] = probability
    transport.responses[3] = SyntheticResponse(result)
    with pytest.raises(ValueError, match="model output"):
        readiness.smoke(ORIGIN)


def test_missing_fico_must_remain_withheld_and_null(transport):
    transport.responses[4] = SyntheticResponse({"risk": {
        "status": "WITHHELD", "predicted_chargeoff_probability": 0,
    }})
    with pytest.raises(ValueError, match="WITHHELD"):
        readiness.smoke(ORIGIN)


@pytest.mark.parametrize("index", [3, 4])
@pytest.mark.parametrize("risk", [None, [], "private-malformed-risk-marker"])
def test_malformed_nested_risk_is_rejected_as_a_validation_error(transport, index, risk):
    transport.responses[index] = SyntheticResponse({"risk": risk})
    with pytest.raises(ValueError):
        readiness.smoke(ORIGIN)


@pytest.mark.parametrize("error", [ValueError("private-validation-marker"),
                                  TimeoutError("private-timeout-marker"),
                                  OSError("private-network-marker")])
def test_cli_failure_is_sanitized_and_does_not_print_response_or_origin(monkeypatch, capsys, error):
    monkeypatch.setattr(readiness.sys, "argv", ["check_readiness.py", "--origin", ORIGIN])

    def fail(*_args, **_kwargs):
        raise error

    monkeypatch.setattr(readiness, "smoke", fail)
    assert readiness.main() == 1
    captured = capsys.readouterr()
    assert captured.out == "" and "readiness verification failed" in captured.err
    assert "private-" not in captured.err and ORIGIN not in captured.err
