# AI usage disclosure

AI assistance was used to scaffold the project structure, draft API/controller and React UI code, and prepare documentation. The generated implementation was reviewed against the assignment requirements and should be built and tested locally before submission.

Potential AI-generated issues identified for verification: the assignment asks for HTTP 422 on overpayment while the initial generic business-conflict handler returns 409; the selected cashier branch needs to be explicitly passed to payment creation if collection must be attributed to the branch where the cashier receives cash; and per-course rounded discount allocations may require a rounding adjustment to reconcile exactly with the total discount. These items are documented in DECISIONS.md and should be resolved and covered by tests before submission.
