"""Synthetic S7 financial comparisons; no fitted alternative model predictions."""

import asyncio
import json
from concurrent.futures import ThreadPoolExecutor
from copy import deepcopy
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from pydantic import ValidationError

from backend.app import loan_alternatives
from backend.app.eligibility_policy import POLICY_VERSION
from backend.app.loan_affordability import (
    combined_burden_pct,
    monthly_emi,
    total_interest,
    total_repaid,
)
from backend.app.loan_alternatives import compare_amounts
from backend.app.main import create_app
from backend.app.schemas import AmountComparisonRequest, AmountComparisonResponse

CASE = json.loads(Path("data/samples/applicant_a.json").read_text())
ROUTE = "/api/v1/alternatives"
VERSION = "synthetic-alternatives-v1"
SUPPORT = {
    "categories": {"emp_length": {"5 years": 1, "Unknown": 1},
                   "home_ownership": {"RENT": 1}, "purpose": {"debt_consolidation": 1}},
    "numeric": {"loan_amnt": {"min": 500, "max": 35000},
                "fico_range_low": {"min": 660, "max": 845}},
}


def payload(updates=None, **context):
    return {
        "application": CASE | (updates or {}), "minimum_financing_need_usd": 9000,
        "assessment_id": "synthetic-assessment", "expected_model_version": VERSION,
        "expected_policy_version": POLICY_VERSION, "request_id": "synthetic-alternative-request",
    } | context


def compared(updates=None, **context):
    return compare_amounts(AmountComparisonRequest(**payload(updates, **context)), SUPPORT, VERSION)


class FictionalBundle:
    version = VERSION
    support = SUPPORT

    def __init__(self):
        self.calls = 0

    def predict(self, _features):
        self.calls += 1
        return 0.125  # Explicit synthetic readiness/S3 fixture only.


@pytest.fixture
def bundle():
    return FictionalBundle()


@pytest.fixture
def client(bundle):
    with TestClient(create_app(lambda: bundle)) as test_client:
        yield test_client


def test_complete_case_has_three_supported_smaller_finance_only_rows():
    result = compared()
    assert result.comparison_status == "AVAILABLE"
    assert [item.loan_amnt for item in result.alternatives] == [13500, 12000, 9000]
    assert result.baseline.loan_amnt == 15000
    assert result.prediction_not_run and result.risk_comparison_status == "NOT_COMPUTED"
    assert not result.no_valid_alternatives
    assert result.reasons == []
    assert "probability" not in result.model_dump_json()
    assert all(item.loan_amount_supported for item in [result.baseline, *result.alternatives])


def test_all_money_burden_cost_and_deltas_match_existing_helpers_before_rounding():
    result = compared()
    for row in [result.baseline, *result.alternatives]:
        emi = monthly_emi(row.loan_amnt, 0.12, 36)
        burden = combined_burden_pct(60000, 1000, emi)
        assert row.emi_usd == emi
        assert row.combined_burden_pct == burden
        assert row.total_interest_usd == total_interest(row.loan_amnt, 0.12, 36)
        assert row.total_repaid_usd == total_repaid(row.loan_amnt, 0.12, 36)
        assert row.term_months == 36 and row.illustrative_apr == 0.12
        assert row.existing_monthly_debt_usd == 1000
        assert row.eligibility.status == "PASS"
        assert row.delta.loan_amnt_usd == row.loan_amnt - result.baseline.loan_amnt
        assert row.delta.emi_usd == row.emi_usd - result.baseline.emi_usd
        assert row.delta.combined_burden_pp == row.combined_burden_pct - result.baseline.combined_burden_pct
        assert row.delta.total_interest_usd == row.total_interest_usd - result.baseline.total_interest_usd
        assert row.delta.total_repaid_usd == row.total_repaid_usd - result.baseline.total_repaid_usd
    assert result.baseline.emi_usd == pytest.approx(498.214647192768)
    assert result.alternatives[-1].emi_usd == pytest.approx(298.9287883156608)


