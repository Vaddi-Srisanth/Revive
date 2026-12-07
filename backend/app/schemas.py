"""Typed API inputs and outputs. Unknown evidence stays null; numeric zero remains valid."""

# HUMAN READING MAP
# START HERE for exact API field names, units and allowed values.
# AssessmentRequest validates incoming evidence; AssessmentResponse keeps risk, finance, policy and evidence separate.
# Some types preserve earlier specifications; a type existing here does not mean a corresponding route is registered.
# Strict types, forbidden extra fields and null semantics are part of the existing public contract.

from fractions import Fraction
from typing import Annotated, Literal, Self

from pydantic import AfterValidator, BaseModel, ConfigDict, Field, model_validator

MODEL_FEATURES = (
    "loan_amnt", "annual_inc", "dti", "emp_length", "home_ownership", "purpose",
    "fico_range_low", "delinq_2yrs", "revol_util", "inq_last_6mths", "open_acc",
)

DTI_TOLERANCE_PP = Fraction(1, 2)
EligibilityStatus = Literal["PASS", "REVIEW", "FAIL"]
RiskStatus = Literal["AVAILABLE", "WITHHELD"]
NextAction = Literal["CONTINUE_REVIEW", "REQUEST_EVIDENCE", "REASSESS_TERMS", "REFER_HUMAN"]


def _nonblank(value: str) -> str:
    if not value.strip():
        raise ValueError("must contain non-whitespace characters")
    return value


Text = Annotated[str, AfterValidator(_nonblank)]
PositiveNumber = Annotated[float, Field(gt=0)]
NonnegativeNumber = Annotated[float, Field(ge=0)]
Count = Annotated[int, Field(ge=0)]
Fico = Annotated[int, Field(ge=300, le=850)]
Probability = Annotated[float, Field(ge=0, le=1)]
Term36 = Annotated[int, Field(ge=36, le=36)]


class Contract(BaseModel):
    model_config = ConfigDict(strict=True, extra="forbid", allow_inf_nan=False)


class VersionedResponse(Contract):
    schema_version: Literal["1.0.0"] = "1.0.0"


# All request money is USD, income is USD/year, and DTI is percentage points (20 means 20%).
class AssessmentRequest(Contract):
    term_months: Term36
    loan_amnt: PositiveNumber | None = None
    annual_inc: PositiveNumber | None = None
    dti: NonnegativeNumber | None = None
    emp_length: Text | None = None
    home_ownership: Text | None = None
    purpose: Text | None = None
    fico_range_low: Fico | None = None
    delinq_2yrs: Count | None = None
    revol_util: NonnegativeNumber | None = None
    inq_last_6mths: Count | None = None
    open_acc: Count | None = None
    existing_monthly_debt_usd: NonnegativeNumber | None = None
    request_id: Text | None = None

    @model_validator(mode="after")
    def check_debt_consistency(self) -> Self:
        if (
            self.annual_inc is not None
            and self.existing_monthly_debt_usd is not None
            and self.dti is not None
        ):
            # Compare the validated numbers' decimal forms without rounding the ratio.
            annual_income = Fraction(str(self.annual_inc))
            monthly_debt = Fraction(str(self.existing_monthly_debt_usd))
            implied_dti = monthly_debt * 1200 / annual_income
            if abs(Fraction(str(self.dti)) - implied_dti) > DTI_TOLERANCE_PP:
                raise ValueError("dti and existing_monthly_debt_usd differ by more than 0.5 pp")
        return self


class StabilityScenario(Contract):
    scenario_id: Text
    income_shock_pct: Annotated[float, Field(ge=-40, le=40)] | None = None
    loan_amnt: PositiveNumber | None = None


class StabilityRequest(Contract):
    baseline: AssessmentRequest
    scenarios: Annotated[list[StabilityScenario], Field(max_length=12)]

    @model_validator(mode="after")
    def check_unique_scenarios(self) -> Self:
        if len({item.scenario_id for item in self.scenarios}) != len(self.scenarios):
            raise ValueError("scenario identifiers must be unique")
        return self


class EvidencePriorityRequest(Contract):
    application: AssessmentRequest
    max_fields: Annotated[int, Field(ge=1, le=5)] = 3


class AlternativesRequest(Contract):
    application: AssessmentRequest
    minimum_financing_need_usd: PositiveNumber
    max_candidates: Annotated[int, Field(ge=1, le=8)]

    @model_validator(mode="after")
    def check_minimum_need(self) -> Self:
        amount = self.application.loan_amnt
        if amount is not None and self.minimum_financing_need_usd > amount:
            raise ValueError("minimum financing need must not exceed the requested amount")
        return self


