> Historical S8 runbook preserved from commit `68979427f12d96189f8e894b8e326def08057633`. Its Docker/Render/launcher commands describe that checkpoint and are not the current academic startup. Use [current README](../../README.md) and [optional future hosting](../FUTURE_HOSTING.md).

# REVIVE — S8 deployment readiness runbook

**Prepared:** November 14, 2026. **Branch:** `feature/s8-deployment`.
**Approved source baseline:** `de8d13e81d6e063365f7470a91dcc2e2e477d2d5`.
This is a concrete local readiness package. No public service, provider account,
payment, Kaggle publication or live HTTPS URL is created or claimed here.
Current executed checks and limitations belong in [status.md](../../status.md).

## Intended serving boundary

Use one production ASGI application built by `create_production_app()` to serve
the existing API and only the approved six pages/frontend assets. The launcher
`python scripts/start_production.py` starts the factory
`backend.app.production:create_production_app`. Keep all Fetch paths relative
and use a single HTTPS origin after
deployment approval; no permissive CORS or exposed repository-root file server
is needed. Preserve all S3–S7 inference, finance, evidence, alternatives and
volatile-browser-state behavior.

A new `GET /readyz` is the deployment readiness probe: 200 only after the trusted
bundle is loaded and startup validation succeeds; otherwise 503. Existing
`/health` remains compatible and must not be substituted for readiness when
it reports the service up but model unavailable. Development `/docs`,
`/redoc` and `/openapi.json` remain disabled publicly. Use one Uvicorn worker
initially so the process loads one model bundle.

The container targets **Python 3.13.3 exactly** with the unchanged
`backend/requirements.txt` and `ml/requirements.txt` pins. A native macOS
verification does not establish Linux-wheel/container compatibility. Build and
runtime test the actual image before a public release; mark unavailable Docker
engine coverage NOT RUN. Run nonroot, avoid applicant/request-body logging,
do not add a backend profile/report database, and keep request/resource bounds.

## Private serving bundle and trust

Only these three previously approved private files are required:

| File | Existing trusted source | Runtime role |
|---|---|---|
| `model_manifest.json` | `artifacts/s2-local-2026-11-12/model_manifest.json` | Frozen schema, versions, model hash and support |
| `revive_risk_pipeline.joblib` | `artifacts/s2-local-2026-11-12/revive_risk_pipeline.joblib` | Trusted fitted/calibrated pipeline |
| `data_audit.json` | `data/s1-review-splits/data_audit.json` | Pinned aggregate audit required by loader |

The aggregate audit SHA-256 is
`186757535594612b5cc3262c9c906a3a040114b1555907a05dfcb15be7a4b545`.
Preserve the existing manifest/model checks, exact runtime validation and genuine
fictional startup prediction in the original verified loader. The repository's
`samples/applicant_a.json` is fictional startup input, not a borrower dataset.

A generic container uses a **read-only private flat mount at `/run/secrets`**
selected by `REVIVE_PRIVATE_DIR`. Never expose that mount through static
routing. No raw/derived loan rows, source ZIPs, approvals, evaluation registers,
saved private research files or credentials are needed for serving.

Render secret files are text files. The bounded provider adapter therefore uses
a base64 text secret `revive_risk_pipeline.joblib.b64` plus `model_manifest.json`
and `data_audit.json`;
it validates/decodes approved bytes into private ephemeral runtime space, then
calls the same trusted loader. Base64 is encoding, not encryption. Never put the
encoded model in an environment-variable value, source control, frontend asset,
image layer, build argument or log. Provision it only through the host's private
secret-file mechanism after owner approval. Render limits the **combined size of
all secret files for a service or environment group to 1 MB**, not 1 MB per file.
The verified model is 6,278 binary bytes. Its exported base64 file is **8,373
bytes**, including the final newline; the manifest is **2,560 bytes** and the
aggregate audit **10,886 bytes**. The actual three-file export is therefore
**21,819 bytes combined**, well below that limit. Count any additional service
or linked-group secret files against the applicable limit before provisioning.

This method is approved only for these exact frozen bytes. Base64 increases
model size; do not assume a larger Joblib bundle fits. If a future approved
bundle exceeds Render's combined limit or the launcher's bounded file reads,
**stop deployment** and obtain a separately reviewed private provisioning design
(for example, authenticated private object storage or a private mounted volume,
with the same pinned SHA-256 verification before deserialization). No large-model
download adapter, new storage service or relaxed size/hash check is implemented
or authorized by this S8 package.

