# REVIVE browser frontend — S4–S6 local review

Five real HTML pages use the existing S3 assessment service and additive S6
evidence-policy route:

- `index.html`: Overview, health, live model metadata and research scope.
- `assessment.html`: all 11 model fields, fixed 36 months, debt/DTI source,
  explicit unknown evidence, fictional demo, validation and genuine Fetch calls.
- `results.html`: historical risk or WITHHELD, independent illustrative policy,
  server-calculated affordability, evidence, warnings and provenance.
- `stability.html`: original-versus-hypothetical model sensitivity, financial
  assumptions, genuine API comparison, signed USD/pp differences and reset.
- `explore.html`: server-derived Evidence Priority with deterministic reasons,
  affected outputs, correction actions and complete/incomplete/support states.

## Run locally

Use the native Python 3.13.3 environment with both existing requirement files.
Do not reuse a copied Windows virtual environment on macOS. No npm install or
frontend build is required. From the repository root, use two terminals:

```bash
# Terminal 1: existing assessment plus S6 evidence; no financial access logging
python -m uvicorn backend.app.main:app --host 127.0.0.1 --port 8000 --no-access-log

# Terminal 2: frontend-only static root + exact S3 route proxy
python scripts/serve_frontend.py --port 8080 --api-url http://127.0.0.1:8000
```

