"""Contract tests for typed requests, missing evidence and internally consistent responses."""

import json
from pathlib import Path

import pytest
from pydantic import ValidationError

from backend.app.schemas import (
    MODEL_FEATURES,
    AlternativesRequest,
    AlternativesResponse,
    AssessmentRequest,
    AssessmentResponse,
    EvidencePriorityRequest,
    EvidencePriorityResponse,
    Risk,
    StabilityRequest,
    StabilityResponse,
)

SAMPLES = Path(__file__).resolve().parents[2] / "data/samples"


def test_fictional_samples():
    complete = AssessmentRequest.model_validate_json((SAMPLES / "applicant_a.json").read_text())
    draft = AssessmentRequest.model_validate_json(
        (SAMPLES / "applicant_missing_fico.json").read_text()
    )
    assert complete.fico_range_low == 680
    assert draft.fico_range_low is None
    assert complete.delinq_2yrs == 0
    assert complete.dti == 20
    assert tuple(key for key in complete.model_dump() if key in MODEL_FEATURES) == MODEL_FEATURES
    assert MODEL_FEATURES == (
        "loan_amnt", "annual_inc", "dti", "emp_length", "home_ownership", "purpose",
        "fico_range_low", "delinq_2yrs", "revol_util", "inq_last_6mths", "open_acc",
    )
    assert json.loads((SAMPLES / "applicant_a.json").read_text()) | {
        "fico_range_low": None
    } == json.loads((SAMPLES / "applicant_missing_fico.json").read_text())


def test_dti_tolerance_and_input_preservation():
    application = AssessmentRequest(
        term_months=36, annual_inc=60000, dti=20.5, existing_monthly_debt_usd=1000
    )
    assert (application.dti, application.existing_monthly_debt_usd) == (20.5, 1000)
    with pytest.raises(ValidationError):
        AssessmentRequest(
            term_months=36, annual_inc=60000, dti=20.5001, existing_monthly_debt_usd=1000
        )
    assert AssessmentRequest(term_months=36, dti=0).existing_monthly_debt_usd is None
    assert AssessmentRequest(term_months=36, existing_monthly_debt_usd=0).dti is None


def test_nullable_and_structural_categories():
    draft = AssessmentRequest(term_months=36, home_ownership="NOVEL", revol_util=120)
    assert draft.home_ownership == "NOVEL"
    assert draft.emp_length is None
    assert draft.revol_util == 120


@pytest.mark.parametrize(("field", "value"), [
    ("term_months", 60), ("term_months", 36.0), ("annual_inc", True),
    ("annual_inc", "60000"), ("annual_inc", "invalid"), ("annual_inc", -1),
    ("annual_inc", float("nan")), ("loan_amnt", float("inf")), ("loan_amnt", 0),
    ("existing_monthly_debt_usd", -1), ("dti", -1), ("fico_range_low", 299),
    ("fico_range_low", 851), ("delinq_2yrs", -1), ("open_acc", 1.5),
    ("inq_last_6mths", False), ("purpose", " "), ("home_ownership", 1),
])
def test_invalid_fields(field, value):
    with pytest.raises(ValidationError):
        AssessmentRequest.model_validate({"term_months": 36, field: value})


def test_nested_request_constraints():
    application = {"term_months": 36, "loan_amnt": 15000}
    scenario = {"scenario_id": "income_minus_10", "income_shock_pct": -10}
    assert StabilityRequest(baseline=application, scenarios=[scenario]).scenarios
    with pytest.raises(ValidationError):
        StabilityRequest(baseline=application, scenarios=[scenario, scenario])
    with pytest.raises(ValidationError):
        StabilityRequest(
            baseline=application,
            scenarios=[scenario | {"scenario_id": str(i)} for i in range(13)],
        )
    assert EvidencePriorityRequest(application=application).max_fields == 3
    with pytest.raises(ValidationError):
        EvidencePriorityRequest(application=application, max_fields=6)
    with pytest.raises(ValidationError):
        AlternativesRequest(
            application=application, minimum_financing_need_usd=9000, max_candidates=9
        )
    with pytest.raises(ValidationError):
        AlternativesRequest(
            application=application, minimum_financing_need_usd=16000, max_candidates=5
        )