The image build context is default-deny. This also matters because Render makes
secret files available in its Docker build environment: the Dockerfile must not
copy arbitrary context roots or secrets into an image. Inspect actual built
layers/runtime mounts and denial tests before claiming the image safe.
See [Render Docker documentation](https://render.com/docs/docker) and
[secret-file documentation](https://render.com/docs/configure-environment-variables).

## Provider assessment — official documentation checked November 14, 2026

| Option | Published capacity/price | Consequence for this project |
|---|---|---|
| Render free web service | 512 MB; spins down after 15 minutes idle, roughly one-minute spin-up | Unsuitable for a timed HOD demonstration; availability/cold-start behavior must never be hidden with placeholder scores |
| Render paid `0.5c-512mb` | USD 7/month, 512 MB RAM, 0.5 CPU | Recommended initial demo candidate after successful equivalent-limit local image checks; hosted capacity/cost still require owner approval and on-host verification |
| Render paid `1c-2g` | USD 25/month, 2 GB RAM, 1 CPU | More capacity headroom; a paid upgrade still requires explicit owner approval |

These are provider specifications, not measured REVIVE resource use or a promise
of final billing. Verify current account pricing and included usage before paying.
Sources: [Render pricing](https://render.com/pricing) and
[free-service limitations](https://render.com/docs/free).

Docker gives control of exact Python/runtime and pinned installation. Managed
TLS and HTTP-to-HTTPS redirect support the required single HTTPS origin;
certificate/host behavior must still be tested externally after actual deployment.
Use the current Blueprint plan identifiers above and
`autoDeployTrigger: off` so a source push does not trigger a public release.
Sources: [Render TLS](https://render.com/docs/tls) and
[Blueprint specification](https://render.com/docs/blueprint-spec).

The local Linux image now has measured startup/memory and a bounded concurrent
check at 512MiB/0.5 CPU, supporting the small paid tier as an initial demo
candidate. This is not an on-Render capacity guarantee or sustained load test.
Recheck peak headroom, cold starts and restart behavior on the approved host;
use the larger tier if actual measurements require it. No paid service has been
provisioned by preparing these files.

## Configuration and local production verification

Use exact Python 3.13.3 with both unchanged requirement files. From the checkout,
export a **new, nonexistent directory outside the repository**. Export and verify
only hash/copy the three serving files; they do not deserialize a model, read
borrower rows, download or upload anything. Directory permissions are 0700 and
file permissions 0400; do not broaden them to make a mount convenient.

```bash
python --version
python scripts/provision_model.py export --output-dir /private/tmp/revive-production-bundle --encoding binary
python scripts/provision_model.py verify --private-dir /private/tmp/revive-production-bundle --encoding binary
REVIVE_PRIVATE_DIR=/private/tmp/revive-production-bundle REVIVE_SECRET_ENCODING=binary REVIVE_BIND_HOST=127.0.0.1 PORT=10000 python scripts/start_production.py
```

The loopback production preview is `http://127.0.0.1:10000/`; use `/readyz` for
real-model readiness. `REVIVE_BIND_HOST` accepts only `127.0.0.1` or `0.0.0.0`,
and `PORT` is an integer 1–65535 (default 10000). The launcher rejects other
Python patch versions. The earlier two-terminal development proxy remains a
separate local workflow; it is not required by the production server.

When a Docker engine is available, verify the actual image and private mount:

```bash
docker build --pull -t revive:s8-review .
docker run --rm --user "$(id -u):$(id -g)" -p 127.0.0.1:10000:10000 --mount type=bind,src=/private/tmp/revive-production-bundle,dst=/run/secrets,readonly revive:s8-review
```

The image defaults to nonroot UID/GID 1000. The local override uses the exporting
nonroot host user's identity so owner-only bind-mounted files stay readable;
alternatively provision ownership for UID/GID 1000 without widening read access.
Do not use this override from a root host shell. These are reproducible
instructions; actual local build/runtime observations are recorded below
and in status.md.

After separate Render provisioning approval, prepare its text secrets privately:

```bash
python scripts/provision_model.py export --output-dir /private/tmp/revive-render-secrets --encoding base64
python scripts/provision_model.py verify --private-dir /private/tmp/revive-render-secrets --encoding base64
```

Use the three exact exported file names in the provider's private secret-file
UI; never paste their contents into chat, YAML, source or environment-variable
values. `render.yaml` uses `/etc/secrets`, `REVIVE_SECRET_ENCODING=base64`,
`PORT=10000`, one instance, `/readyz`, and `autoDeployTrigger: off`.
The provisional `0.5c-512mb` plan is a USD 7/month capacity candidate, not an
approved purchase or an on-Render capacity guarantee. The launcher's verification/decode
step completes before importing the model loader; temporary decoded files are
removed on normal process exit. Host secret files themselves remain private
provider configuration and require deliberate owner-managed removal/rotation.

### Repeatable Render runtime provisioning and restarts

After hosting and private-file upload are separately approved:

1. Export and verify the three files with the commands above from the trusted
   approved checkout. Check the combined exported byte count before uploading;
   for this frozen bundle it is 21,819 bytes. Keep the export outside Git with
   its existing owner-only directory/file permissions.
2. Configure the three exact file names and contents in the private Render
   service's Secret Files settings. Only authorized owners should access that
   configuration; never use public URLs or environment-variable values for
   model contents. Saving secret files initiates a deployment, so this step
   itself requires the separate public-hosting approval. Render stores the
   service configuration and supplies the files at `/etc/secrets/<filename>`
   for deployed instances; the container user is UID/GID 1000 for private mount
   access, as required by Render's Docker secret-file documentation.
3. On **every** process start, restart or replacement deployment, the launcher
   reads those supplied files, strictly decodes base64 and checks all three
   pinned SHA-256 hashes before importing the model loader. It creates a fresh
   owner-only temporary decoded bundle, and the original loader independently
   checks the trusted bytes/runtime before `joblib.load`. Genuine fictional
   startup inference must succeed before `/readyz` reports ready.
4. Do not depend on files manually copied into a running container or on the
   previous instance's temporary directory. Normal shutdown removes the decoded
   copy; a replacement instance provisions afresh from the retained private
   service configuration. Missing, oversized, malformed or mismatched files
   fail startup without a fallback prediction. Keep the approved private export
   securely available for owner-managed service recreation or rollback.

This restart procedure was tested locally with Render-style secret mounts;
actual Render provisioning, restart persistence and HTTPS readiness remain
unverified until an explicitly approved hosted deployment. No private files
are uploaded by the repository configuration or this runbook.

Review the Dockerfile, runtime launcher, private-file adapter and provider
configuration together. Use the exact committed dependency specifications;
do not relax Python/model version checks merely to fit a host default.
The production application must:

- Serve all six pages, required scripts/styles/fonts and APIs on one origin.
- Deny repository/private paths, traversal, symlink escapes, source/test files,
  dotfiles, arbitrary file names and unsupported HTTP methods.
- Apply appropriate response/security/cache headers without breaking module
  workers, local fonts, Fetch, browser printing or honest offline recovery.
- Return readiness failure with absent/malformed/mismatched private files,
  without logging those bytes or inventing a prediction.
- Preserve invalid-input 422, version 409, unavailable 503, null WITHHELD,
  bounded bodies/candidates and genuine model/finance responses.
- Keep access/profile logs quiet and sanitized; no applicant body/query values
  or precise financial data belong in routine logs.

Run full Python and JavaScript suites, Ruff and dependency checks; verify
native production frontend-to-API behavior and, when possible, the built Docker
image with the private read-only mount. Record exact commands, startup timing,
measured memory, request observations, browser/viewports and failures in status.
Source/test/review artifacts remain separate from the private runtime mount.

## Actual local verification — November 14, 2026

The Linux **amd64** Docker image built successfully on the macOS arm64 machine
under emulation. Runtime checks confirmed Python **3.13.3** and exact frozen
NumPy/pandas/SciPy/scikit-learn/Joblib/XGBoost/threadpoolctl versions. Both a
binary `/run/secrets` mount and Render-style base64 `/etc/secrets` were tested
with **512MiB RAM and 0.5 CPU** limits, UID/GID 1000 and read-only private
volumes. Startup to genuine `/readyz` was **4.211654 seconds** (binary) and
**4.309396 seconds** (base64). These are local container observations, not host
cold-start/availability promises or native ARM container measurements.

Thirty real fictional requests **per endpoint**, at concurrency four under the
same limits, produced these local warm measurements. P95 uses nearest-rank
ceil(0.95 × 30), the 29th sorted observation:

| Endpoint | Median seconds | P95 seconds | P95 goal | Local result |
|---|---:|---:|---:|---|
| `/api/v1/assess` | 0.063693 | 0.088922 | <3s | PASS |
| `/api/v1/evidence/priority` | 0.002039 | 0.051920 | <8s | PASS |
| `/api/v1/alternatives` | 0.002768 | 0.010251 | <5s | PASS |

An earlier 30-assessment smoke also matched frozen probability
0.1553717735807111 within absolute tolerance 1e-12 (median 0.066219s,
P95 0.085688s). Process high-water memory was **228,020 kB** (approximately
222.7MiB). These checks meet the protocol's minimum local request count; they
are not sustained-load certification or a Render SLA. The 40% financial rule
and stored model metrics were not changed.

Image inventory found no private serving bundle, dataset or evaluation record.
Protected/debug/source/traversal probes returned 404; absent private files made
the launcher exit 1 with a sanitized message. Container logs contained startup
messages, with no access/applicant profiles. Existing serving behavior and
genuine fictional outputs were preserved.

The full local Python suite passed **503 tests** (44 existing Joblib/NumPy
warnings), JavaScript **223 tests**, Ruff and pip check. Native production
Chromium desktop/mobile, native Safari and limited Zen/Gecko observations, final
repository hygiene and protected-artifact checks are recorded in status.md.
The updated CI runs full Python/JavaScript, Ruff/dependencies and a Linux Docker
build for pull requests/manual dispatch, with no automatic deploy or image push.
That remote CI workflow is **NOT RUN** for these uncommitted S8 files.

Chromium's 390×844 workflow had no horizontal overflow and preserved real
missing-FICO WITHHELD/finance/evidence states, keyboard focus, report source
clearing, timeout/retry and stale-response suppression. Safari 27.2 completed
the desktop workflow and actual three-page Letter print preview under production
CSP; unsupported optional-worker recovery remained explicitly missing.
Zen 1.24b/Gecko covered only the core assessment/results/stability smoke.
Official Firefox is not installed; remaining Gecko/print flows, physical mobile,
iOS/Android and Windows coverage are NOT RUN. No broad accessibility/browser
certification is implied.

Use the bounded fictional readiness client on the local production origin:

```bash
python scripts/check_readiness.py --origin http://127.0.0.1:10000 --timeout 12
```

It accepts HTTPS or loopback HTTP origins without credentials/query/path,
rejects redirects, bounds timeout/response size and checks ready/health/metadata,
real fictional assessment, missing-FICO WITHHELD, S6 evidence and finance-only
S7. It does not create a host, retain applicant data or publish anything.
After deployment approval, use the final approved HTTPS origin and independently
verify the browser journey as well. **Public-host/TLS/external-URL checks remain
NOT RUN**, because no service has been deployed.

## Deployment gate — separate owner approval required

The owner has accepted local readiness and authorized the local 28-file S8
source commit after final scope, integrity and staged checks. That approval does
not authorize a push, service creation or deployment. The source repository is
private, so host GitHub access is itself a separate owner action.

1. Review the complete local source/test/configuration diff and actual checks,
   including any unavailable Linux/container/browser coverage.
2. Choose/approve the provider, plan, cost, region and private provisioning.
   Enter credentials and private files only through an approved private channel.
3. Approve the specific source revision and HTTPS release. Keep automatic
   deployment off; do not infer deployment approval from S7 source publication.
4. After approval, verify `/readyz`, compatible `/health`, current metadata,
   all six direct page loads, real fictional assessment parity, missing-FICO
   WITHHELD, S5/S6/S7, invalid input, unavailable/timeout/retry, keyboard/mobile
   layout, worker-loss behavior and browser Print / Save as PDF externally.
5. Verify private paths remain inaccessible, no debug docs or sensitive logs are
   exposed, HTTPS/redirect/security headers work, and restart/cold-start/memory
   behavior fits the approved instance.
6. Record the exact deployed revision, model/policy versions, real HTTPS URL,
   checks, limits and rollback target before sharing with the HOD.

Rollback uses the previously approved source/configuration and the same immutable
trusted bundle; recheck readiness and fictional parity. Never retrain, change
hash pins, weaken loader validation or substitute cached predictions to recover
an unhealthy release. Keep the local verified setup available for a transparent
demonstration when public hosting has not been approved or is unavailable.

## Submission and publication remain distinct

The owner-selected [GitHub source repository](https://github.com/Vaddi-Srisanth/Revive)
is currently **private**, verified through the authenticated API and matching
unauthenticated 404 responses. Its current default branch remains
`feature/s7-alternatives-report`. A private repository link is not a live app,
not model publication and not proof of evaluator access; access/visibility is
an owner decision. No default branch or repository visibility was changed here.

A live HTTPS frontend/API URL and a verifiable Kaggle Models URL/version are
separate faculty deliverables. Kaggle publication remains deferred until nearer
**November 21, 2026**, with separate owner approval. Public model visibility and
Apache-2.0 licensing remain pending; preparing a container does not approve
either. See [the academic handoff](../s3.5-academic.md) and
[the HOD submission checklist](../hod-demonstration.md).
