# REVIVE SDC-I final review

December 7–8, 2026

REVIVE is an educational loan review workspace for a **Credit Risk Evaluator**. The evaluator reviews a fictional case, checks its evidence, interprets historical charge-off risk, and considers payment affordability and hypothetical alternatives. Students develop and demonstrate the project. Faculty evaluate the implementation and its claims.

## Launch and preflight

On the Windows presentation computer, run this from the repository root after preparing the trusted model bundle and the local MySQL environment according to the [README](../README.md) and [Review Records guide](REVIEW_RECORDS.md).

```powershell
powershell -NoProfile -File .\local_execution\run_demo.ps1
```

Keep the launcher running. Open [Overview](http://127.0.0.1:8000/) and confirm [readiness](http://127.0.0.1:8000/readyz) before presenting. Open [local Review Records](http://127.0.0.1:8001/review-records.html) and enter the bearer token privately using the procedure in the Review Records guide. Select **Load records** before sharing your screen. Use the local app for the live demonstration so it can run independently of ngrok.

## Architecture

- HTML, CSS, and JavaScript call the main FastAPI app on port 8000. It validates inputs, uses the trusted calibrated Logistic Regression Joblib artifact for risk, and calculates affordability in Python. The browser holds the assessment and builds the Decision Report from current verified workspace state.
- The local Review Records page calls a separate bearer-authenticated FastAPI service on port 8001. Pydantic validates requests. SQLAlchemy Core issues parameterized queries through MySQL Connector/Python to MySQL on loopback port 3307. InnoDB persists rows in `revive_reviews.review_records`.
- The ngrok endpoint serves the main app and a Review Records overview. The functional review service and MySQL are local only.

## Live walkthrough

1. Open Overview and introduce the Credit Risk Evaluator. In Loan Assessment, select **Load fictional demo** to load canonical Applicant A.
2. Explain that the form captures fictional loan, income, debt, and credit evidence. Unknown facts stay blank. Run assessment and distinguish the historical risk estimate (**15.54%**, API value `0.1553717735807111`) from the estimated payment and illustrative policy. A policy PASS gives no approval.
3. Open Evidence Priority to discuss which facts to verify. Compare one hypothetical change in Stability, then evaluate any available Responsible Alternatives by financing amount, monthly burden, and total cost. Describe sensitivity and tradeoffs without promising an improvement.
4. Open the authenticated local Review Records page. Create a disposable row labelled **REVIVE-DEMO-A** with a note such as “Confirm which evidence needs follow-up.” Select **View** to read it. Edit the note and change status from **Open** to **In review**. Reload, authenticate again privately, and retrieve the same row. Delete only the disposable row you created and confirm it disappears.
5. Return to the original workspace and open **Decision Report**. Show the current assessment and any available analysis, then open print preview. The manual label provides continuity during the demo. The MySQL row stores the label, notes, status, UUID, and timestamps. The original assessment and report are generated from temporary workspace state.

## Innovation and limits

REVIVE gives the evaluator several answers from one fictional case: calibrated historical risk, missing evidence, explicit affordability, hypothetical sensitivity, and financing tradeoffs. Persistent reviewer notes let the evaluator record what should happen next. The model was evaluated on historical funded and resolved U.S. LendingClub loans with a 36-month term. It has no established validity for rejected applicants, current portfolios, Indian credit decisions, or production loan approvals.

## Faculty questions

1. **Who operates REVIVE?** A Credit Risk Evaluator reviewing a fictional application.
2. **What does FastAPI do?** It serves the frontend and validates and handles API requests. A second FastAPI app handles local CRUD.
3. **What is MySQL used for?** Durable storage of fictional review records.
4. **What is SQL?** A language for defining and querying relational data.
5. **What does SQLAlchemy Core do?** It builds parameterized statements and manages connections and transactions.
6. **What is CRUD?** Create, read, update, and delete a review record.
7. **What is the schema?** One InnoDB table with the UUID, label, notes, status, and two timestamps.
8. **What is the primary key?** The generated UUID stored in `id`.
9. **What protects local records?** Loopback binding, per-request bearer authentication, and local host and origin checks.
10. **What is the model?** A calibrated Logistic Regression pipeline loaded from a trusted Joblib artifact.
11. **What does calibration do?** It adjusts model scores so predicted probabilities better reflect observed frequencies in the calibration setting.
12. **What does 15.54% mean?** The model's historical charge-off estimate for Applicant A. Accuracy is a separate model-level measurement.
13. **What is affordability?** A calculation of the projected payment and combined monthly obligations under stated assumptions.
14. **What does Evidence Priority do?** It identifies evidence to verify and why the evaluator should check it.
15. **What does Stability show?** The sensitivity of outputs to a hypothetical change against the original assessment.
16. **What do alternatives show?** Illustrative financing tradeoffs, with the possibility that no feasible option is available.
17. **What survives a browser restart?** The MySQL review row. Reopening it retrieves the saved notes and workflow information.
18. **Can the report restore an old assessment?** The Decision Report summarizes the current verified workspace.
19. **What is distinctive about the project?** It integrates several different review questions and gives the evaluator a place to document observations.
20. **Would you use it for real approvals?** The model and workflow have educational scope. Actual lending requires separate validation and decision governance.
21. **Does closing a review mean approval?** `CLOSED` describes completion of the review task.
22. **How do the two apps share a case?** The evaluator copies the fictional demo label manually. The services operate independently.

## Corrections for the existing Word viva guides

Use these answers in the common question bank and individual guides wherever older answers describe MySQL as future work or name a different primary operator.

- [Common viva questions](../viva_preparation/REVIVE_Viva_Questions.docx)
- [Mahathi](../viva_preparation/REVIVE_Mahathi_Viva_Preparation.docx)
- [Mahija](../viva_preparation/REVIVE_Mahija_Viva_Preparation.docx)
- [Sipivistha](../viva_preparation/REVIVE_Sipivistha_Viva_Preparation.docx)
- [Srisanth](../viva_preparation/REVIVE_Srisanth_Viva_Preparation.docx)

> REVIVE implements authenticated local MySQL CRUD for fictional review labels, notes, workflow status, UUIDs, and timestamps. The Credit Risk Evaluator enters the scenario label and observations manually. The calculation workspace and Decision Report are temporary. The public site provides an informational overview of Review Records.

> Kaggle model distribution and live inference are separate. The local inference service uses the trusted Joblib bundle. The optional public tunnel serves inference and the public overview, while the authenticated CRUD service stays on loopback.