def test_withheld_risk_shape():
    fields = {
        "status": "WITHHELD", "risk_band": None, "target_definition": "historical-chargeoff",
        "model_version": None, "reason_codes": ["REQUIRED_EVIDENCE_MISSING"],
    }
    assert Risk(predicted_chargeoff_probability=None, **fields).predicted_chargeoff_probability is None
    with pytest.raises(ValidationError):
        Risk(predicted_chargeoff_probability=0, **fields)


@pytest.mark.parametrize(("dti", "valid"), [(0.480001, True), (0.48, True), (0.479999, False)])
def test_decimal_dti_boundary(dti, valid):
    fields = dict(term_months=36, annual_inc=60000, dti=dti, existing_monthly_debt_usd=49)
    if valid:
        assert AssessmentRequest(**fields).dti == dti
    else:
        with pytest.raises(ValidationError, match="0.5 pp"):
            AssessmentRequest(**fields)


@pytest.mark.parametrize("version", [None, "", " "])
def test_available_risk_requires_version(version):
    with pytest.raises(ValidationError):
        Risk(
            status="AVAILABLE", predicted_chargeoff_probability=0.2, risk_band=None,
            target_definition="synthetic test", model_version=version, reason_codes=[],
        )


@pytest.mark.parametrize("fields", [["annual_inc"], ["fico_range_low", "fico_range_low"]])
def test_ranked_fields_must_be_unique_and_missing(fields):
    with pytest.raises(ValidationError):
        EvidencePriorityResponse(
            method="sensitivity-ranked-v1", evidence_status="NEEDS_EVIDENCE",
            ranked_fields=[
                dict(field=field, priority_rank=index, rationale="synthetic test",
                     sensitivity_metric=None, caveats=[])
                for index, field in enumerate(fields, start=1)
            ],
            missing_fields=["fico_range_low"], requirements=[],
        )


def test_top_level_response_shapes():
    assessment = dict(
        assessment_id="synthetic-test",
        eligibility=dict(status="REVIEW", policy_version="demo-policy-v1", checks=[]),
        risk=dict(status="WITHHELD", predicted_chargeoff_probability=None, risk_band=None,
                  target_definition="synthetic test", model_version=None, reason_codes=[]),
        affordability=dict(illustrative_apr=0.12, term_months=36, emi_usd=None,
                           existing_monthly_debt_usd=None, combined_burden_pct=None, assumptions=[]),
        evidence=dict(missing_fields=["fico_range_low"], warnings=[]),
        next_action="REQUEST_EVIDENCE", support=dict(in_distribution=None, warnings=[]),
        limitations=[],
    )
    option = dict(
        loan_amnt=15000, term_months=36, illustrative_apr=0.12, emi_usd=498.214647,
        total_interest_usd=2935.7273, total_repaid_usd=17935.7273, combined_burden_pct=None,
        eligibility_status="REVIEW", model_risk_probability=None, risk_status="WITHHELD",
        within_model_support=None, tradeoffs=[], warnings=[],
    )
    stability = dict(
        baseline=assessment,
        results=[dict(scenario_id="test", effective_inputs=AssessmentRequest(term_months=36),
                      assessment=assessment, delta_pp=None, policy_flip=None, warnings=[])],
        assumption_notes=[],
    )
    evidence = dict(method=None, evidence_status="UNAVAILABLE", ranked_fields=[],
                    missing_fields=["fico_range_low"], requirements=[])
    alternatives = dict(requested_option=option, feasible_candidates=[], no_feasible_option=True)
    for contract, payload in (
        (AssessmentResponse, assessment), (StabilityResponse, stability),
        (EvidencePriorityResponse, evidence), (AlternativesResponse, alternatives),
    ):
        serialized = json.loads(contract.model_validate(payload).model_dump_json())
        assert set(serialized) == {*payload, "schema_version"}
        assert serialized["schema_version"] == "1.0.0"
        with pytest.raises(ValidationError):
            contract.model_validate(payload | {"schema_version": "2.0.0"})
    assert AssessmentResponse.model_validate(assessment).risk.model_dump() == assessment["risk"]
    assert AlternativesResponse.model_validate(alternatives).requested_option.model_dump() == option


@pytest.mark.parametrize("value", [None, -0.1, 1.1, float("nan"), float("inf"), True, "0.2"])
def test_available_risk_rejects_invalid_probabilities(value):
    with pytest.raises(ValidationError):
        Risk(
            status="AVAILABLE", predicted_chargeoff_probability=value, risk_band=None,
            target_definition="synthetic test", model_version="synthetic-version", reason_codes=[],
        )
