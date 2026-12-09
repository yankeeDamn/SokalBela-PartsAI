# Phase M.4 — Real-world pilot acceptance

Audit baseline: deployed staging commit `06018df`, PR 53, CI run 48351685417. No production or staging data writes performed. This is a partial acceptance report, not commercial release approval.

## Verified baseline

- Render deployment dep-dccounrm8hqs73br4t1g is live.
- All CI steps passed: 45 unit tests, 38 browser tests passed, 14 skipped. Source inspection shows desktop-only guards avoid repeating database workflows in the mobile project. Skipped tests are not mobile passes.
- Disposable restore matched 38 tables, 77 indexes, 158 constraints and 38 policies, plus data fingerprints and migration checksums.
- Search benchmark: 1,000 synthetic published records in disposable CI, 135 HTTP responses, p50 6.4 ms and p95 8.9 ms. Not hosted latency.
- Neon read-only audit: 49 parts, 32 published, 3 verified suppliers, 1 released assembly, no stock listings, RFQs or purchase orders.
- RLS enabled on parts, assembly, media, identification, listing, RFQ, quotation and order tables. This is a configuration check, not proof of every runtime permission. Organizations uses separate access controls.
- Migration 016 registered. Limited Render error query returned no logs.

## Feature-wise acceptance

Passed refers to the named check and environment only.

- **Passed:** format, lint, types, unit tests, migration replay, builds, disposable recovery and benchmark.
- **Partially working:** authentication, role navigation, RBAC and tenant isolation; disposable tests passed, live role acceptance not performed.
- **Partially working:** manufacturer/category/master-part management, CSV/XLSX and PDF digitisation; baseline browser coverage, real import and source comparison outstanding.
- **Partially working:** EPC marker edits, draft resume, exact matching, optional crops, public projection, archive/restore/delete; disposable tests passed, real hotspot/crop identities not certified.
- **Failed:** independent-review evidence completeness for current published parts. All 32 have a review date and permission reference but no assigned reviewer; no review rows exist. A subsequent read-only audit confirmed all 32 have an admin-direct-publish audit event, consistent with the explicitly approved direct identity publication path. This is not unexplained corruption or proof of independent verification. No records altered or withdrawn.
- **Partially working:** public search, comparison, camera/OCR/barcode, supplier directory, public layout, image library, data studio, independent claims, enquiries and PWA; automated coverage exists, practical device and live user validation outstanding.
- **Blocked:** real supplier stock, quotation, award and order journey. Disposable procurement regression passed; genuine stock and transactions absent. Do not create artificial business records on staging.
- **Blocked:** hosted latency and authenticated browser testing. Direct hostname resolution failed in the local execution environment.
- **Blocked:** physical camera/barcode and image-processing timing on the actual device. Added disposable timing instrumentation; new run required. No timing claim yet.

## Catalogue audit

The existing released 13T axle has 52 entries, 30 public links, 5 stored crop regions, 2 blank part numbers and 2 unknown quantities. Its stored image is 541,438 bytes. These are counts, not measured visual correctness. The original matching 13T manufacturer source was not located.

A separate user-supplied two-page 18T mechanical suspension PDF was inspected privately in the Library. No source file, artwork or part numbers copied to the repository or uploaded. The table has 32 numbered entries. A dry-run of the current separator/quantity rules on the extracted Library text accepted 28 candidate rows; three have a remarks column and one has a wrapped description. This is text-rule screening, not a browser/PDF.js extraction accuracy measurement. Two distinct references share a printed part number and require technical review. Repeated illustration labels require checking all occurrences; do not guess a single correct point. Public display rights have not been established for this source.

## Repair and next gates

- Clear stale extracted text when the selected PDF table page changes. Prevent importing rows from the previous page under the new page choice.
- Add a disposable browser regression for page switching, local extraction timing, and timing of existing HD image upload/processing.
- Require new CI success before staging deploy. No database migration.
- Resolve independent-review evidence using authorized reviewers and existing verification workflow; do not backfill invented evidence.
- Perform private source-to-row and marker/crop comparisons before release, including remarks, repeated labels and conflicting printed references.
- Use genuine supplier stock to exercise RFQ, quotation, GST and order lifecycle. Record actual outcomes, device timings and failures.
- Do not sign off Phase M.4 until these gaps are resolved.

## Verification and supplier readiness increment

- Existing parts inventory now distinguishes published identities with and without independent review recorded. The filter follows the public identity status semantics; it is not a new verification decision.
- Supplier pages distinguish a verified profile from actual stock. Existing stock entry and quotation permissions are unchanged.
- No genuine supplier listings or independent reviews were created. Real acceptance still requires authorized source evidence and actual supplier data.
