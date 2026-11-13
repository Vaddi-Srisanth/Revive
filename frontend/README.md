# REVIVE browser frontend — S4 planned

No frontend application is implemented yet. The authoritative UI specification
is [docs/s4-design.md](../docs/s4-design.md). S4 will use HTML, CSS and vanilla
JavaScript for Overview (`index.html`), Loan Assessment (`assessment.html`) and
Assessment Results (`results.html`), with real Fetch calls to the unchanged
local FastAPI backend through a same-origin development proxy.

The plan includes accessible responsive navigation, clearly labeled fictional
demo inputs, genuine API results and explicit validation, withheld, loading,
unavailable-backend and direct-load-empty states. Manual applicant inputs and
results remain volatile; only approved fictional demo state may use bounded
tab-session storage as specified in the design contract. No application code,
public deployment or S5–S7 functionality is authorized by this closeout.
