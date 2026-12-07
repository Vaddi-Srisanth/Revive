# REVIVE

REVIVE is an SDC academic demonstration of historical US loan charge-off risk
and illustrative loan affordability. A vanilla JavaScript frontend calls FastAPI,
which uses one trusted frozen Logistic Regression model. It is not a lending
service, an approval guarantee or a model validated for Indian applicants.

The primary operator is the **Credit Risk Evaluator**, working with fictional cases. Review evidence, historical risk, affordability and hypothetical alternatives, then manually save observations and workflow status in local MySQL Review Records. Generate the Decision Report from the current assessment workspace. See the [SDC-I faculty demo](docs/SDC_I_FINAL_REVIEW_DEMO.md).

## Find the code by responsibility

- `frontend/`: HTML pages, shared CSS, browser events, Fetch and safe result rendering.
- `backend/`: FastAPI routes, strict schemas, trusted model loading, finance and evidence rules.
- `machine_learning/`: offline audit, preprocessing, training, evaluation and isolated research.
- `data/`: public workflow guide and fictional samples only; private historical files stay ignored.
- `local_execution/`: native setup, local startup and readiness verification.

Each source folder has an expanded `00_FOLDER_GUIDE.txt`. The four personalized guides and shared 210-question bank are in `viva_preparation/`. Each study ZIP contains three items: relevant source code, the member guide and the common viva-question guide. These are study extracts, not standalone runnable applications.

## Get it running on macOS or Windows

