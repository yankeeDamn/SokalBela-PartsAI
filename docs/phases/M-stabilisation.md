# Phase M — Stabilisation acceptance (initial audit)

Scope: existing services only. No new features, paid dependencies, production
release, schema changes or live test records.

## Baseline evidence

- GitHub PR 52 head `5cd1c47`, Verify pilot run 48158444613: success,
  including formatting, lint, types, unit tests, migration replay, build,
  database-backed E2E, restore drill and disposable search benchmark.
- Render staging reports commit `5cd1c47` live on
  `codex/epc5-safe-draft-controls`; manual deployment, free plan.
- Neon staging read-only check: 49 parts (32 published), one released
  assembly, three verified suppliers, zero listings, RFQs or orders;
  migration 016 is registered.
- No errors returned by the limited Render error-log query. This is not
  proof of an error-free service.
- Direct hosted HTTP probe could not resolve the hostname from the
  execution environment. Authenticated staging sessions and physical
  device tests were not performed.

## Acceptance matrix

Passed means the indicated baseline check passed, not that every live
customer workflow is certified. Partially working means automated evidence
exists but practical validation is outstanding. Blocked means an essential
test prerequisite is unavailable. No confirmed functional failure is claimed
without reproduction.

| Existing service                       | Initial status    | Evidence / outstanding validation                                                                     |
| -------------------------------------- | ----------------- | ----------------------------------------------------------------------------------------------------- |
| Build, types, migrations               | Passed            | Baseline CI and migration 016 ledger                                                                  |
| Authentication and RBAC                | Partially working | Baseline CI; live sign-in and role-by-role checks pending                                             |
| Tenant isolation                       | Partially working | Baseline tenancy and procurement E2E; staging acceptance pending                                      |
| Customer and admin navigation          | Partially working | Baseline account-navigation tests; live usability pending                                             |
| Part search and comparison             | Partially working | Baseline discovery and search drill; hosted accuracy and latency pending                              |
| Camera, OCR and barcode                | Partially working | Manual capture workflow covered; physical camera, real markings and device barcode support unverified |
| Master data and part review            | Partially working | Baseline category, manufacturer, parts and evidence tests; actual data review pending                 |
| CSV and XLSX import                    | Partially working | Existing import validation; authorized files need practical checks                                    |
| PDF digitisation                       | Partially working | Existing extraction tests; real table layouts and OCR accuracy pending                                |
| EPC mapping, cropping, publish         | Partially working | Baseline EPC tests; actual diagram accuracy pending                                                   |
| EPC archive, restore, delete           | Partially working | Baseline deletion E2E and migration 016; no live catalogue deleted                                    |
| Supplier directory                     | Partially working | Baseline supplier tests; three verified businesses, no stock listings                                 |
| Stock, RFQs, quotes and orders         | Blocked           | Baseline disposable procurement E2E passed; live stock and transactions absent                        |
| Commercial enquiries and image library | Partially working | Baseline commercial and evidence coverage; live role acceptance pending                               |
| Hosted performance and mobile          | Blocked           | No direct HTTP/browser probe; physical device and warm/cold latency pending                           |

## Initial repair increment

- Reuse the published-part picker for supplier stock instead of requiring
  an internal UUID. Keep the existing listing endpoint.
- Display INR and percentages on supplier stock and quotation forms.
  Convert exact decimal input to integer paise or basis points before
  submission. Existing API payloads and server validation are unchanged.
- Clarify part number, source and permission fields without inventing data.
- Guard repeated form submissions and provide readable non-JSON errors.
- Group EPC exact-number candidates once per assembly without changing
  ambiguity or publication rules.
- Add conversion unit tests and a browser regression for supplier stock
  entry against the disposable CI database. New CI is required.

## Staging acceptance gate

1. CI for the repair branch must pass. Do not promote to production.
2. Verify the exact deployment commit and public page availability.
3. Use authorized existing customer, supplier and admin accounts. Verify
   permissions, navigation, login and logout.
4. Use an authorized catalogue: compare extracted identities to the
   source; check every published hotspot and crop. Record unmatched rows,
   rejected suggestions and correction effort. Do not assume fitment.
5. Confirm archive/restore, then test deletion only on an explicitly
   approved disposable catalogue. Preserve existing master parts.
6. Use genuine authorized stock information for the supplier and procurement
   pilot; verify quote totals, order lifecycle and cross-tenant denial.
7. Measure hosted warm and cold search latency separately and test the
   actual Android camera, barcode support and responsive layouts.
8. Record actual outcomes and defects; block release for critical failures.

This is the first audit and repair increment, not complete Phase M sign-off.
