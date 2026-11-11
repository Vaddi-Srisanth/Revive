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
