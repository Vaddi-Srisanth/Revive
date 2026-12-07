"""S6 synthetic dependency-policy tests; no portfolio data or fitted risk outputs."""

import asyncio
import json
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from pydantic import ValidationError

from backend.app.eligibility_policy import POLICY_VERSION
from backend.app.evidence_priority import review_evidence
from backend.app.main import create_app
from backend.app.schemas import EvidenceReviewRequest, EvidenceReviewResponse

CASE = json.loads(Path("data/samples/applicant_a.json").read_text())
ROUTE = "/api/v1/evidence/priority"
VERSION = "synthetic-evidence-v1"
SUPPORT = {
    "categories": {
        "emp_length": {"5 years": 1, "Unknown": 1},
        "home_ownership": {"RENT": 1},
        "purpose": {"debt_consolidation": 1},
    },
    "numeric": {
        "loan_amnt": {"min": 500, "max": 35000},
        "annual_inc": {"min": 1000, "max": 1000000},
        "dti": {"min": 0, "max": 60},
        "fico_range_low": {"min": 660, "max": 845},
        "delinq_2yrs": {"min": 0, "max": 20},
        "revol_util": {"min": 0, "max": 150},
        "inq_last_6mths": {"min": 0, "max": 10},
        "open_acc": {"min": 0, "max": 50},
    },
}


def payload(updates=None, **context):
    return {
        "application": CASE | (updates or {}),
        "assessment_id": "synthetic-assessment",
        "expected_model_version": VERSION,
        "expected_policy_version": POLICY_VERSION,
        "request_id": "synthetic-request",
    } | context


def reviewed(updates=None):
    return review_evidence(EvidenceReviewRequest(**payload(updates)), SUPPORT, VERSION)


def effects(item):
    return {effect.output: effect.effect for effect in item.affected_outputs}


class FictionalBundle:
    version = VERSION
    support = SUPPORT

    def __init__(self):
        self.calls = 0

    def predict(self, _features):
        self.calls += 1
        return 0.125  # Synthetic readiness/assessment fixture, never S6 ranking input.


@pytest.fixture
def bundle():
    return FictionalBundle()


@pytest.fixture
def client(bundle):
    with TestClient(create_app(lambda: bundle)) as test_client:
        yield test_client


def test_complete_evidence_has_no_invented_gaps_or_importance():
    result = reviewed()
    assert result.evidence_status == "SUFFICIENT"
    assert result.risk_evidence_status == "READY"
    assert result.prediction_not_run is True
    assert result.items == result.missing_fields == []
    assert result.required_evidence_present == result.required_evidence_total == 9
    assert result.affordability_status == "COMPLETE"
    assert result.eligibility_status == "PASS"
    assert result.model_version == VERSION
    assert "probability" not in result.model_dump_json()
    assert "This route does not run a prediction" in " ".join(result.requirements)


def test_missing_fico_blocks_only_risk_and_requires_policy_review():
    result = reviewed({"fico_range_low": None})
    assert result.evidence_status == "NEEDS_EVIDENCE"
    assert result.risk_evidence_status == "WITHHELD"
    assert result.eligibility_status == "REVIEW"
    assert result.emi_available and result.combined_burden_available
    assert result.missing_fields == ["fico_range_low"]
    assert len(result.items) == 1
    item = result.items[0]
    assert item.priority == "BLOCKING"
    assert effects(item) == {"HISTORICAL_RISK": "WITHHELD", "ILLUSTRATIVE_ELIGIBILITY": "REVIEW"}
    assert "Do not guess" in item.next_action


def test_financial_dependencies_precede_risk_only_and_informational_evidence():
    result = reviewed({
        "loan_amnt": None, "annual_inc": None, "dti": None,
        "existing_monthly_debt_usd": None, "fico_range_low": None,
        "emp_length": None, "revol_util": None,
    })
    assert [item.field for item in result.items] == [
        "loan_amnt", "annual_inc", "dti", "fico_range_low", "emp_length", "revol_util",
    ]
    assert [item.priority_rank for item in result.items] == [1, 2, 3, 4, 5, 6]
    assert effects(result.items[0]) == {
        "HISTORICAL_RISK": "WITHHELD", "EMI": "UNAVAILABLE",
        "COMBINED_BURDEN": "UNAVAILABLE", "ILLUSTRATIVE_ELIGIBILITY": "REVIEW",
    }
    assert result.affordability_status == "INCOMPLETE"
    assert not result.emi_available and not result.combined_burden_available
    assert result.required_evidence_present == 5
    assert result.items[2].correction_field == "debt-mode"
    assert "never assume zero debt" in result.items[2].next_action


