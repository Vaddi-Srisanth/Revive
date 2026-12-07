# Local Review Records

Run these PowerShell commands from the REVIVE repository. Python 3.13.3 and the existing `.venv-revive` are required. On Windows, the setup uses installed MySQL Community Server 8.0 binaries. If installed outside the default location, set `REVIVE_MYSQL_BIN` to the MySQL `bin` directory.

```powershell
.\.venv-revive\Scripts\python.exe -m pip install -r backend/requirements-review.txt
.\.venv-revive\Scripts\python.exe -m local_execution.setup_reviews
.\.venv-revive\Scripts\python.exe -m local_execution.run_reviews
```

Setup creates a dedicated data directory, starts MySQL at `127.0.0.1:3307`, creates the schema and grants a local user the four CRUD permissions. It uses a protected and Git-ignored `secrets/reviews` directory. Run the setup again after a reboot to start the dedicated instance. The server refuses unexpected existing data without its credentials. The application independently accepts `REVIVE_REVIEW_DB_PASSWORD` and `REVIVE_REVIEW_ACCESS_TOKEN` environment variables as overrides. Use a generated token of at least 32 ASCII characters. The launcher uses the dedicated configuration by default.

## Faculty demonstration

1. Keep the original app on port 8000 if you also want to demonstrate assessment. Open [Review Records locally](http://127.0.0.1:8001/review-records.html), or use the Review Records link in the local overview navigation.
2. Privately copy the access token with the PowerShell command below. Paste it into **Access token**, select **Load records**, then clear the clipboard. Keep the token out of screenshots and do not open any tunnel to port 8001 or 3307. The page keeps the token in JavaScript memory, so a browser refresh requires re-entry.
3. Create **REVIVE-DEMO-A** with **Review the fictional scenario summary.** It starts Open. Select View and show the notes. Select Edit, change the notes, select In review, and save.
4. Refresh, re-enter the token and show that the update persisted. Select Delete, confirm, and show the empty list. Keep any unrelated demo rows intact.
5. The original assessment app can still run Applicant A and return `0.1553717735807111` even if the review database is unavailable.

```powershell
(Get-Content -Raw .\secrets\reviews\credentials.json | ConvertFrom-Json).access_token | Set-Clipboard
# After pasting into the local form
Set-Clipboard -Value ''
```

**Network boundary.** The original FastAPI app and its ngrok forwarding still use port 8000. The separate FastAPI review app is bound to loopback port 8001 and owns all review API routes. All review CRUD requests require a bearer token and are checked for local host, origin and proxy headers. MySQL is independently bound to loopback port 3307. Provide the token privately to the presenter only. Keep all input fictional. A reviewer can enter arbitrary prose, so never include identities, real loans, financial values or credit scores in notes.

## Code walkthrough

User action → JavaScript fetch → FastAPI route → Pydantic validation → SQLAlchemy → MySQL → response → updated page.

- `frontend/review-records.html` defines the token form, fictional editor, and record list. `frontend/assets/js/review-records.js` builds the JSON in `recordPayload`, calls FastAPI in `reviewRequest`, and uses `initReviewPage` and `renderRecords` to wire actions and display text safely.
- Save uses POST for new records and PATCH for edits. Edit first sends GET by UUID to populate the editor. Delete asks for confirmation before sending DELETE and refreshing the list.
- `backend/app/review_records.py` builds the FastAPI app in `create_review_app`. Its `authorize` checks the token, `read_body` bounds and validates JSON, and `transaction` uses SQLAlchemy to commit or roll back operations. Query values are parameters. Pydantic validates fields and rejects extra fields such as probabilities.
- `local_execution/review_schema.py` creates the schema in `initialize_schema`; `setup_reviews.py` provisions the isolated instance, and `run_reviews.py` binds the separate application. Neither app calls inference when saving a review record.

## Faculty viva

**What is CRUD?** Create adds a row, Read fetches a list or one row, Update edits permitted fields, and Delete removes the selected row.

**Why MySQL instead of sessionStorage?** MySQL keeps records on disk after the page, browser, or API process closes. sessionStorage belongs to the browser tab and is unsuitable as the authoritative shared record store.

**What does SQLAlchemy do?** It builds parameterized SQL, opens connections through Connector/Python, and manages transaction commit and rollback.

**Can the phone or ngrok edit a record?** The service and database bind to loopback. The public app has no review routes. The local service still authenticates every operation and rejects forwarded requests.

**Does a review note update re-score the applicant?** The stored record has only a fictional label, notes, workflow, ID and timestamps. Updates never call the model.

## Verification commands

```powershell
.\.venv-revive\Scripts\python.exe -m pytest backend/tests machine_learning tests/frontend -q
node --test tests/frontend/*.test.mjs
.\.venv-revive\Scripts\python.exe -m ruff check backend machine_learning local_execution tests/frontend
.\.venv-revive\Scripts\python.exe -m pip check
```

## One-command startup and local Postman

From the repository directory, run `powershell -NoProfile -File .\local_execution\run_demo.ps1`.
The launcher verifies and reuses healthy existing services. Ctrl+C stops only
the services it started. Run the optional dependency installation above once
before first use. The launcher does not start or change ngrok.

Import [revive-review-local.postman_collection.json](../tests/postman/revive-review-local.postman_collection.json)
in Postman Desktop. Use a private environment with variable `review_access_token`
set as a sensitive local value. Retrieve the token privately using the clipboard
command above. Keep the value local and omit it from exports and screenshots.
Select the environment, then choose **Run**, **Functional**, **Local**, and run
all ten requests in order. The collection targets 127.0.0.1:8001, creates one
fictional row, checks authorization and persistence, then deletes that row.

For the viva, open Overview on port 8000. The local navigation opens functional Review Records, while public navigation opens an informational overview. The Credit Risk Evaluator enters the case label and observations manually. The MySQL row contains no assessment snapshot or Decision Report. Use the Review Records page to
create, view, refresh, edit, refresh again, cancel a deletion, then confirm it.
Explain the distinct browser origins, local bearer authentication and the
SQLAlchemy transaction. Run the public inference collection separately to
show that the frozen prediction stays independent of MySQL.