class PolicyCheck(Contract):
    code: Text
    result: Literal["PASS", "REVIEW", "FAIL", "SKIPPED"]
    explanation: Text


class Eligibility(Contract):
    status: EligibilityStatus
    policy_version: Text
    checks: list[PolicyCheck]


# AVAILABLE requires an actual probability; WITHHELD requires null, never a fallback zero.
class Risk(Contract):
    status: RiskStatus
    predicted_chargeoff_probability: Probability | None
    risk_band: Text | None
    target_definition: Text
    model_version: Text | None
    reason_codes: list[Text]

    @model_validator(mode="after")
    def check_probability_status(self) -> Self:
        if (self.status == "AVAILABLE") != (self.predicted_chargeoff_probability is not None):
            raise ValueError("probability must be present exactly when risk is AVAILABLE")
        if self.status == "AVAILABLE" and self.model_version is None:
            raise ValueError("AVAILABLE risk requires a model_version")
        return self


class Affordability(Contract):
    illustrative_apr: NonnegativeNumber
    term_months: Term36
    emi_usd: PositiveNumber | None
    existing_monthly_debt_usd: NonnegativeNumber | None
    combined_burden_pct: NonnegativeNumber | None
    assumptions: list[Text]


class EvidenceSummary(Contract):
    missing_fields: list[Text]
    warnings: list[Text]


class Support(Contract):
    in_distribution: bool | None
    warnings: list[Text]


class AssessmentResponse(VersionedResponse):
    assessment_id: Text
    eligibility: Eligibility
    risk: Risk
    affordability: Affordability
    evidence: EvidenceSummary
    next_action: NextAction
    support: Support
    limitations: list[Text]


class StabilityResult(Contract):
    scenario_id: Text
    effective_inputs: AssessmentRequest
    assessment: AssessmentResponse
    delta_pp: Annotated[float, Field(ge=-100, le=100)] | None
    policy_flip: bool | None
    warnings: list[Text]


class StabilityResponse(VersionedResponse):
    baseline: AssessmentResponse
    results: list[StabilityResult]
    assumption_notes: list[Text]


class RankedField(Contract):
    field: Text
    priority_rank: Annotated[int, Field(ge=1, le=5)]
    rationale: Text
    sensitivity_metric: float | None
    caveats: list[Text]


class EvidencePriorityResponse(VersionedResponse):
    method: Literal["sensitivity-ranked-v1", "required-field-order"] | None
    evidence_status: Literal["NEEDS_EVIDENCE", "SUFFICIENT", "UNAVAILABLE"]
    ranked_fields: list[RankedField]
    missing_fields: list[Text]
    requirements: list[Text]

    @model_validator(mode="after")
    def check_ranked_fields(self) -> Self:
        ranked = {item.field for item in self.ranked_fields}
        if len(ranked) != len(self.ranked_fields):
            raise ValueError("ranked evidence fields must be unique")
        if not ranked.issubset(self.missing_fields):
            raise ValueError("ranked evidence fields must be listed in missing_fields")
        return self


class AlternativeOption(Contract):
    loan_amnt: PositiveNumber
    term_months: Term36
    illustrative_apr: NonnegativeNumber
    emi_usd: PositiveNumber
    total_interest_usd: NonnegativeNumber
    total_repaid_usd: PositiveNumber
    combined_burden_pct: NonnegativeNumber | None
    eligibility_status: EligibilityStatus
    model_risk_probability: Probability | None
    risk_status: RiskStatus
    within_model_support: bool | None
    tradeoffs: list[Text]
    warnings: list[Text]

    @model_validator(mode="after")
    def check_probability_status(self) -> Self:
        if (self.risk_status == "AVAILABLE") != (self.model_risk_probability is not None):
            raise ValueError("probability must be present exactly when risk is AVAILABLE")
        return self


class AlternativesResponse(VersionedResponse):
    requested_option: AlternativeOption
    feasible_candidates: list[AlternativeOption]
    no_feasible_option: bool


# S6 is an explicit decision-dependency policy, not the unimplemented S0
# sensitivity/VOI research contract above. Keep those earlier shapes compatible.
EvidenceField = Literal[
    "loan_amnt", "annual_inc", "dti", "emp_length", "home_ownership", "purpose",
    "fico_range_low", "delinq_2yrs", "revol_util", "inq_last_6mths", "open_acc",
]
CorrectionField = Literal[
    "loan_amnt", "annual_inc", "dti", "emp_length", "home_ownership", "purpose",
    "fico_range_low", "delinq_2yrs", "revol_util", "inq_last_6mths", "open_acc",
    "existing_monthly_debt_usd", "debt-mode",
]
OpaqueReference = Annotated[str, Field(min_length=8, max_length=128, pattern=r"^[A-Za-z0-9-]+$")]