@pytest.mark.parametrize("updates", [
    {"dti": None},
    {"existing_monthly_debt_usd": None},
    {"dti": 0, "existing_monthly_debt_usd": 0},
    {"dti": None, "existing_monthly_debt_usd": 0},
    {"dti": 0, "existing_monthly_debt_usd": None},
])
def test_derivable_debt_and_known_zeroes_are_not_missing(updates):
    result = reviewed(updates)
    assert not result.items
    assert result.missing_fields == []
    assert result.affordability_status == "COMPLETE"
    assert result.risk_evidence_status == "READY"


def test_missing_dti_and_debt_is_one_financial_anchor_finding():
    result = reviewed({"dti": None, "existing_monthly_debt_usd": None})
    assert len(result.items) == 1
    assert result.items[0].field == "dti"
    assert result.items[0].priority == "BLOCKING"
    assert result.emi_available and not result.combined_burden_available


def test_income_unlocks_a_supplied_debt_source_without_demanding_an_invented_new_source():
    result = reviewed({"annual_inc": None, "dti": None})
    assert [item.field for item in result.items] == ["annual_inc", "dti"]
    assert "Reuse a supplied source" in result.items[1].next_action
    assert not reviewed({"dti": None}).items


def test_allowed_missing_value_handling_is_informational_not_blocking():
    result = reviewed({"emp_length": None, "revol_util": None})
    assert result.evidence_status == "INFORMATIONAL"
    assert result.risk_evidence_status == "READY"
    assert result.eligibility_status == "PASS"
    assert result.required_evidence_present == 9
    assert [item.issue_code for item in result.items] == ["EMPLOYMENT_UNKNOWN", "UTILISATION_IMPUTED"]
    assert all(item.priority == "INFORMATIONAL" for item in result.items)


def test_unfamiliar_category_blocks_risk_while_numeric_support_is_review_only():
    result = reviewed({"purpose": "unsupported fictional category", "fico_range_low": 650})
    assert [item.issue_code for item in result.items] == ["UNSUPPORTED_CATEGORY", "OUTSIDE_OBSERVED_RANGE"]
    assert result.risk_evidence_status == "WITHHELD"
    assert result.missing_fields == []
    assert effects(result.items[0])["HISTORICAL_RISK"] == "WITHHELD"
    assert effects(result.items[1])["HISTORICAL_RISK"] == "CAVEAT"
    numeric = reviewed({"fico_range_low": 650})
    assert numeric.evidence_status == "NEEDS_REVIEW"
    assert numeric.risk_evidence_status == "READY"
    assert numeric.eligibility_status == "REVIEW"


def test_known_high_burden_is_policy_review_not_a_fabricated_gap_or_alternative():
    result = reviewed({"annual_inc": 36000, "dti": None})
    assert result.evidence_status == "NEEDS_REVIEW"
    assert result.missing_fields == []
    assert result.required_evidence_present == 9
    assert result.items[0].issue_code == "AFFORDABILITY_REVIEW"
    assert result.items[0].source == "affordability-policy"
    assert result.items[0].correction_field == "loan_amnt"
    assert "not an invented evidence gap" in result.items[0].reason
    assert "no loan alternative is generated" in result.items[0].next_action


def test_order_is_deterministic_immutable_and_support_iteration_independent():
    request = EvidenceReviewRequest(**payload({"purpose": "UNKNOWN", "fico_range_low": None,
                                             "emp_length": None, "revol_util": None}))
    before = request.model_dump()
    original = review_evidence(request, SUPPORT, VERSION)
    reversed_support = {"categories": dict(reversed(list(SUPPORT["categories"].items()))),
                        "numeric": dict(reversed(list(SUPPORT["numeric"].items())))}
    for _ in range(3):
        assert review_evidence(request, reversed_support, VERSION) == original
    assert request.model_dump() == before
    assert [item.field for item in original.items] == ["purpose", "fico_range_low", "emp_length", "revol_util"]


def test_simultaneous_reviews_cannot_mix_evidence_or_response_references():
    requests = [EvidenceReviewRequest(**payload(
        {"fico_range_low": None} if index % 2 else {"loan_amnt": None},
        request_id=f"synthetic-request-{index}", assessment_id=f"synthetic-assessment-{index}",
    )) for index in range(12)]
    with ThreadPoolExecutor(max_workers=4) as pool:
        results = list(pool.map(lambda item: review_evidence(item, SUPPORT, VERSION), requests))
    for request, result in zip(requests, results, strict=True):
        assert result.request_id == request.request_id
        assert result.assessment_id == request.assessment_id
        assert result.missing_fields == (["fico_range_low"] if request.application.fico_range_low is None
                                         else ["loan_amnt"])
    results[0].requirements.append("Synthetic response-only edit.")
    assert "Synthetic response-only edit." not in reviewed().requirements


def test_maximal_draft_is_bounded_and_ranks_are_unique():
    result = review_evidence(EvidenceReviewRequest(**payload({field: None for field in CASE
                                                            if field != "term_months"})), SUPPORT, VERSION)
    assert len(result.items) <= 24
    assert len(result.items) == len({(item.field, item.issue_code) for item in result.items})


