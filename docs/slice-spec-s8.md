# Active slice S8 — Deployment readiness and HOD demonstration

Owner authorization: November 14, 2026. Start on `feature/s8-deployment` from
approved S7 commit `de8d13e81d6e063365f7470a91dcc2e2e477d2d5`, whose source
history was pushed to the owner-selected Revive repository. The exact completed
S7 slice is archived in [docs/slice-spec-s7.md](slice-spec-s7.md).

## Goal and implementation approach

Prepare and verify a concrete production-serving package, deployment runbook and
honest HOD demonstration. Preserve the six working HTML/CSS/vanilla JavaScript
pages, current API contracts, actual model outputs, scientific limitations,
approved visual identity and privacy lifecycle. This slice authorizes local
engineering and verification; it does not authorize a public deployment.

Use one production ASGI application to serve only the frontend allowlist and the
existing FastAPI routes on the same origin. Keep relative Fetch requests, add a
truthful readiness probe without changing existing `/health` behavior, use one
worker initially, and preserve default-disabled development documentation.
Provide a minimal container targeting exact Python 3.13.3 and unchanged pinned
dependencies, with nonroot execution, bounded requests and quiet safe logs.

Keep the manifest, trusted frozen Joblib model and pinned aggregate audit private.
Provision only those approved serving files through a private runtime mount,
outside public static paths and the source/image build context. Reuse the
existing verified loader and hash/runtime checks; never deserialize a model from
an arbitrary URL. Do not include datasets, borrower rows, approval/evaluation
records, credentials, screenshots or generated reports in source or the image.

## Hosting and review deliverables

Research an appropriate provider using current official documentation: exact
runtime/container support, price and spending implications, memory/CPU, startup
and sleep behavior, HTTPS/same-origin routing and private-file provisioning.
Record measured local memory/startup separately from provider specifications.
Make unavailable build/browser/host coverage explicit, with no invented PASS.

Document setup, configuration, private provisioning, readiness, recovery,
rollback and external smoke tests in `docs/s8-deployment.md`. Prepare
`docs/hod-demonstration.md` with the problem, stakeholders, exact 11 model
inputs, class-1 interpretation, separate policy/finance outputs, actual stored
metrics/model selection, all three differentiators, a complete fictional case
and a submission checklist. Reuse verified prior outputs only when clearly
dated/model-bound; record any newly executed runtime checks as such.

The faculty requires a live HTTPS application/API URL and a separate verifiable
Kaggle Models URL/version by November 21, 2026. Neither is claimed to exist by
this slice. Kaggle publication is deferred until nearer that date and requires
separate owner approval; public visibility and Apache-2.0 remain pending choices.

## Verification and stop boundary

Run full Python/JavaScript tests, Ruff, dependency checks, local production
frontend-to-FastAPI tests with fictional data, all six page routes, safe static
allowlisting, missing/incorrect bundle readiness, withheld/invalid/unavailable
paths, privacy/logging/security headers, stale/reset/navigation/print behavior
and available desktop/mobile/browser coverage. Test the container if the local
engine is available; a native-app test is not proof of a Linux image build.
Record host/public-URL checks as NOT RUN until approved and actually executed.

Compare frozen/staging/audit hashes; preserve the S2 model, stored metrics,
manifests, original ML research protocol, finance assumptions and S3–S7 behavior.
Do not retrain, recalibrate, open the 2014 holdout, add model families, undertake
unrelated redesign, start S9, publish a model, deploy publicly, incur provider
charges, enter credentials, push or merge. The original implementation checkpoint
required owner review before committing. On November 14, 2026, the owner accepted
S8 and authorized only the reviewed 28-file local commit after final manifest,
integrity, provisioning and staged checks, with message
`feat: prepare REVIVE production deployment and HOD demonstration`.
Stop after that local commit and report its exact scope and hosting blockers;
public hosting and publication require separate approval.