def test_only_amount_changes_and_original_financial_evidence_is_preserved(monkeypatch):
    seen = []
    original_helper = loan_alternatives.assess_affordability

    def record(application, debt, notes, missing):
        seen.append(application.model_dump())
        return original_helper(application, debt, notes, missing)

    monkeypatch.setattr(loan_alternatives, "assess_affordability", record)
    request = AmountComparisonRequest(**payload({"dti": 20.5, "emp_length": None,
                                                "revol_util": None, "fico_range_low": None}))
    before = request.model_dump()
    compared_request = compare_amounts(request, SUPPORT, VERSION)
    assert request.model_dump() == before
    assert len(seen) == 4
    for row in seen:
        assert {key: value for key, value in row.items() if key != "loan_amnt"} == {
            key: value for key, value in before["application"].items() if key != "loan_amnt"
        }
    assert all(item.existing_monthly_debt_usd == 1000 for item in compared_request.alternatives)


@pytest.mark.parametrize("updates", [
    {"dti": None}, {"existing_monthly_debt_usd": None},
    {"dti": 0, "existing_monthly_debt_usd": 0},
    {"dti": None, "existing_monthly_debt_usd": 0},
])
def test_derivable_sources_and_known_zero_debt_are_not_invented(updates):
    result = compared(updates)
    expected_debt = 0 if updates.get("existing_monthly_debt_usd", 1000) == 0 else 1000
    assert result.comparison_status == "AVAILABLE"
    assert all(item.existing_monthly_debt_usd == expected_debt
               for item in [result.baseline, *result.alternatives])


@pytest.mark.parametrize("updates", [
    {"annual_inc": None}, {"dti": None, "existing_monthly_debt_usd": None},
])
def test_missing_finance_is_partial_with_null_burden_and_review(updates):
    result = compared(updates)
    assert result.comparison_status == "INCOMPLETE" and result.alternatives
    for row in [result.baseline, *result.alternatives]:
        assert row.emi_usd is not None and row.total_interest_usd is not None
        assert row.combined_burden_pct is None and row.delta.combined_burden_pp is None
        assert row.eligibility.status == "REVIEW"
    assert "partial illustrations" in " ".join(result.reasons)


def test_missing_original_amount_never_generates_a_guessed_loan():
    result = compared({"loan_amnt": None})
    assert result.comparison_status == "INCOMPLETE"
    assert result.alternatives == [] and result.no_valid_alternatives
    assert result.baseline.loan_amnt is result.baseline.emi_usd is None
    assert result.baseline.total_interest_usd is result.baseline.total_repaid_usd is None
    assert all(value is None for value in result.baseline.delta.model_dump().values())


def test_missing_fico_preserves_real_withheld_original_but_comparisons_are_not_scored(client, bundle):
    original = client.post("/api/v1/assess", json=CASE | {"fico_range_low": None}).json()
    assert original["risk"]["status"] == "WITHHELD"
    assert original["risk"]["predicted_chargeoff_probability"] is None
    before = bundle.calls
    result = client.post(ROUTE, json=payload({"fico_range_low": None})).json()
    assert bundle.calls == before
    assert result["risk_comparison_status"] == "NOT_COMPUTED"
    assert all(row["eligibility"]["status"] == "REVIEW"
               for row in [result["baseline"], *result["alternatives"]])
    assert result["baseline"]["emi_usd"] == original["affordability"]["emi_usd"]


def test_actual_policy_transition_uses_same_burden_and_is_not_an_approval():
    result = compared({"annual_inc": 42000, "dti": None})
    assert result.baseline.eligibility.status == "REVIEW"
    assert result.alternatives[-1].eligibility.status == "PASS"
    assert result.alternatives[-1].policy_changed
    assert "not actual lending decisions" in " ".join(result.limitations)
    assert "not a lender quotation" in " ".join(result.assumptions)


