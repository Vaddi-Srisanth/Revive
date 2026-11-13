# REVIVE browser frontend — S4 local review

Three real HTML pages use the unchanged S3 FastAPI service:

- `index.html`: Overview, health, live model metadata and research scope.
- `assessment.html`: all 11 model fields, fixed 36 months, debt/DTI source,
  explicit unknown evidence, fictional demo, validation and genuine Fetch calls.
- `results.html`: historical risk or WITHHELD, independent illustrative policy,
  server-calculated affordability, evidence, warnings and provenance.

## Run locally

Use the native Python 3.13.3 environment with both existing requirement files.
Do not reuse a copied Windows virtual environment on macOS. No npm install or
frontend build is required. From the repository root, use two terminals:

```bash
# Terminal 1: unchanged backend; no financial request access logging
python -m uvicorn backend.app.main:app --host 127.0.0.1 --port 8000 --no-access-log

# Terminal 2: frontend-only static root + exact S3 route proxy
python scripts/serve_frontend.py --port 8080 --api-url http://127.0.0.1:8000
```

Open [the local Overview](http://127.0.0.1:8080/). Serve over HTTP rather than
opening HTML with file://. The helper binds only to loopback, prevents repository
exposure/path escapes, forwards only health/metadata/assess and uses no-store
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

## Verification

```bash
python -m pytest backend/tests ml tests/frontend -q
python -m ruff check backend ml scripts tests/frontend
python -m pip check
node --test tests/frontend/*.test.mjs
```

Native macOS arm64 Python 3.13.3 and Node 26 were used for this review. Tests use
synthetic fixtures only. Real browser-to-model verification uses the trusted
hash-verified frozen artifact and the fictional example; it is not a new model
evaluation and does not reopen the 2014 holdout.

The interface follows [the design contract](../docs/s4-design.md), with local
Instrument fonts and their upstream licenses under `assets/fonts/`. Keyboard
navigation, focus/error summaries, reduced-motion CSS and 390px/1280px layouts
are part of the review. No formal assistive-technology audit or broad browser
certification is claimed. S5–S7, public hosting and Kaggle publication are absent.
S4 implementation and local product-quality verification have been accepted.
Public hosting, Kaggle publication and later slices require separate approval.
