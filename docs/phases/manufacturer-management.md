# Manufacturer and Brand Management Centre

Phase C adds /admin/manufacturers/ to the protected Super Admin portal. It uses the existing session, organization membership, platform-admin permission and audited workspace API.

- Search manufacturers, brands and vehicle models; filter by status or manufacturer, and page through the results.
- Create and edit unused master identities, associate brands and vehicle models with an active manufacturer, and view associated records and part counts.
- Archive and restore master identities; no delete operation exists.
- View model variants and add Indian-market variants using the existing authorized-source workflow.
- Manufacturers with any linked parts, brands, vehicle models or pending/failed import rows cannot be renamed or archived. Models with variants or claims cannot be renamed, reassigned or archived. Archived children still count as references. Linked identity corrections require a separate reviewed workflow; this release does not automate them.
- Migration 011 preserves IDs and adds reversible archival metadata, case-insensitive uniqueness and guarded references. Preflight case-fold collisions before applying; do not automatically merge records.
- Active selectors and catalogue imports exclude archived manufacturers and models. Existing reviewed publication safeguards are unchanged.
- Brand names are master metadata, not new claims about part fitment. Existing part records reference a manufacturer, not a brand; no brand-to-part counts are fabricated.
- Search pagination is client-side; server-side pagination for large master datasets is a later scale improvement.

## Release gate

Require complete CI and review, fresh staging backup, isolated migration 011 rehearsal and explicit authorization before applying it to the existing independent staging database. Do not deploy this branch before migration 011. Preserve the previous application commit as rollback candidate. Verify the admin mobile screen, permission denial, archived selections, import and reviewed catalogue regression after deployment. No production promotion, data deletion, paid services or PR merge without separate authorization.
