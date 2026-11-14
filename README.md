# REVIVE

REVIVE is a restricted educational demonstration of historical US charge-off risk and illustrative loan affordability. S0–S7 are completed and accepted through `de8d13e81d6e063365f7470a91dcc2e2e477d2d5`, with full prior history preserved in the owner-selected [Revive source repository](https://github.com/Vaddi-Srisanth/Revive). That repository is verified private; evaluator access is an owner decision. S8 local production readiness and the HOD demonstration are active on `feature/s8-deployment`. No live HTTPS app/API URL or Kaggle publication is claimed. S8 commit/push/merge, paid host creation and public deployment/publication require separate owner review. Use fictional requests under `samples/`; see [status.md](status.md) for actual checks and limitations.

## Local production readiness and HOD review

S8 packages one same-origin production ASGI server for the six frontend pages
and existing APIs, with exact Python 3.13.3, a truthful `/readyz`, unchanged
trusted frozen-model loading and three private runtime files. Private model
bytes, datasets, credentials and review artifacts are excluded from source and
the default-deny container build context. No model retraining or holdout access
is part of deployment preparation.

- [Deployment runbook](docs/s8-deployment.md): native/container commands,
  private provisioning, current provider price/capacity research, recovery and
  separate public release gates.
- [HOD demonstration and submission checklist](docs/hod-demonstration.md):
  problem, stakeholders, exact inputs, stored metrics, three differentiators,
  fictional walkthrough and distinct live-URL/Kaggle deliverables.
- [Frontend guide](frontend/README.md): development setup, six-page behavior,
  financial accounting and volatile manual-data/privacy limitations.

## Windows setup

Use Python **3.13.3**. Run these commands from the project root in PowerShell.

```powershell
python --version
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r backend/requirements.txt -r ml/requirements.txt
.\.venv\Scripts\python.exe -m pip check
.\.venv\Scripts\python.exe -m pytest backend/tests ml tests/frontend -q
.\.venv\Scripts\python.exe -m ruff check backend ml scripts tests/frontend
```

## Native macOS verification

Use a separate native Python **3.13.3** environment outside this checkout; do not reuse a copied Windows `.venv`. Install both pinned requirement files unchanged. The recovery verification used arm64 macOS and a native source build of `xgboost-cpu==3.2.0`; see [status.md](status.md) for the executed checks. No runtime or dependency pins were changed.

## Reading an application

- `annual_inc=60000` means $60,000 per year. `existing_monthly_debt_usd=1000` means $1,000 per month of qualifying existing obligations.
- `dti=20` means 20% of monthly income goes to existing obligations. Combined burden also includes the proposed monthly payment.
- `term_months=36` is request metadata for the intended 36-month Lending Club model.
- A JSON `null` represents unknown evidence. Zero is a valid value for fields such as existing debt and delinquency count.
- The finance examples use a 12% nominal annual rate with monthly reducing-balance payments and exclude fees. The 40% combined-burden guideline is illustrative.

## Planning documents

The root `AGENTS.md` is the authoritative agent instruction file. The other eight root planning documents are authoritative for their respective areas. The `docs/` copies are the S0 planning snapshot. Apply future contract and status updates to the root documents.

Provisional roles are integration, backend, ML and frontend. Integration owns closeout and any activation of the next slice.

## Archived S0 contract details

The notes below record the S0 checkpoint. S3 now owns normalization, metadata and assessment behavior; use the current root TRD and backend schemas for integration. They do not describe current implementation gaps.

- Request schemas preserve supplied DTI and debt. A pure helper calculates a derived value separately when the caller provides its inputs. HTTP normalization and derivation provenance belong to S3.
- S0 checks the structure of category strings. Historical category lists and supported numeric ranges depend on the audited data and model manifest.
- TRD sections 6.4–6.7 and 11 leave version placement and some response field types open. S0 uses the section 6 response shapes, a nullable numeric evidence sensitivity metric, text-list requirements and tradeoffs, and nullable model/support fields where evidence can be unavailable. Review these choices before wiring routes.
- The APP_FLOW screen labels are screen identifiers. The landing screen is implemented in the later UI slice.
