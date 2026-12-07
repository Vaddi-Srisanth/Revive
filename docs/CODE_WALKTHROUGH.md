# REVIVE code walkthrough

Run `python local_execution/run_app.py`, then open `http://127.0.0.1:8000`. One local
process serves the six HTML pages/seven experiences and FastAPI. This guide maps
the actual implementation, not planned modules or optional cloud infrastructure.

For manual Finder/File Explorer navigation, start with the root
[00_FOLDER_GUIDE.txt](../00_FOLDER_GUIDE.txt), then open the same-named guide in
any source folder. These plain text guides name the immediate files and the main
functions to read when the HOD asks about a feature. No IDE is required.

## Feature map

| Feature | Exact file path | Main function/class | What it does |
|---|---|---|---|
| Frontend startup | [frontend/index.html](../frontend/index.html), [overview.js](../frontend/assets/js/overview.js) | HTML module script and top-level module startup | Opens Overview, initializes navigation and reads real backend status; other HTML pages load their matching controllers |
| CSS styling | [tokens.css](../frontend/assets/css/tokens.css), [styles.css](../frontend/assets/css/styles.css), [print.css](../frontend/assets/css/print.css) | CSS variables, page/component selectors and print rules | Defines the five approved colors, local fonts, responsive layout, focus states and printable report layout |
| Private native setup | [local_execution/setup_local.py](../local_execution/setup_local.py) | `main`, `read_private_zip`, `verified_bundle`, `import_private_bundle` | Creates native `.venv-revive`, installs pins and imports exactly three independently hash-approved private files without model deserialization |
| Local startup | [local_execution/run_app.py](../local_execution/run_app.py) | `main`, `local_port` | Uses the prepared native environment, checks Python 3.13.3 and starts one loopback UI/API process; default port 8000 |
| Web pages/assets | [backend/app/web_app.py](../backend/app/web_app.py) | `create_web_app`, `public_file`, `WebSecurityHeaders` | Serves six explicit HTML routes/approved assets and readiness; denies private/source paths and adds security headers |
| API startup | [backend/app/main.py](../backend/app/main.py) | `create_app` | Loads the trusted bundle once, checks the fictional readiness fixture and registers business routes |
| Route orchestration | [backend/app/api_routes.py](../backend/app/api_routes.py) | `register_api_routes`, `checked_prediction` | Implements health/metadata/assessment/evidence/alternatives routes and checks genuine probability shape |
| Strict contracts | [backend/app/schemas.py](../backend/app/schemas.py) | `AssessmentRequest`, `AssessmentResponse`, `EvidenceReviewRequest`, `AmountComparisonRequest` | Defines existing typed inputs/outputs, bounds and null/zero semantics |
| Model integrity/inference | [backend/app/model_loading.py](../backend/app/model_loading.py) | `load_bundle`, `verified_bytes`, `ModelBundle` | Checks manifest/audit/model SHA-256 and runtime before trusted Joblib loading, then validates the fitted feature order and classes; predicts from the frozen model only |
| Risk prediction | [backend/app/model_loading.py](../backend/app/model_loading.py), [machine_learning/train_model.py](../machine_learning/train_model.py) | `ModelBundle.predict`, `probabilities` | Builds the exact eleven-column input and calls the saved pipeline's `predict_proba`; returns the probability for class 1, never a fabricated fallback |
| Model preprocessing | [machine_learning/train_model.py](../machine_learning/train_model.py) | `pipeline` | Defines scaling, development-fitted utilisation imputation and categorical encoding for offline training; inference reuses the already fitted transformations inside the frozen artifact |
| Input/evidence preparation | [backend/app/input_validation.py](../backend/app/input_validation.py) | `prepare_evidence`, `support_checks` | Resolves DTI/debt sources, missing required facts and observed-support warnings without guessing evidence |
| Financial calculations | [backend/app/loan_affordability.py](../backend/app/loan_affordability.py) | `monthly_emi`, `combined_burden_pct`, `model_dti_pct`, `total_interest` | Calculates precise 36-month payments, existing-obligation DTI, combined burden and borrowing cost |
| Illustrative eligibility | [backend/app/eligibility_policy.py](../backend/app/eligibility_policy.py) | `assess_affordability` | Keeps educational PASS/REVIEW/FAIL policy separate from historical model probability |
| Evidence Priority | [backend/app/evidence_priority.py](../backend/app/evidence_priority.py) | `review_evidence` | Ranks actual blocked/review/informational findings by deterministic operational dependencies; no learned importance claim |
| Responsible Alternatives | [backend/app/loan_alternatives.py](../backend/app/loan_alternatives.py) | `candidate_amounts`, `compare_amounts` | Compares bounded supported smaller amounts against stated minimum need, using shared finance/policy and no candidate risk predictions |
| Browser API calls | [frontend/assets/js/api-client.js](../frontend/assets/js/api-client.js) | `fetchJSON`, `assessApplication`, `getMetadata` | Uses relative Fetch with timeout/cancellation and validates actual response contracts; no fallback probabilities |
| Form request contract | [frontend/assets/js/loan-contract.js](../frontend/assets/js/loan-contract.js) | `serializeApplication`, `isExactFictionalApplicant` | Builds typed requests and recognizes only the labelled fictional original for its limited fallback |
| Assessment form | [frontend/assets/js/assessment.js](../frontend/assets/js/assessment.js) | `loadDemo`, `refreshMetadata`, form submit handler | Handles native controls, field errors, genuine submission, edits and stale-request cancellation |
| Results | [frontend/assets/js/results-view.js](../frontend/assets/js/results-view.js) | `renderAssessment`, `renderInlineAssessment` | Renders real historical risk/WITHHELD, policy and finance separately with safe text |
| Decision Stability | [frontend/assets/js/stability-model.js](../frontend/assets/js/stability-model.js) | `buildScenario`, `compareAssessments` | Holds existing debt fixed or explicitly replaces DTI assumptions, preserves other features and computes signed display differences from real responses |
| Stability presentation | [frontend/assets/js/stability-view.js](../frontend/assets/js/stability-view.js) | `renderBaseline`, `renderComparison` | Displays genuine original/scenario comparisons with honest scales, units and limitations |
| Evidence browser contract | [frontend/assets/js/evidence-api.js](../frontend/assets/js/evidence-api.js) | `buildEvidenceRequest`, `getEvidencePriority`, `validateEvidenceResponse` | Binds findings to the current application/model/policy context |
| Alternative browser contract | [frontend/assets/js/alternatives-api.js](../frontend/assets/js/alternatives-api.js) | `buildAlternativesRequest`, `getAlternatives` | Sends explicit minimum need and validates genuine finance-only comparison responses |
| Privacy/state handoff | [frontend/assets/js/workspace.js](../frontend/assets/js/workspace.js), [workspace-worker.js](../frontend/assets/js/workspace-worker.js) | `createWorkspace`, `WorkspaceStore`, `WorkspaceConnections` | Keeps bounded manual profiles/analysis in volatile memory with expiry/source guards; honest empty states when unavailable |
| Decision Report | [frontend/assets/js/report-state.js](../frontend/assets/js/report-state.js), [report-view.js](../frontend/assets/js/report-view.js) | `buildReportSnapshot`, `validateSection`, `renderReport` | Assembles only genuine current available sections, identifies missing/stale sections and retains limitations |
| Printing | [frontend/assets/js/report.js](../frontend/assets/js/report.js), [print.css](../frontend/assets/css/print.css) | Print button handler, `load`, `verify` | Rechecks report freshness and opens browser printing; no report database or automatic external transmission |
| Shared DOM/navigation | [frontend/assets/js/ui-components.js](../frontend/assets/js/ui-components.js), [navigation.js](../frontend/assets/js/navigation.js) | `readReadiness`, `readableError`, `initNavigation` | Shares safe status/text/error rendering and responsive navigation/reset behavior |
| Postman demonstration | [tests/postman/revive-local.postman_collection.json](../tests/postman/revive-local.postman_collection.json) | Collection requests/tests in order | Exercises real fictional health/metadata/assessment/scenario/evidence/alternatives and existing error cases |
| Isolated research | [machine_learning/s9_research/workflow.py](../machine_learning/s9_research/workflow.py) | `compare`, `candidates`, `protocol` | Retains offline dev/validation experiments; never imported by the serving app and never selects the live model |
| CSV audit and preparation | [machine_learning/audit_raw.py](../machine_learning/audit_raw.py), [machine_learning/build_dataset.py](../machine_learning/build_dataset.py) | `audit`, `normalize_feature`, `build` | Reads the historical source CSV offline, checks cohort/quality and creates hash-recorded chronological splits; the live application does not read borrower CSV rows |
| CSV loading for training | [machine_learning/train_model.py](../machine_learning/train_model.py) | `load_data` | Uses `pandas.read_csv`, enforces the exact feature/target columns and supported missing-value rules, then separates features from labels |
| Training and calibration | [machine_learning/train_model.py](../machine_learning/train_model.py) | `train_authorized`, `_train`, `partition`, `pipeline` | Checks approved development/validation inputs, fits preprocessing only on allowed training folds, calibrates separately and records frozen artifacts; not executed during cleanup or application startup |
| Evaluation safeguards | [machine_learning/evaluate.py](../machine_learning/evaluate.py), [machine_learning/authorization.py](../machine_learning/authorization.py) | `prepare`, `evaluate_once` | Verifies a trusted frozen release and consumes an authorized evaluation attempt once; the existing 2014 evaluation is historical and must not be rerun |

