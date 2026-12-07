# REVIVE G1795 documentation verification

## Template and scope

The project report is a separate Word file derived directly from the supplied KMIT template. It retains the cover and institutional branding, certificate and signature areas, Vision and Mission, Program Outcomes, Project Outcomes matrix, declaration, acknowledgements, original section settings, footer and page numbering. The sample abstract and page lists were replaced. The obsolete Raspberry Pi subsection was adapted to the actual FastAPI and MySQL setup, retaining section 5.1. The six chapters and four closing sections follow the supplied order.

The cover's 2025–26 sample year conflicts with the supplied template's 2026–27 certificate and declaration and with the project brief. The report uses 2026–27 throughout based on those sources. The college's separate administrative confirmation was unavailable.

The official roster with full names, roll numbers and order was unavailable. The template includes four cover slots and three populated placeholders in several other preliminary sections. The report provides four placeholders consistently and retains the signature areas. Fill in student 1–4 names and roll numbers, mentor name and designation, final review date, and the applicable signatures before submission. Existing institutional names in the acknowledgement were retained from the template.

## Source and runtime evidence

| Claim | Source |
|---|---|
| Credit Risk Evaluator, fictional-use scope, workflow | `PRD.md`, `APP_FLOW.md`, and `docs/SDC_I_FINAL_REVIEW_DEMO.md` |
| Launch, routes, validation, inference and asset boundaries | `local_execution/run_demo.py`, `backend/app/web_app.py`, `backend/app/api_routes.py`, and `backend/app/model_loading.py` |
| Cohort, feature contract, model search, calibration and holdout metrics | `ML_RESEARCH.md` and `machine_learning/train_model.py` |
| MySQL schema, grants, transactions, status transitions, and authentication | `backend/app/review_records.py`, `local_execution/review_schema.py`, `local_execution/run_reviews.py`, and read-only live MySQL metadata |
| Browser review calls and volatile report | `frontend/assets/js/review-records.js` and `frontend/assets/js/report.js` |
| Test procedures and recorded evidence | `TESTING.md`, `status.md`, `backend/tests/test_review_records.py`, and the December 4 P0 implementation verification |

The inspected branch was `codex/academic-cleanup` at `9119e4fb8bca89bbabaf13b373a41f061c27fc34` with existing P0 working-tree edits. The documentation pass verified local readiness and the actual fictional Applicant A response, HTTP 200, `AVAILABLE`, and `0.1553717735807111`. Read-only live metadata confirmed MySQL 8.0.46, `revive_reviews.review_records`, InnoDB, utf8mb4 and loopback port 3307. The table has six non-null columns, a UUID primary key, a workflow-status index and check constraint, and no foreign key. The report uses a schema table based on this metadata in place of an additional database-client screenshot.

The current local Joblib, manifest and data audit matched the verified SHA-256 baselines:

- Joblib: `0725261c57d40547ce3d603632f16c1ecb0593e6de5638d48304295b70fc04b5`
- Manifest: `4003c53f5f39212cd3a2f2e344d2a0eca67b9a885409b6385ac63dcb41166795`
- Data audit: `186757535594612b5cc3262c9c906a3a040114b1555907a05dfcb15be7a4b545`

The report attributes 505 Python passes and five Windows symlink skips, 244 JavaScript passes, and 10 Newman CRUD requests with 17 passing assertions to the previously verified P0 run. The full suites were not rerun for document production. Historical public collection evidence is labelled historical. The test chapter does not present the tunnel as currently verified.

## Figures and visual review

- Figures 1–5 are implementation-derived architecture, use case, sequence, state chart and deployment diagrams. They show the manual handoff, the real status transitions and the two loopback services.
- Figures 6–8 are cropped, previously captured Postman evidence for Applicant A, local CRUD and public inference.
- Figures 9–17 are fresh local Chrome captures of Overview, Assessment, populated Applicant A financing fields, Results, Evidence Priority, a completed Stability comparison, Alternatives results, Decision Report and readiness.
- Figures 18–20 are cropped historical browser evidence of a real fictional Review Records create/read, update and delete. These screenshots retain the scenario label recorded at capture time. The revised walkthrough uses `REVIVE-DEMO-A`.

The report was exported using Microsoft Word and the PDF was rendered to page images for layout review. Word regenerated the Contents and List of Figures from the actual headings and captions. Layout corrections included removing the template's sample figure bitmap, restoring the cover to a single page, correcting the project-name footer, and resizing long screenshots to keep their captions with them.

The final render contains 29 pages. All 20 List of Figures page references matched the rendered captions. The six chapter start pages were independently matched to the Contents. The render contained no sample abstract, old cover year, generic title placeholders, or broken Word field errors.

## Remaining review items

- Supply the official roster and mentor details. Confirm the applicable academic year and review date before collecting signatures.
- The template matrix exposes PO12 while the supplied definitions end at PO11. The report preserves the matrix and leaves PO12 unmapped.
- The report describes the proposed fictional case reference and synthetic snapshot persistence as future work. The implemented database stores only the fictional review row.
- No source behavior, schema, review records, model artifacts, Kaggle assets, or GitHub content was changed for this report.
