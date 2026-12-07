# Active slice — SDC-I faculty readiness

Owner-approved December 4, 2026. Align the existing educational workflow with the Credit Risk Evaluator, document the manual handoff with REVIVE-DEMO-A, and verify the faculty demo. Scope is UI guidance, documentation and regression verification. The existing local MySQL schema, API contracts, volatile assessment, and frozen model remain the implementation boundary. Leave edits in the working tree for review.

# Completed slice — Local fictional MySQL Review Records

Owner-approved November 20, 2026. Implement on feature/mysql-review-records-crud from canonical b3eb46f. Add a dedicated FastAPI review service on 127.0.0.1:8001, a window-accessible Review Records page, and a dedicated MySQL 8.0 database on 127.0.0.1:3307. The store contains fictional scenario labels, notes, workflow status, generated IDs and timestamps. Never copy applicant fields, model scores, credit scores, financial records or assessment session state.

Require a local bearer token for every CRUD route. Keep the review app off the port-8000 ngrok tunnel. Verify MySQL against the existing installed binaries, real persistence on restart, failure isolation, current public inference, frozen hashes and existing regressions. The owner authorizes a reviewed feature commit and local non-destructive merge into codex/academic-cleanup after verification and a backup ref, followed by full regression and hash checks. No deployment, push, model work or Kaggle changes. The following slices are historical.

# Active work — HOD organization and viva preparation

Owner-approved November 18, 2026. Work on `codex/hod-organization` from `97a1932`. Preserve the backed-up assessment formatting edit and all scientific artifacts. Organize source into frontend, backend, machine_learning, data and local_execution; improve plain-language explanations without changing model, finance or API contracts. Add detailed source comments and folder TXT guides.

Confirmed roles: Srisanth backend; Mahija machine learning and data; Mahathi frontend with a beginner JavaScript bridge; Sipivistha product/research/integration/local execution. Deliver four personal Word guides, the common 210-question Word bank, four individual study ZIPs (source code + personal DOCX + shared DOCX) and one five-document master ZIP. No private datasets, model binaries, evaluation registers or credentials in study packages. No commit, push, merge, deployment or publication before owner review.

Owner approval November 18, 2026: commit the reviewed project and editable study documents, exclude every ZIP and private file, and fast-forward the existing canonical/default `codex/academic-cleanup` branch. Preserve all history and visibility; no deployment or model publication.

Earlier slice records follow for traceability.

# Active slice — Academic cleanup and local demonstration

Owner-approved cleanup, November 14, 2026. Branch `codex/academic-cleanup` starts
from accepted S8 `68979427f12d96189f8e894b8e326def08057633`, preserving history.
The earlier uncommitted S9 runtime-switch draft was backed up outside Git;
latest owner instructions replace its runtime scope with simple local startup.
Preserve the isolated research workflow and actual exploratory results.

## Goal and authorized edits

- Provide root `requirements.txt` including the backend/ML pinned dependency
  specifications, and one `python local_execution/run_app.py` entry point serving all
  six HTML pages/seven experiences and FastAPI on loopback port 8000.
- Use clear backend module names and separate route registration from startup;
  rename shared frontend API/contract/UI helpers and update imports without
  changing API schemas, model behavior, finance, policy, evidence or privacy.
- Remove the uncommitted mode switch and unnecessary cloud/container launch
  configuration/scripts from default operation. Hosting remains optional and
  separately approved; Kaggle remains provenance, never a prediction endpoint.
- Keep all nine root authoritative documents. Archive the nine redundant S0
  snapshots, renaming their AGENTS copy to historical `AGENT_RULES.md`, and
  preserve the full original S8 runbook. Keep completed slice specifications,
  scientific/model documentation, HOD guide and working Markdown references.
- Add an exact feature/path/function walkthrough, data-flow diagram and short
  HOD explanation; retain a concise optional future-hosting guide.

## Preservation and verification

Do not retrain or replace the frozen S2 model, repeat research fitting, reopen
2014 data, change saved scientific metrics/manifests/audits/evaluation registers,
expose private artifacts, persist real applicant information or enable research
estimators in the frontend. Preserve all twelve protected hashes and the exact
business API/finance contracts. Research source/results remain private where
required and separate from serving artifacts.

Run complete Python/JavaScript suites, Ruff, dependency checks, real fictional
one-process API/browser smoke, missing/withheld/error/direct-navigation handling,
static/private-path checks, links/syntax/Git hygiene and artifact comparisons.
Record actual evidence and unavailable coverage in status.md; do not claim a
public deployment or unavailable browser test passed.

## Manual navigation, setup and reviewed source publication

The latest owner instruction adds explanatory source comments and exactly one
plain UTF-8 `00_FOLDER_GUIDE.txt` in each project source folder, including hidden
CI ancestors and archived documentation folders. Guides explain immediate files,
real key functions and HOD navigation; existing font license/source text remains.
Never walk private/ignored/generated directories to create guides, and do not
expose borrower, approval, model or credential contents.

Use `local_execution/setup_local.py` with normal Python 3.13.3 on macOS/Windows and an
owner-supplied private `REVIVE_PRIVATE_MODEL.zip` (or `--bundle PATH`). Create
native `.venv-revive`; `--check` verifies existing setup without installing.
The Mac XGBoost distribution-name correction stays at version 3.2.0 and does not
relax frozen bytes, core pins or scientific behavior. A source pull alone does not contain the private
model and must not claim to provide predictions without it. Setup never downloads
an untrusted model or deserializes a supplied file before independent hash checks.
The existing single local app entry point and contracts remain unchanged.

The owner now authorizes the reviewed source commit and push to the existing
`https://github.com/Vaddi-Srisanth/Revive.git` remote on
`codex/academic-cleanup` after final checks. This supersedes the earlier cleanup
stop-before-commit/push instruction only for that reviewed source action. Do not
merge, rename/change the default branch, create a release, deploy, incur costs,
publish on Kaggle, expose private bundle bytes or change repository visibility.

## Owner-requested form improvement — November 15, 2026

Show live read-only DTI derived from annual income and monthly existing debt in the default debt-entry mode. Keep explicit manual/consistency modes, backend full-precision derivation, API contracts and frozen model unchanged.
