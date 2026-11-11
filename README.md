# REVIVE

REVIVE demonstrates loan affordability and the design of a historical US charge-off risk review. S0 provides Python contracts and finance functions. The current entry points are the tests and the two fictional JSON requests under `samples/`.

## Windows setup

Use Python **3.13.3**. Run these commands from the project root in PowerShell.

```powershell
python --version
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r backend/requirements.txt
.\.venv\Scripts\python.exe -m pip check
.\.venv\Scripts\python.exe -m pytest backend/tests -q
.\.venv\Scripts\python.exe -m ruff check backend
```

## Reading an application

- `annual_inc=60000` means $60,000 per year. `existing_monthly_debt_usd=1000` means $1,000 per month of qualifying existing obligations.
- `dti=20` means 20% of monthly income goes to existing obligations. Combined burden also includes the proposed monthly payment.
- `term_months=36` is request metadata for the intended 36-month Lending Club model.
- A JSON `null` represents unknown evidence. Zero is a valid value for fields such as existing debt and delinquency count.
- The finance examples use a 12% nominal annual rate with monthly reducing-balance payments and exclude fees. The 40% combined-burden guideline is illustrative.

## Planning documents

The root `AGENTS.md` is the authoritative agent instruction file. The other eight root planning documents are authoritative for their respective areas. The `docs/` copies are the S0 planning snapshot. Apply future contract and status updates to the root documents.

Provisional roles are integration, backend, ML and frontend. Integration owns closeout and any activation of the next slice.

## Open contract details

- Request schemas preserve supplied DTI and debt. A pure helper calculates a derived value separately when the caller provides its inputs. HTTP normalization and derivation provenance belong to S3.
- S0 checks the structure of category strings. Historical category lists and supported numeric ranges depend on the audited data and model manifest.
- TRD sections 6.4–6.7 and 11 leave version placement and some response field types open. S0 uses the section 6 response shapes, a nullable numeric evidence sensitivity metric, text-list requirements and tradeoffs, and nullable model/support fields where evidence can be unavailable. Review these choices before wiring routes.
- The APP_FLOW screen labels are screen identifiers. The landing screen is implemented in the later UI slice.
