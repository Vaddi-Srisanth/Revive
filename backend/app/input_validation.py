"""Map assessment evidence to the historical predictor contract."""

# HUMAN READING MAP
# START HERE for existing-debt accounting and missing-input consequences.
# prepare_evidence derives the missing side of consistent debt/DTI where possible and preserves required unknown evidence.
# support_checks flags unfamiliar categories and observed-range warnings without clipping values or claiming validated OOD detection.

from .loan_affordability import existing_monthly_debt_from_dti, model_dti_pct
from .schemas import MODEL_FEATURES, AssessmentRequest


def prepare_evidence(request: AssessmentRequest):
    """Build the eleven model inputs and consistent existing debt; retain missing-field warnings."""
    features = {name: getattr(request, name) for name in MODEL_FEATURES}
    debt = request.existing_monthly_debt_usd
    notes = []
    if request.annual_inc is not None:
        if request.dti is None and debt is not None:
            features["dti"] = model_dti_pct(request.annual_inc, debt)
            notes.append("DTI derived from supplied qualifying debt and income.")
        elif debt is None and request.dti is not None:
            debt = existing_monthly_debt_from_dti(request.annual_inc, request.dti)
            notes.append("Qualifying debt inferred from supplied DTI and income.")
    # These two supported preprocessing exceptions are warnings, not invented bureau facts.
    missing = [
        name for name, value in features.items()
        if value is None and name not in {"emp_length", "revol_util"}
    ]
    warnings = []
    if features["emp_length"] is None:
        features["emp_length"] = "Unknown"
        warnings.append("Missing employment length uses the Unknown category.")
    if features["revol_util"] is None:
        warnings.append("Missing utilisation uses the fitted development imputation.")
    return features, debt, notes, missing, warnings


def support_checks(features: dict, support: dict):
    """Flag unfamiliar categories and observed-range warnings without changing supplied values."""
    unfamiliar = [
        name for name, categories in support["categories"].items()
        if features[name] is not None and features[name] not in categories
    ]
    # Numeric extrapolation is disclosed without silently clipping the applicant's value.
    unusual = [
        name for name, bounds in support["numeric"].items()
        if features[name] is not None and not bounds["min"] <= features[name] <= bounds["max"]
    ]
    warnings = [f"{name}: unfamiliar development category." for name in unfamiliar]
    warnings.extend(f"{name}: outside observed development range." for name in unusual)
    return unfamiliar, warnings
