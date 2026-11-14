# REVIVE

REVIVE is a restricted educational demonstration of historical US charge-off risk and illustrative loan affordability. S0–S3 are implemented, including the frozen S2 model and local FastAPI assessment service at `23c6eb85119c3084ee76028baa8745371d09c88c`. S3.5A was accepted at `291592b7b560116838ecf3e22e25a65a9fac8f51`, S4 at `95d93dc27c7b6e488b242710f8f66db595bc35fd`, S5 at `ca32624155d825d8604e2107029bf6da5f212b1f`, and S6 Evidence Priority at `92a8e9357a699bd4fe02385f9fe1ee92e6d9e646`. S7 finance-only Responsible Loan Alternatives and the printable Decision Report are implemented and functionally verified locally on `feature/s7-alternatives-report`, with final repository checks recorded in status.md and owner authorization to commit and push the verified source to `https://github.com/Vaddi-Srisanth/Revive.git`. See [frontend/README.md](frontend/README.md) for setup, accounting, privacy and tests. Use fictional requests under `samples/`. See [status.md](status.md) for executed evidence and limitations.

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