`stability.html` uses the existing assessment endpoint for one scenario. Evidence
and Alternatives share `explore.html`; there is no seventh HTML file. The report
is client assembly, not an implemented backend report-lookup endpoint.

## Data flow

```mermaid
flowchart TD
    Browser[Six HTML pages and vanilla JavaScript] -->|relative Fetch JSON| Routes[api_routes.py]
    Routes --> Typed[schemas.py and input_validation.py]
    Typed --> Frozen[model_loading.py: trusted frozen pipeline]
    Typed --> Finance[loan_affordability.py]
    Finance --> Policy[eligibility_policy.py]
    Typed --> Evidence[evidence_priority.py]
    Typed --> Alternatives[loan_alternatives.py: finance only]
    Frozen --> Response[Actual API response]
    Policy --> Response
    Evidence --> Response
    Alternatives --> Response
    Response --> Browser
    Browser --> Workspace[Bounded volatile workspace]
    Workspace --> Report[Current available report sections]
    Report --> Print[User initiated browser printing]
    Research[Isolated machine_learning/s9_research] --> Private[Ignored aggregate research records only]
```

## Three-minute HOD explanation

- **0:00–0:30 — Problem and scope.** Open Overview. Explain that one approval
  label hides evidence gaps, risk and payment assumptions. REVIVE separates
  historical US charge-off risk from illustrative policy and affordability.
