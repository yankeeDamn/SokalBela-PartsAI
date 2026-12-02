# Security model

Phase A publishes static pages and fictional catalogue records. Search and form fields stay in browser memory. Downloading a brief writes to the visitor's device; composing email hands the fields to their chosen email app. The public contact email is a build-time setting. Never put secrets in NEXT_PUBLIC variables or static assets.

For B, resolve a secure, expiring HttpOnly session and active membership server-side for every private operation. Require origin/CSRF checks on mutations, rate limits, parameterized queries and a transaction-local tenant setting on pooled connections. Evaluate membership and permission inside data access. Return the same unavailable result for missing or inaccessible private objects. Private responses use no-store. Scope support access; analyst views use aggregates; reviewers see only assigned evidence.

Supplier invitation, quote, price and order reads must check both actor and owning organization; buyers may compare only their RFQ's submitted quotes. Deny uninvited suppliers. Protect uploads with size/type validation, quarantine, generated object keys and short-lived authorized reads. Never fetch a submitted URL automatically. Keep private payloads out of logs. Append and protect sensitive audit events. Document retention periods with the owner, review deletion requests, and verify backup restoration before real onboarding.

Authenticated workspace access uses server-side sessions, validated membership and transaction-local actor and organization context. The migration owner must never serve web traffic. Workspace responses use no-store. Browser writes require the configured origin and bounded JSON bodies.
