# Phase O production-readiness review

Baseline for this review is `67920c9` on `codex/phase-m-stabilisation`. Each change targets that branch. The test database is disposable. Run hosted acceptance against the staging candidate before scheduling a production release.

## Security review

| Surface                       | Finding or control                                                                                                                                                            | Verification                                                                                                                           |
| ----------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| Locked dependencies           | npm audit returned zero known advisories on 11 December 2026.                                                                                                                 | Repeat against the release lockfile.                                                                                                   |
| Media and EPC uploads         | Reading an upload held a connection from the five-connection database pool. Media conversion also held the edit lock. PR 54 separates intake from the final authorized write. | Check the origin, byte and pixel limits, editable state, permissions and quota. Concurrent saves must serialize the final quota check. |
| Publication                   | Two release paths converted arbitrary JSON values to permission text. PR 59 passes the original value to the shared string validator.                                         | Reject invalid types. Accept an eligible record with documented display permission and explicit confirmation.                          |
| Session and tenant access     | Private operations resolve the server session and check membership. Tenant operations set the database actor and organization inside a transaction.                           | Run account, tenancy, supplier, procurement and media regressions with separate users and organizations.                               |
| Public catalogue and evidence | Details use published identities and reviewed claims. Alternatives also require a published target.                                                                           | Verify that private sources, unapproved claims and suspended targets stay out of public responses.                                     |
| Imports and exports           | Importers check document size and supported formats. Dataset export rechecks approval and rights and records an audit event.                                                  | Run digitisation, evidence and EPC regressions. Verify restore on a disposable database.                                               |

## Acceptance by workflow

- From an EPC release blocker, open the same assembly's draft candidates or verification queue. Confirm marker suggestions against the source and release only with rights and review recorded.
- On a part detail and comparison page, check the approved OEM reference and its public source. Check technical specifications and fitment separately. In master data, select the correct manufacturer and vehicle model.
- On a narrow screen, scan or upload a marking with active search filters. For a photo with multiple barcode values, select one and confirm the search. Open a published component, use its share action, and confirm the recipient sees the selected public part.
- From the supplier directory, clear a region while retaining the selected part. Enter onboarding or the supplier portal. From the supplier's own invitations and orders, verify the corresponding procurement workspace opens.
- Run format, lint, TypeScript, unit tests, both builds, database migrations twice, desktop and Android-sized E2E, the restore rehearsal and published-search benchmark. Record hosted guest and authenticated results separately.

Physical camera permission, optical recognition quality on real labels, the mobile share sheet and existing-account access require a hosted device check. Record the staging commit and the device used. No production release is implied by a passing CI run.