def test_route_echoes_bound_context_without_running_prediction(client, bundle):
    assert bundle.calls == 1  # Existing readiness fixture only.
    response = client.post(ROUTE, json=payload())
    assert response.status_code == 200
    result = response.json()
    assert bundle.calls == 1
    assert result["request_id"] == "synthetic-request"
    assert result["assessment_id"] == "synthetic-assessment"
    assert result["assessment_policy_version"] == POLICY_VERSION
    assert result["prediction_not_run"] is True
    assert client.post(ROUTE, json=payload(assessment_id=None)).status_code == 200


@pytest.mark.parametrize("updates", [
    {"annual_inc": -1}, {"annual_inc": "private-input"}, {"dti": 21},
    {"term_months": 60}, {"fico_range_low": 299}, {"annual_inc": True},
    {"purpose": " "}, {"loan_amnt": 0}, {"open_acc": 1.5},
])
def test_invalid_inputs_remain_sanitized_validation_errors(client, updates):
    response = client.post(ROUTE, json=payload(updates))
    assert response.status_code == 422
    assert "private-input" not in response.text
    assert "items" not in response.json()


@pytest.mark.parametrize("value", ["NaN", "Infinity", "-Infinity", "1e999"])
def test_invalid_json_numbers_never_become_an_evidence_success(client, value):
    body = json.dumps(payload()).replace('"annual_inc": 60000', f'"annual_inc": {value}')
    assert client.post(ROUTE, content=body, headers={"Content-Type": "application/json"}).status_code == 422


def test_finance_overflow_remains_422(client):
    response = client.post(ROUTE, json=payload({"annual_inc": 1e-300, "dti": None,
                                              "existing_monthly_debt_usd": 1e308}))
    assert response.status_code == 422
    assert response.json()["detail"][0]["type"] == "finance_range"


@pytest.mark.parametrize("context", [
    {"expected_model_version": "stale-model"},
    {"expected_policy_version": "stale-policy"},
])
def test_stale_model_or_policy_is_explicit_conflict(client, context):
    response = client.post(ROUTE, json=payload(**context))
    assert response.status_code == 409
    assert response.json()["error"]["code"] == "EVIDENCE_CONTEXT_CHANGED"


def test_unavailable_bundle_never_claims_support_or_risk_ready():
    with TestClient(create_app(lambda: None)) as client:
        response = client.post(ROUTE, json=payload({"fico_range_low": None}))
        assert response.status_code == 503
        assert response.json()["error"]["code"] == "MODEL_UNAVAILABLE"


def test_size_media_json_shape_and_extra_fields_are_bounded(client):
    assert client.post(ROUTE, content="{}").status_code == 415
    headers = {"Content-Type": "application/json"}
    assert client.post(ROUTE, content="{", headers=headers).status_code == 422
    assert client.post(ROUTE, json=payload(extra="not allowed")).status_code == 422
    body = json.dumps(payload()).encode().ljust(65536)
    assert client.post(ROUTE, content=body, headers=headers).status_code == 200
    assert client.post(ROUTE, content=body + b" ", headers=headers).status_code == 413


@pytest.mark.parametrize("context", [
    {"request_id": "bad"}, {"request_id": "x" * 129},
    {"request_id": "unsafe query?"}, {"assessment_id": "bad"},
])
def test_reference_constraints_prevent_unbounded_or_unsafe_binding(client, context):
    assert client.post(ROUTE, json=payload(**context)).status_code == 422


def test_evidence_disconnect_is_explicit_400():
    async def request():
        messages = iter([{"type": "http.request", "body": b"{", "more_body": True},
                         {"type": "http.disconnect"}])
        sent = []

        async def receive():
            return next(messages)

        async def send(message):
            sent.append(message)

        await create_app(FictionalBundle)(
            {"type": "http", "method": "POST", "path": ROUTE, "root_path": "",
             "scheme": "http", "query_string": b"", "headers": [(b"content-type", b"application/json")]},
            receive, send,
        )
        assert sent[0]["status"] == 400

    asyncio.run(request())


def test_new_response_contract_rejects_duplicate_rank_and_false_completeness():
    result = reviewed({"fico_range_low": None}).model_dump()
    with pytest.raises(ValidationError):
        EvidenceReviewResponse.model_validate(result | {"required_evidence_present": 9})
    with pytest.raises(ValidationError):
        EvidenceReviewResponse.model_validate(result | {"evidence_status": "SUFFICIENT"})
    with pytest.raises(ValidationError):
        EvidenceReviewResponse.model_validate(result | {"items": [result["items"][0], result["items"][0]]})


def test_existing_assess_and_stability_contracts_are_unchanged(client):
    assessment = client.post("/api/v1/assess", json=CASE)
    assert assessment.status_code == 200
    assert assessment.json()["risk"]["predicted_chargeoff_probability"] == 0.125
    assert client.post("/api/v1/stability", json={}).status_code == 404