1. Install the normal 64-bit **Python 3.13.3** release from
   [Python.org](https://www.python.org/downloads/release/python-3133/).
   The frozen model expects this exact patch version. Do not copy another
   computer's virtual environment.
2. Get the reviewed source branch, then open its folder in Terminal/PowerShell:

   ```bash
   git clone --branch codex/academic-cleanup https://github.com/Vaddi-Srisanth/Revive.git
   cd Revive
   ```

   This repository is private; GitHub access must be granted by its owner.
3. Ask the owner for **`REVIVE_PRIVATE_MODEL.zip`** and copy that ZIP beside this
   README. It contains only the trusted private serving bundle. It is ignored
   by Git and must not be uploaded with the source. **A source pull alone cannot
   make real predictions without this separately supplied model.**
4. Run the two commands for your computer; no environment activation is needed.

**macOS:**

```bash
python3.13 local_execution/setup_local.py
python3.13 local_execution/run_app.py
```

**Windows PowerShell:**

```powershell
py -3.13 local_execution/setup_local.py
py -3.13 local_execution/run_app.py
```

If your exact Python 3.13.3 installation is already named `python`, that command
also works. Setup creates a fresh native **`.venv-revive`**, installs the project's
pinned versions and checks/imports only the approved three private serving files.
It does not reuse a copied `.venv`, train a model or publish anything. The app
launcher automatically uses the prepared environment.

Open **[REVIVE locally](http://127.0.0.1:8000/)**. One process serves HTML, CSS,
JavaScript and FastAPI. No separate frontend server, mode switch, Docker, Render
or Node installation is required to use the app. Missing/invalid model files
produce an honest unavailable state; there is no substitute prediction.

To keep the private ZIP elsewhere, use `local_execution/setup_local.py --bundle PATH`.
To check an already prepared environment/model without installing anything, use
`local_execution/setup_local.py --check` with the same Python prefix shown above. Do not
send the ZIP to Kaggle or GitHub as part of setup.

The normal frozen Logistic demonstration does not import optional XGBoost training
code, so it needs no Homebrew/OpenMP setup step. macOS installs XGBoost 3.2.0's
macOS package; Windows/Linux install its CPU package at the same version. Extra
native-library prerequisites apply only when running the optional historical
research tests; see [TESTING.md](TESTING.md). Frozen model bytes and core version
checks remain strict. Actual tested OS coverage is recorded in status.md; no
error-free guarantee is made for every PC.

Use fictional inputs only. Start with **Load fictional demo applicant**, submit
Assessment, then explore the three differentiators:

1. **Decision Stability:** actual model sensitivity to a hypothetical amount,
   income or existing-DTI assumption; USD and percentage-point differences.
2. **Evidence Priority:** deterministic operational findings, reasons and next
   evidence actions; not learned feature importance or value of information.
3. **Responsible Alternatives:** real finance-only smaller-amount comparisons,
   then a printable Decision Report with genuine current available sections.

Six HTML files provide seven experiences; Evidence Priority and Alternatives
share `explore.html`. Manual financial inputs remain in bounded volatile browser
memory. Only the exact labelled fictional original has its existing expiring
session fallback. Lost or stale analysis is shown honestly.

## Postman and API

Set a Postman environment variable `base_url` to `http://127.0.0.1:8000`.
Import [the local collection](tests/postman/revive-local.postman_collection.json)
and run its ten fictional cases in order; metadata/assessment capture the context
used by later sensitivity, evidence and alternative requests.

| Method | URL | Purpose |
|---|---|---|
| GET | `{{base_url}}/health` | Model/service status |
| GET | `{{base_url}}/readyz` | Ready only after trusted startup succeeds |
| GET | `{{base_url}}/api/v1/metadata` | Exact inputs, units, support and versions |
| POST | `{{base_url}}/api/v1/assess` | Genuine risk, separate policy and affordability |
| POST | `{{base_url}}/api/v1/evidence/priority` | Deterministic evidence review |
| POST | `{{base_url}}/api/v1/alternatives` | Bounded finance-only comparisons |

For the assessment POST, choose **Body → raw → JSON** and use the fictional
[sample request](data/samples/applicant_a.json). Missing FICO must yield WITHHELD/null,
not zero risk; negative or contradictory financial inputs give validation errors.
See [the technical contract](TRD.md) for exact evidence/alternatives bodies.
Development API documentation is optional local configuration, not a dependency
for Postman. No Kaggle URL is used for inference.

## Find files without an IDE

Open [00_FOLDER_GUIDE.txt](00_FOLDER_GUIDE.txt) in the project folder. Every source
folder has one guide with simple file descriptions and HOD quick paths. In Finder
or File Explorer, right-click a `.py` or `.js` file and choose a text editor to
read it; you do not need to run the file or install an IDE. Existing font-license
text files remain with the fonts.

## Where to read the code

- [Code walkthrough](docs/CODE_WALKTHROUGH.md): feature-to-function map, data flow
  and a three-minute HOD explanation.
- [HOD demonstration](docs/hod-demonstration.md): exact fictional case, actual
  stored scientific metrics and limitations.
- [Frontend guide](frontend/README.md): navigation, privacy and financial semantics.
- [Research workflow](machine_learning/s9_research/README.md): isolated experimental comparison;
  its estimators are never selectable in the application.
- [Optional future hosting](docs/FUTURE_HOSTING.md): separate approval gates;
  public deployment and Kaggle publication have not happened.

The root `AGENTS.md`, `PRD.md`, `TRD.md`, `ML_RESEARCH.md`, `APP_FLOW.md`,
`IMPLEMENTATION_PLAN.md`, `slice-spec.md`, `TESTING.md` and `status.md` are current
authoritative documents. Older S0 snapshots and the full S8 hosting runbook live
under `docs/archive/`; completed slice specifications remain in `docs/`.

## Checks and scientific limits

Use [TESTING.md](TESTING.md) for full Python/JavaScript, lint and dependency
commands. Use the prepared `.venv-revive` Python for those checks; Node is needed
for JavaScript tests, not for running the app. Actual executed results and
unavailable OS/browser coverage belong in [status.md](status.md).

The frozen S2 model, saved metrics and consumed 2014 holdout are preserved.
The app uses USD/FICO, a fixed 36-month term and illustrative 12% nominal annual
reducing-balance APR with fees excluded. The 40% combined-burden guideline and
policy PASS/REVIEW are educational illustrations, never actual approval.
