# S4–S8 browser design contract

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
| Evidence & Alternatives | explore.html | S6 evidence preserved; S7 finance-only comparisons |
| Decision Report | report.html | S7 |

Use HTML/CSS and vanilla JavaScript with Fetch, event listeners and DOM updates.
S4 completes the first three pages; accepted S5 adds Decision Stability as the
fourth functional page and accepted S6 adds Evidence Priority as the fifth.
Accepted S7 extends Explore and adds Decision Report as the sixth functional page.
S8 preserves these six pages and the complete visual identity while preparing
production serving and the HOD demonstration; no redesign or seventh page is added.
Preserve shared navigation, tokens, metadata integration and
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
`frontend/assets/css/{tokens,styles}.css`, shared `api-client.js`, `navigation.js` and
`workspace.js` with a volatile `workspace-worker.js`, plus one script per page
under `frontend/assets/js/`, a local proxy helper under `local_execution/`, and focused browser checks under `tests/frontend/`.
That completed S4 boundary excluded later pages. S5 `stability.html` is now
accepted at `ca32624155d825d8604e2107029bf6da5f212b1f`, and S6 at
`92a8e9357a699bd4fe02385f9fe1ee92e6d9e646`. The owner authorizes the S7 Explore/
Report extension below. Do not modify the frozen model or existing S3–S6 contracts.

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
instructions and verification boundaries. These completed S4 notes excluded
later slices; accepted S5 and the separately authorized S6 extensions follow.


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

The baseline comes from the existing S4 workspace; controls remain page-local,
and a genuine comparison may use only the S7 bounded volatile report-section
handoff. It never overwrites the saved assessment or enters durable storage. Reset restores
baseline controls; edits, newer requests, expiry, model/baseline changes and exit
invalidate late responses. Refresh resets hypothetical state. Direct loads without
a recoverable baseline show an honest empty state with Assessment/demo links. If
manual cross-page handoff is unsupported, explain the privacy limitation; do not
serialize a manual/scenario profile to recover it. Only the exact labeled S4
fictional fixture may use its existing expiring session fallback. Record actual
verification in status.md. S5's local commit and owner acceptance are complete;
S6 and S7 are accepted; S7's original implementation gate is preserved below.

## S6 Evidence Priority extension — November 14, 2026

The accepted S6 `explore.html` Evidence Priority uses the same five colors,
Instrument fonts, light surfaces, shared sidebar/mobile navigation, 8px spacing,
buttons, accessible focus and safe DOM rendering. Add only the fifth functional
page link at the S6 checkpoint. S7 extends this page and adds only genuinely
functional finance/report controls as specified below; no fake loan-offer widgets.

Lead with the current original assessment or a clearly unscored valid typed
draft. Explain that evidence readiness is not a prediction, a low/high risk
classification or approval. Display the required-input presence overview with
plain text explaining that presence is not authenticity, accuracy or model
support. Keep original risk, evidence readiness, finance availability and
illustrative policy meanings distinct.

Use ordered actionable cards, with stable one-based rank, field/issue, text
priority, reason, affected outputs/effects, finding source and a correction link
to the corresponding Assessment control. The method is the explicit server-side
`decision-impact-policy-v1`, not ML importance or quantified value of information.
Do not add decorative impact meters, invented percentages or causal explanations.
Blocking finance/risk findings, support/policy review and optional preprocessing
notes must be visually distinguishable without relying only on color.

Complete evidence has a genuine no-finding state with no invented requests.
Incomplete finance, risk WITHHELD, unsupported category/range and informational
notes retain their backend meanings. No evidence is treated as zero risk or
promised approval. Invalid typed/contradictory input stays a correction state;
do not silently convert it to null and display a successful rank. Loading,
timeout/network/unavailable/malformed/version failures need clear feedback,
focus/announcements and retry/correction paths. No recoverable input yields an
honest direct-load empty state, with Assessment and fictional-demo navigation.

Keep the original unchanged. S6 originally kept rankings page-local; S7 may
hand off a genuine current response through the bounded volatile section store
for reporting, without durable profile/rank storage. Refresh recomputes only
recoverable current inputs. Preserve volatile manual data and the exact-fictional
15-minute session fallback; do not broaden durable storage for draft or ranking
recovery. Reset, expiry, replaced inputs, newer work, context change and navigation
invalidate old responses. Verify actual desktop/mobile renderings, keyboard and
safe returned-text behavior. S6's local commit is accepted; S7 preserves these
rules and stops for its own owner review before committing.

## S7 finance comparisons and printable report — November 14, 2026

Extend Explore as Evidence & Alternatives, preserving S6 cards and adding clear
section links. Add `report.html` as a sixth native REVIVE page. Keep the exact
approved light theme, five-color palette, Instrument typography, shared navigation,
spacing, buttons and focus/announcement patterns. No framework migration, fake
charts, decorative disabled interactions or unrelated visual redesign.

Require an explicit positive minimum borrowing need before requesting smaller
amount comparisons. Explain deterministic supported amounts, the original request
and the reduced-financing tradeoff. Show the original and actual alternative EMI,
cost, existing debt, burden, illustrative policy and signed differences in readable
USD/month and percentage-point units. Keep the 36-month/12% nominal reducing-
balance/fees-excluded/40% illustrative assumptions in view. The rate is not a
lender quotation and no row is an optimal or bank-approved offer.

This S7 design is finance-only for candidates. State alternative historical risk
not computed; preserve original risk or genuine S5 sensitivity separately.
Partial EMI-only/null-burden comparisons, unsupported cautions and no-valid-
smaller-amount outcomes must be explicit. Invalid need/input, loading, timeout,
offline/malformed/version error and retry controls follow existing patterns and
never manufacture a comparison or allow stale values to appear current.

The report reads like a careful fictional assessment record, with original input,
date/model, actual risk or WITHHELD, policy reasons, finance, S6 evidence and any
genuinely available current sensitivity/alternative sections. Identify source
dates/context and missing, stale, lost or unavailable sections. Retain historical
US funded/resolved 36-month, noncausal and demo-only limitations. Do not invent
analysis, audit certification, real-person identity or approval language.
Previously verified offline output keeps an explicit original date/status and
must not be claimed as freshly checked.

Provide a visible accessible Print / Save as PDF action using browser printing.
The print stylesheet removes navigation/buttons, preserves text/financial and
evidence tables/section-availability messages, and uses suitable page breaks and
legible contrast/margins. Verify the actual print action and preview with current
fictional data; no new PDF library, external transmission or report database.

Full navigation can use only a bounded RAM section handoff for the latest genuine
evidence, sensitivity and alternatives, each at most 64KiB, bound to current
original/draft identity, model/policy, source timestamp, the existing 15-minute
lease and section freshness. Source changes, reset, expiry or version mismatch
invalidate sections and late writes; printing rechecks original identity/expiry.
No new section, hypothetical profile or report is serialized into durable browser
storage, URLs or the exact-fictional original-workflow fallback. Unsupported or
lost worker state gives honest missing sections. Verify safe text, keyboard,
desktop/mobile and report/print output. The S7 checkpoint required owner review
before committing; S8/public publication/deployment remain separate gates.
S7 is now accepted at
`de8d13e81d6e063365f7470a91dcc2e2e477d2d5`; S8 prepares local readiness only.