Open [the local Overview](http://127.0.0.1:8080/). Serve over HTTP rather than
opening HTML with file://. The helper binds only to loopback, prevents repository
exposure/path escapes, forwards only health/metadata/assess/evidence-priority and uses no-store
responses. This helper is for local educational review, not public deployment.

## Privacy and cross-page behavior

Use fictional educational inputs only. Do not enter actual borrower details.
Manual drafts/results live only in a volatile SharedWorker with a 15-minute
inactivity limit; sessionStorage holds an opaque workspace token, not the manual
profile. The worker requests extended lifetime and claims a token per active
page. Copied-token concurrent tabs fork before reading another workspace.
Page exit releases ownership without persisting applicant information.

Browsers that do not recognize extended worker lifetime, or deny token storage,
show a genuine manual result inline on the form. If a worker terminates between
pages, Results shows the honest empty state. This is a deliberate privacy
fallback; reload recovery of manual drafts is not guaranteed. There is no
localStorage, IndexedDB, server applicant store, or service-worker cache.

Only the exact approved fictional Applicant A and its genuine API response may
use sessionStorage as a labeled fallback, with 15-minute expiry. Any edit, reset,
expiry or model-version change clears it. Edited demo values become volatile
manual input. Session storage can survive browser restore; it is not memory-only.
The nonsensitive `#fictional-demo` navigation command loads the fixed fixture
once and removes the fragment, so refresh preserves subsequent edits. No
financial values appear in URLs. Native form fallback is POST with submission
disabled until JavaScript handles it. All result DOM updates use text content.

## Decision Stability accounting and lifecycle

The lab uses one actual `POST /api/v1/assess` per comparison; no new stability
API or frontend risk/EMI formula is introduced. Start with an existing original
assessment, then use these explicit assumptions:

- **Keep existing monthly payments fixed:** the anchor is the baseline API's
  returned qualifying monthly debt. On an income change submit that debt and
  `dti:null`; FastAPI derives the new model DTI. The proposed EMI is separate.
- **Set hypothetical DTI:** submit scenario income and entered DTI with debt null.
  FastAPI derives replacement existing obligations, not debt added on top of the
  original. An absent financial anchor is never assumed to be zero.
- **Zero changes / loan only:** retain the exact original DTI/debt pair, including
  any accepted 0.5-percentage-point tolerance. Preserve all eight other model
  features, null evidence, known zeroes, 36 months and the 12% nominal annual
  reducing-balance assumption. Fees remain excluded; 40% is illustrative.

Compare actual response values before display rounding. Risk difference is
`100 * (scenario_probability - baseline_probability)` pp; burden difference is
`scenario_burden_pct - baseline_burden_pct` pp. Monetary differences use signed
USD in the appropriate annual/monthly units. If either value is unavailable,
its difference remains unavailable. Display-only accounting DTI may be derived
from returned existing debt and input income when the backend derived the ratio;
this does not calculate an independent risk, EMI or eligibility result.

The original assessment stays intact. Hypothetical controls/results remain only
in lab-page memory, never `workspace.saveAssessment` or browser storage. Reset
restores baseline controls and clears the hypothetical result. Refresh resets
to baseline; edits, newer requests, navigation and expired/replaced/model-changed
baselines invalidate stale work. Without a recoverable original, the lab shows
an empty state with Assessment/demo links. Unsupported manual cross-page handoff
has the same documented privacy limitation; it does not broaden fictional-only
session storage. This is model sensitivity, not causal evidence or a credit offer.

## Evidence Priority policy and lifecycle

The fifth page reads the current original assessment or a recoverable valid typed
incomplete draft; it does not read hypothetical S5 scenario values. Draft review
is explicitly unscored. It sends one bounded request to
`POST /api/v1/evidence/priority`, reusing the exact assessment application schema
and current model/policy metadata, plus fresh request and optional original
assessment references. The response must match the current source/context.

The backend method `decision-impact-policy-v1` / policy `evidence-impact-v1`
performs no model prediction, candidate sampling or missing-value guessing.
It reuses existing completeness, support and affordability definitions:

1. `BLOCKING` findings before `REVIEW`, then `INFORMATIONAL`.
2. Within a tier, more unavailable financial outputs (EMI/combined burden) first.
3. Remaining ties use canonical model-feature order, then issue code; the
   combined-burden policy record follows feature findings for tie-breaking.

Each genuine finding names the field/issue, priority, reason, affected outputs
and their effects, source and correction action. Known zeroes are valid. Missing
loan/income/debt dependencies are not assumed zero; supported optional Unknown
employment and fitted utilisation imputation remain caveats. Unsupported category
withholding differs from numeric-support review. A burden-policy finding is not
invented missing evidence. No numeric feature-importance, expected risk change,
economic value of information or acquisition-benchmark superiority is claimed.

The nine-input completeness count measures normalized required evidence presence,
not authenticity, accuracy or support. `risk_evidence_status=READY` means that
evidence permits assessment, not that inference ran; `prediction_not_run` is true.
Only an actual assessment response supplies a historical risk probability.
Supplying evidence never guarantees policy PASS, approval or reduced risk.

The UI distinguishes `SUFFICIENT`, `NEEDS_EVIDENCE`, `NEEDS_REVIEW` and
`INFORMATIONAL`. Invalid numeric/types or inconsistent financial inputs remain
422 correction errors, without silently becoming successful null drafts. Missing
trusted support/model is a 503; changed expected model/policy is a 409. Timeout,
network and malformed responses show recovery guidance with no fabricated ranks.

Evidence output stays in page memory and does not replace or persist the original.
Refresh recomputes recoverable current inputs; reset, expiry, source replacement,
newer requests, context changes and page exit invalidate old work. No recoverable
input gives an honest empty state. Manual browser handoff limitations remain;
only the exact approved fictional demo uses its existing expiring session fallback.
Use Assessment correction links and reassess known fictional facts. There is no
document authentication, real bureau integration, S7 alternative or report control.

## Verification

```bash
python -m pytest backend/tests ml tests/frontend -q
python -m ruff check backend ml scripts tests/frontend
python -m pip check
node --test tests/frontend/*.test.mjs
```

Use native macOS arm64 Python 3.13.3 and Node 26 with the pinned specifications;
actual executed versions/results belong in status.md. Tests use synthetic
fixtures only. Real browser-to-model verification uses the trusted
hash-verified frozen artifact and the fictional example; it is not a new model
evaluation and does not reopen the 2014 holdout.

The interface follows [the design contract](../docs/s4-design.md), with local
Instrument fonts and their upstream licenses under `assets/fonts/`. Keyboard
navigation, focus/error summaries, reduced-motion CSS and 390px/1280px layouts
are part of the review. No formal assistive-technology audit or broad browser
certification is claimed. S0–S5 and their local product-quality verification have
been accepted through S5 commit `ca32624155d825d8604e2107029bf6da5f212b1f`.
S6 is implemented and verified locally, and remains uncommitted for owner review;
see status.md for actual results and fictional evidence examples. S7, public
hosting and Kaggle publication require separate approval.