- **0:30–1:10 — Actual assessment.** Load the labelled fictional applicant and
  submit. Point to the real API risk, monthly USD EMI, burden and model version.
  Show the eleven-feature contract and the verified frozen model-loading file.
- **1:10–1:45 — Stability.** Change hypothetical income while keeping existing
  monthly obligations fixed. Read the actual new response and percentage-point
  differences. This is sensitivity, not a causal benefit or approval promise.
- **1:45–2:15 — Evidence.** Briefly demonstrate missing FICO or explain its known
  WITHHELD/null path. Evidence Priority identifies which outputs are blocked;
  its ranking is deterministic operational policy, not empirical importance.
- **2:15–2:40 — Alternatives/report.** Restore a valid fictional original, declare
  minimum need and compare smaller finance-only amounts. Show the report's
  genuinely available sections and Print / Save as PDF action.
- **2:40–3:00 — Honest limits.** State historical funded/resolved US 36-month
  scope, modest stored discrimination, selection/calibration limitations and
  illustrative 12% APR/40% burden assumptions. The 2014 holdout was consumed once
  and remains sealed; isolated research does not replace the live model.

Use whatever genuine values the running API returns; never present rehearsed
numbers as a new response. If a backend or volatile section is unavailable, show
its honest recovery/missing state. The [HOD guide](hod-demonstration.md) contains
exact fictional inputs, dated observed outputs and saved scientific metrics.