@pytest.mark.parametrize(("amount", "need", "expected"), [
    (15000, 12000, [13500, 12000]),
    (15000, 14000, [14000]),
    (15000, 15000, []),
    (500, 100, []),
    (501, 500, [500]),
    (600, 100, [540, 500]),
    (1000.019, 500.001, [900.01, 800.01, 500.01]),
    (40000, 9000, [32000, 9000]),
    (40000, 36000, []),
])
def test_boundary_rounding_need_support_and_duplicate_rules(amount, need, expected):
    result = compared({"loan_amnt": amount}, minimum_financing_need_usd=need)
    assert [row.loan_amnt for row in result.alternatives] == expected
    assert result.minimum_financing_need_usd == need
    assert all(row.loan_amnt >= need and row.loan_amnt < amount for row in result.alternatives)
    assert result.no_valid_alternatives == (not expected)
    if not expected:
        assert result.comparison_status == "NO_VALID_ALTERNATIVES" and result.reasons


def test_supported_floor_is_honestly_labelled_and_does_not_change_declared_need():
    result = compared({"loan_amnt": 600}, minimum_financing_need_usd=100)
    row = result.alternatives[-1]
    assert row.loan_amnt == 500 and result.minimum_financing_need_usd == 100
    assert row.label == "Smallest observed-support comparison meeting stated need"


@pytest.mark.parametrize("bound", [1, 2, 3])
def test_caller_bound_and_deterministic_descending_generation(bound):
    request = AmountComparisonRequest(**payload(max_candidates=bound))
    first = compare_amounts(request, SUPPORT, VERSION)
    for _ in range(3):
        assert compare_amounts(request, deepcopy(SUPPORT), VERSION) == first
    assert len(first.alternatives) == bound
    assert [row.loan_amnt for row in first.alternatives] == [13500, 12000, 9000][:bound]


def test_unsupported_original_and_other_features_keep_support_cautions():
    result = compared({"loan_amnt": 40000, "purpose": "unsupported fictional purpose"})
    assert result.baseline.loan_amount_supported is False
    assert result.baseline.eligibility.status == "REVIEW"
    assert result.reasons
    assert all(row.loan_amount_supported for row in result.alternatives)
    assert all(row.eligibility.status == "REVIEW" for row in result.alternatives)
    assert all("purpose: unfamiliar development category." in row.support_warnings
               for row in result.alternatives)


def test_concurrent_calls_cannot_mix_context_or_change_other_inputs():
    requests = [AmountComparisonRequest(**payload(
        {"fico_range_low": None} if index % 2 else {},
        request_id=f"synthetic-request-{index}", minimum_financing_need_usd=9000 + index,
    )) for index in range(12)]
    with ThreadPoolExecutor(max_workers=4) as executor:
        results = list(executor.map(lambda request: compare_amounts(request, SUPPORT, VERSION), requests))
    for request, result in zip(requests, results, strict=True):
        assert result.request_id == request.request_id
        assert result.minimum_financing_need_usd == request.minimum_financing_need_usd
        assert result.alternatives[-1].loan_amnt >= request.minimum_financing_need_usd
        assert result.baseline.missing_fields == (["fico_range_low"] if request.application.fico_range_low is None else [])


def test_route_has_no_new_inference_and_baseline_finance_matches_assess(client, bundle):
    baseline = client.post("/api/v1/assess", json=CASE).json()
    calls = bundle.calls
    response = client.post(ROUTE, json=payload())
    assert response.status_code == 200 and bundle.calls == calls
    value = response.json()
    assert value["baseline"]["emi_usd"] == baseline["affordability"]["emi_usd"]
    assert value["baseline"]["combined_burden_pct"] == baseline["affordability"]["combined_burden_pct"]
    assert value["baseline"]["eligibility"] == baseline["eligibility"]
    assert value["request_id"] == payload()["request_id"]
    assert value["assessment_id"] == payload()["assessment_id"]


