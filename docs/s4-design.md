# S4–S7 browser design contract

Warm Editorial + Modern SaaS. Default light theme with balanced,
information-rich layouts. Define all visual tokens as CSS custom properties.

| Primary color | Hex | Suggested role |
|---|---|---|
| Champagne | #EACEAA | Soft accent surfaces |
| Honey Garlic | #85431E | Primary actions and links on light surfaces |
| Whiskey Sour | #D39858 | Secondary accents with dark text |
| Burnt Coffee | #34150F | Editorial headings |
| Balsamico | #150C0C | Body text and dark surfaces |

Warm ivory, white and accessible semantic error/success colors may support the
palette. Use Instrument Serif for prominent headings and Instrument Sans for
application text, with local serif/sans fallbacks. Use an 8px spacing scale,
moderate radii, high contrast, visible keyboard focus, and subtle transitions
that respect reduced motion. Use top navigation and a compact workspace sidebar.
On narrow screens, collapse the sidebar into an accessible navigation control.

| Page | File | Delivery |
|---|---|---|
| Overview | index.html | S4 |
| Loan Assessment | assessment.html | S4 |
| Results | results.html | S4 |
| Decision Stability | stability.html | S5 |
| Evidence & Alternatives | explore.html | S6 evidence, S7 alternatives |
| Decision Report | report.html | S7 |

Use HTML/CSS and vanilla JavaScript with Fetch, event listeners and DOM updates.
S4 completes the first three pages; S5 adds Decision Stability as the fourth
functional page. Preserve shared navigation, tokens, metadata integration and
the established assessment/result and direct-load-empty patterns. Verify mobile layout, keyboard access, stale-result invalidation,
and 422/503/timeout states. Keep fictional demo state scoped to the active
workspace and out of URLs and long-lived storage. Show only functional feature
links. Display measured metrics and authentic API results with disclosures.

## S4 implementation boundary and verification plan

S4 implementation and product-quality review were accepted on November 13,
2026. The owner approved a local S4 commit after final repository, scope, privacy,
test and staging checks. The three S4 HTML pages use
shared CSS/vanilla JavaScript and a local same-origin proxy to the unchanged
S3 FastAPI endpoints. First establish tokens and navigation, then metadata and
the form, then real API result rendering. Keep historical repayment risk,
illustrative policy eligibility and affordability visually separate. Categories
come from metadata; observed numeric support ranges generate warnings rather
than replacing schema validation. Keep missing values distinct from zero.

The proposed structure is `frontend/{index,assessment,results}.html`,
`frontend/assets/css/{tokens,styles}.css`, shared `api.js`, `navigation.js` and
`workspace.js` with a volatile `workspace-worker.js`, plus one script per page
under `frontend/assets/js/`, a local proxy helper under `scripts/`, and focused browser checks under `tests/frontend/`.
That completed S4 boundary excluded later pages. The owner now authorizes only
S5 `stability.html` as specified below; S6–S7 remain inactive. Do not modify the
frozen model or existing S3 assessment contracts.

Verify a fictional browser assessment against a direct local API response,
metadata failure, loading, field validation/422, missing evidence, unfamiliar
categories, WITHHELD, 503, timeout, response/version mismatch, stale edits,
direct-load empty states, keyboard access and narrow-screen navigation. Public
deployment and Kaggle publication are separate later approval gates.

## Multi-page state and privacy plan

Ordinary JavaScript memory is lost during full navigation between these HTML
pages. Do not claim that a module variable preserves an applicant across pages.
The proposed default for manually entered inputs and API results is a volatile
same-origin SharedWorker handoff, isolated by an opaque workspace token. Only
the token may occupy tab-scoped storage; applicant inputs/results stay in
memory. Validate browser support and worker lifetime in S4 before relying on
this transport. If unsupported, terminated, expired or missing, the results
page must show an honest empty state and link to assessment; a direct page load
must never display invented results. Never serialize manual profiles into URLs,
history state, window.name, localStorage, IndexedDB or sessionStorage.

An optional fallback may use sessionStorage for the exact clearly labeled
fictional demo fixture and its genuine API result/version only. Give that
synthetic workspace a 15-minute TTL, clear it on reset, expiry or model-version
change, and clear its stored result on every edit. Any edit that leaves the
approved fixture switches to volatile manual mode and removes the serialized
fixture/result. Session storage can survive reload or browser session restore;
it is not memory-only and must never hold real applicant information. Do not
persist either mode through a service-worker cache. Test that independent
workspaces cannot read one another and that edits invalidate late API results.

## S4 local implementation notes — November 13, 2026

The approved visual identity and three-page scope were accepted at S4 commit
`95d93dc27c7b6e488b242710f8f66db595bc35fd`. These notes preserve the S4 baseline.
Fonts are self-hosted with upstream licenses. The manual-state worker requests extended lifetime and uses active
port ownership to fork copied-tab tokens before reading profiles. Unsupported
or storage-denied browsers retain the real manual result inline on Assessment;
worker loss yields an empty Results page. This documented fallback extends the
planning-only empty-state behavior without adding persistent manual storage.
The Overview demo link uses a nonsensitive fixture-load fragment, never applicant
values. A disabled, POST-only native form prevents data appearing in GET URLs
before scripts initialize. See frontend/README.md and status.md for run/test
instructions and verification boundaries. S6–S7 remain excluded; the separately
approved S5 extension follows.


## S5 Decision Stability extension — November 13, 2026

`stability.html` must feel like the same REVIVE workspace: unchanged five-color
palette, light theme, Instrument fonts, shared sidebar/mobile navigation, spacing,
buttons, visible focus, labels, error summaries and reduced-motion rules. Add
only the real fourth page link; no interactive S6/S7 placeholders.

Lead with the timestamped original assessment and a clearly labeled hypothetical
scenario. Keep loan amount and annual income exact native number inputs; an
explicit obligations selector separates fixed-payment income changes from edited
hypothetical DTI. Explain replacement debt, unchanged bureau/category features,
36 months, 12% nominal reducing-balance APR, excluded fees and illustrative 40%
guideline alongside the comparison. Model risk, policy and affordability remain
separate. Use neutral signed USD/pp changes, no invented risk bands or approval
promises.

Use actual `/assess` responses for scenario outputs. Comparison visuals start at
zero, use a fixed 0–100% historical-risk scale and a common burden scale starting
at zero and large enough for returned values. Provide textual numeric values and
units for every visual; do not imply a smooth response curve or confidence
interval from one measured scenario. Missing/withheld quantities never become
zero or an empty bar that looks like zero risk.

The baseline comes from the existing S4 workspace; scenario controls/results stay
only in lab-page memory and never overwrite its saved assessment. Reset restores
baseline controls; edits, newer requests, expiry, model/baseline changes and exit
invalidate late responses. Refresh resets hypothetical state. Direct loads without
a recoverable baseline show an honest empty state with Assessment/demo links. If
manual cross-page handoff is unsupported, explain the privacy limitation; do not
serialize a manual/scenario profile to recover it. Only the exact labeled S4
fictional fixture may use its existing expiring session fallback. Record actual
verification in status.md and stop for review before any S5 commit.