class EvidenceReviewRequest(Contract):
    application: AssessmentRequest
    assessment_id: OpaqueReference | None = None
    expected_model_version: Annotated[Text, Field(max_length=128)]
    expected_policy_version: Annotated[Text, Field(max_length=128)]
    request_id: OpaqueReference


class EvidenceOutputEffect(Contract):
    output: Literal["HISTORICAL_RISK", "EMI", "COMBINED_BURDEN", "ILLUSTRATIVE_ELIGIBILITY"]
    effect: Literal["WITHHELD", "UNAVAILABLE", "REVIEW", "CAVEAT"]


class EvidenceIssue(Contract):
    field: EvidenceField
    evidence_name: Text
    issue_code: Literal[
        "MISSING_FINANCIAL_EVIDENCE", "MISSING_REQUIRED_EVIDENCE", "UNSUPPORTED_CATEGORY",
        "OUTSIDE_OBSERVED_RANGE", "AFFORDABILITY_REVIEW", "EMPLOYMENT_UNKNOWN",
        "UTILISATION_IMPUTED",
    ]
    issue: Text
    priority: Literal["BLOCKING", "REVIEW", "INFORMATIONAL"]
    priority_rank: Annotated[int, Field(ge=1, le=24)]
    reason: Text
    affected_outputs: Annotated[list[EvidenceOutputEffect], Field(min_length=1, max_length=4)]
    next_action: Text
    source: Literal["evidence-completeness", "model-support", "affordability-policy"]
    correction_field: CorrectionField


class EvidenceReviewResponse(VersionedResponse):
    method: Literal["decision-impact-policy-v1"] = "decision-impact-policy-v1"
    evidence_policy_version: Literal["evidence-impact-v1"] = "evidence-impact-v1"
    model_version: Annotated[Text, Field(max_length=128)]
    assessment_policy_version: Annotated[Text, Field(max_length=128)]
    assessment_id: OpaqueReference | None
    request_id: OpaqueReference
    prediction_not_run: Literal[True] = True
    evidence_status: Literal["SUFFICIENT", "NEEDS_EVIDENCE", "NEEDS_REVIEW", "INFORMATIONAL"]
    risk_evidence_status: Literal["READY", "WITHHELD"]
    affordability_status: Literal["COMPLETE", "INCOMPLETE"]
    eligibility_status: EligibilityStatus
    emi_available: bool
    combined_burden_available: bool
    required_evidence_total: Literal[9] = 9
    required_evidence_present: Annotated[int, Field(ge=0, le=9)]
    missing_fields: Annotated[list[EvidenceField], Field(max_length=9)]
    items: Annotated[list[EvidenceIssue], Field(max_length=24)]
    requirements: Annotated[list[Text], Field(max_length=8)]
    limitations: Annotated[list[Text], Field(max_length=8)]

    @model_validator(mode="after")
    def check_evidence_consistency(self) -> Self:
        if self.required_evidence_present != 9 - len(self.missing_fields):
            raise ValueError("required-evidence counts must match missing fields")
        if len(set(self.missing_fields)) != len(self.missing_fields):
            raise ValueError("missing evidence fields must be unique")
        if [item.priority_rank for item in self.items] != list(range(1, len(self.items) + 1)):
            raise ValueError("evidence ranks must be contiguous and in order")
        if len({(item.field, item.issue_code) for item in self.items}) != len(self.items):
            raise ValueError("evidence issues must be unique")
        if self.evidence_status == "SUFFICIENT" and (self.items or self.missing_fields):
            raise ValueError("sufficient evidence cannot have unresolved issues")
        return self


# S7 finance-only amount comparisons are distinct from the unrouted S0
# model-scored alternative proposal. All prior request/response shapes remain.
AmountOptionId = Literal["original", "amount_90pct", "amount_80pct", "minimum_need"]


class AmountComparisonRequest(Contract):
    application: AssessmentRequest
    minimum_financing_need_usd: PositiveNumber
    max_candidates: Annotated[int, Field(ge=1, le=3)] = 3
    assessment_id: OpaqueReference | None = None
    expected_model_version: Annotated[Text, Field(max_length=128)]
    expected_policy_version: Annotated[Text, Field(max_length=128)]
    request_id: OpaqueReference

    @model_validator(mode="after")
    def check_minimum_need(self) -> Self:
        amount = self.application.loan_amnt
        if amount is not None and self.minimum_financing_need_usd > amount:
            raise ValueError("minimum financing need must not exceed the original requested amount")
        return self