@pytest.mark.parametrize("updates", [
    {"annual_inc": -1}, {"dti": 21}, {"loan_amnt": 0}, {"term_months": 60},
    {"annual_inc": "private-invalid-input"}, {"open_acc": 1.5},
])
def test_invalid_original_inputs_remain_sanitized_422(client, updates):
    response = client.post(ROUTE, json=payload(updates))
    assert response.status_code == 422 and "private-invalid-input" not in response.text


@pytest.mark.parametrize("context", [
    {"minimum_financing_need_usd": 0}, {"minimum_financing_need_usd": -1},
    {"minimum_financing_need_usd": 15000.01}, {"minimum_financing_need_usd": True},
    {"minimum_financing_need_usd": "9000"}, {"max_candidates": 0},
    {"max_candidates": 4}, {"max_candidates": True}, {"request_id": "bad"},
    {"unknown": "not allowed"},
])
def test_invalid_need_limits_context_and_extra_fields_are_rejected(client, context):
    assert client.post(ROUTE, json=payload(**context)).status_code == 422


@pytest.mark.parametrize("value", ["NaN", "Infinity", "-Infinity", "1e999"])
def test_nonfinite_need_is_not_silently_rounded_or_clipped(client, value):
    body = json.dumps(payload()).replace('"minimum_financing_need_usd": 9000',
                                         f'"minimum_financing_need_usd": {value}')
    assert client.post(ROUTE, content=body, headers={"Content-Type": "application/json"}).status_code == 422


def test_financial_overflow_is_validation_error(client):
    value = payload({"annual_inc": 1e-300, "dti": None, "existing_monthly_debt_usd": 1e308})
    assert client.post(ROUTE, json=value).status_code == 422


@pytest.mark.parametrize("context", [
    {"expected_model_version": "stale-model"}, {"expected_policy_version": "stale-policy"},
])
def test_changed_model_or_policy_context_conflicts(client, context):
    response = client.post(ROUTE, json=payload(**context))
    assert response.status_code == 409
    assert response.json()["error"]["code"] == "ALTERNATIVES_CONTEXT_CHANGED"


def test_missing_model_or_amount_support_is_unavailable():
    with TestClient(create_app(lambda: None)) as client:
        assert client.post(ROUTE, json=payload()).status_code == 503
    incomplete_support = FictionalBundle()
    incomplete_support.support = deepcopy(SUPPORT)
    del incomplete_support.support["numeric"]["loan_amnt"]
    with TestClient(create_app(lambda: incomplete_support)) as client:
        assert client.post(ROUTE, json=payload()).status_code == 503


def test_media_payload_and_json_limits(client):
    assert client.post(ROUTE, content="{}").status_code == 415
    headers = {"Content-Type": "application/json"}
    assert client.post(ROUTE, content="{", headers=headers).status_code == 422
    body = json.dumps(payload()).encode().ljust(65536)
    assert client.post(ROUTE, content=body, headers=headers).status_code == 200
    assert client.post(ROUTE, content=body + b" ", headers=headers).status_code == 413


def test_request_disconnect_is_400():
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


def test_response_rejects_false_empty_flag_duplicates_and_impossible_amounts():
    value = compared().model_dump()
    with pytest.raises(ValidationError):
        AmountComparisonResponse.model_validate(value | {"no_valid_alternatives": True})
    with pytest.raises(ValidationError):
        AmountComparisonResponse.model_validate(value | {"alternatives": [value["alternatives"][0]] * 2})
    bad = deepcopy(value)
    bad["alternatives"][0]["loan_amnt"] = value["baseline"]["loan_amnt"]
    with pytest.raises(ValidationError):
        AmountComparisonResponse.model_validate(bad)


def test_s6_endpoint_and_old_schema_placeholders_still_function(client):
    review = payload()
    del review["minimum_financing_need_usd"]
    response = client.post("/api/v1/evidence/priority", json=review)
    assert response.status_code == 200
    assert response.json()["method"] == "decision-impact-policy-v1"
