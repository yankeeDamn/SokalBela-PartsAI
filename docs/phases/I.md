# I · Staging acceptance gate (not passed)

This gate blocks production promotion. CI uses a disposable PostgreSQL instance
and is not a substitute for acceptance on an independent hosted staging system.

- Confirm the integration PR and all checks are green; preserve the public-only
  static export.
- Obtain owner approval for the dedicated SokalBela Parts AI Staging database
  and server-capable deployment. Record the exact target and migration digest.
- Rehearse migrations on a disposable database; test backup and restore and
  provision a non-owner runtime role. Never reuse another application's database.
- Configure HTTPS origin, independent auth secret, database connection and
  optional SMTP credentials through provider settings, not Git or chat.
- Verify sign-up, login, logout, session revocation, organization switching and
  denied cross-tenant actions with distinct accounts.
- Verify CSV/XLSX draft import, image rights and independent approvals, published
  search and comparison, supplier verification, private stock, quotation totals,
  concurrent award idempotency, order delivery and explicit physical receipt.
- Verify studio assignment, independent review, rights-filtered export and audit
  events. Confirm no restricted or unapproved data appears publicly.
- Verify capture, recognition, install and offline behavior on real mobile and
  desktop browsers. Benchmark at least 1,000 authorized or synthetic records.
- Record actual commit, environment, dates, test outcomes, restore results and
  unresolved defects before asking for a production release decision.

No external database migrations, staging deployments, production deployments or
real catalogue publication have been performed as part of this gate document.
Go-GarageDesk integration and advanced AI remain separate approval gates.