class AmountComparisonDelta(Contract):
    loan_amnt_usd: float | None
    emi_usd: float | None
    combined_burden_pp: float | None
    total_interest_usd: float | None
    total_repaid_usd: float | None


class AmountComparisonOption(Contract):
    option_id: AmountOptionId
    label: Text
    loan_amnt: PositiveNumber | None
    term_months: Term36 = 36
    illustrative_apr: Literal[0.12] = 0.12
    emi_usd: PositiveNumber | None
    existing_monthly_debt_usd: NonnegativeNumber | None
    combined_burden_pct: NonnegativeNumber | None
    total_interest_usd: NonnegativeNumber | None
    total_repaid_usd: PositiveNumber | None
    eligibility: Eligibility
    loan_amount_supported: bool | None
    missing_fields: Annotated[list[EvidenceField], Field(max_length=9)]
    support_warnings: Annotated[list[Text], Field(max_length=24)]
    assumptions: Annotated[list[Text], Field(max_length=8)]
    tradeoffs: Annotated[list[Text], Field(max_length=8)]
    delta: AmountComparisonDelta
    policy_changed: bool

    @model_validator(mode="after")
    def check_financial_availability(self) -> Self:
        present = self.loan_amnt is not None
        if any((value is not None) != present
               for value in (self.emi_usd, self.total_interest_usd, self.total_repaid_usd)):
            raise ValueError("payment and cost availability must match the known loan amount")
        if not present and self.combined_burden_pct is not None:
            raise ValueError("combined burden requires a known loan amount")
        if self.option_id != "original" and (not present or self.loan_amount_supported is not True):
            raise ValueError("a generated amount must be positive and inside observed loan support")
        return self


class AmountComparisonResponse(VersionedResponse):
    method: Literal["bounded-smaller-amounts-v1"] = "bounded-smaller-amounts-v1"
    alternatives_policy_version: Literal["amount-comparison-v1"] = "amount-comparison-v1"
    model_version: Annotated[Text, Field(max_length=128)]
    assessment_policy_version: Annotated[Text, Field(max_length=128)]
    assessment_id: OpaqueReference | None
    request_id: OpaqueReference
    prediction_not_run: Literal[True] = True
    risk_comparison_status: Literal["NOT_COMPUTED"] = "NOT_COMPUTED"
    minimum_financing_need_usd: PositiveNumber
    max_candidates: Annotated[int, Field(ge=1, le=3)]
    comparison_status: Literal["AVAILABLE", "INCOMPLETE", "NO_VALID_ALTERNATIVES"]
    baseline: AmountComparisonOption
    alternatives: Annotated[list[AmountComparisonOption], Field(max_length=3)]
    no_valid_alternatives: bool
    reasons: Annotated[list[Text], Field(max_length=8)]
    assumptions: Annotated[list[Text], Field(max_length=8)]
    limitations: Annotated[list[Text], Field(max_length=8)]

    @model_validator(mode="after")
    def check_comparison_consistency(self) -> Self:
        if self.baseline.option_id != "original" or self.baseline.policy_changed:
            raise ValueError("the baseline must be the unchanged original option")
        if len(self.alternatives) > self.max_candidates:
            raise ValueError("generated alternatives exceed the requested bound")
        if self.no_valid_alternatives != (not self.alternatives):
            raise ValueError("the no-alternative flag must match the actual options")
        amounts = [item.loan_amnt for item in self.alternatives]
        if amounts != sorted(set(amounts), reverse=True):
            raise ValueError("alternative amounts must be unique and ordered largest first")
        if len({item.option_id for item in self.alternatives}) != len(self.alternatives):
            raise ValueError("alternative option identifiers must be unique")
        original = self.baseline.loan_amnt
        for item in self.alternatives:
            if original is None or not self.minimum_financing_need_usd <= item.loan_amnt < original:
                raise ValueError("alternatives must be smaller and meet the stated minimum need")
            if item.option_id == "original":
                raise ValueError("the original cannot also be a generated alternative")
            if item.policy_changed != (item.eligibility.status != self.baseline.eligibility.status):
                raise ValueError("policy-change flags must reflect the returned statuses")
        incomplete = self.baseline.combined_burden_pct is None
        if self.comparison_status == "AVAILABLE" and (incomplete or not self.alternatives):
            raise ValueError("available comparisons require alternatives and complete finance")
        if self.comparison_status == "INCOMPLETE" and not incomplete:
            raise ValueError("incomplete comparisons must have unavailable combined burden")
        if self.comparison_status == "NO_VALID_ALTERNATIVES" and self.alternatives:
            raise ValueError("the empty state cannot contain generated alternatives")
        return self
