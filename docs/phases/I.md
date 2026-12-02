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

## Recovery and search evidence · 3 December 2026 (India)

At the start of this verification, main contained the Phase A public build. The Phase H branch at `e4d9a357` was live on the independent Render staging service. The foundation branch at `1644b86c` had passed GitHub CI.

A clean local run on the foundation code passed formatting, lint, TypeScript, all 14 unit tests and the server build. Playwright passed 22 tests and explicitly skipped six second-project repetitions. These browser runs cover registration, organization isolation, reviewed imports, private supplier quotations, concurrent acceptance, physical receipt recording and dashboard role visibility using disposable identities. A dependency audit of the runtime dependency tree reported zero advisories at the time of the run.

A PostgreSQL 17.12 custom-format dump restored successfully to an empty database in the disposable cluster. All 36 public tables matched by count and fingerprint. The restored database matched all 67 indexes, 134 constraints and 31 row policies. A scoped application login could read its organization's test identification request, and switching scope to a different test organization hid it.

The full HTTP search benchmark returned the expected results for all nine cases. Across 135 measured requests against 1,000 fictional published components and one withheld draft, local p50 was 10.0 ms and p95 was 13.3 ms. Results vary by runner. Each CI run prints its own per-query distribution. The test datasets exist only in ephemeral local or CI clusters.

Hosted privileged workflows, provider-specific recovery and real-device camera, barcode and installation checks remain release gates. Record the deployed commit with each hosted result. See [release issue 12](https://github.com/yankeeDamn/SokalBela-PartsAI/issues/12).
