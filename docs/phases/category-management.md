# Category management centre

This staging candidate adds /admin/categories/ to the existing platform-admin portal. Select an authorized business workspace before opening it. The existing catalogue, customer and supplier routes are retained.

Migration 010 adds group labels, descriptions and archival metadata to existing categories without changing their IDs. The 22 initial categories are grouped into six component systems. A group is a display label, not a separate selectable part identity. New categories created using the older form default to Other.

## Operations

- Create or edit a category, including its name, group and description.
- Filter by name, group or active/archived status; see linked part, published part and attribute counts.
- Archive only unused categories; restore them if needed.
- Permanently remove only archived, unused categories, with explicit DELETE confirmation.
- Linked parts, technical attributes and unresolved import rows block removal. Unresolved imports also block a name change. Existing import payloads and reviewed parts are never rewritten.
- Public filters and new catalogue inputs exclude archived categories. Database triggers reject new links to archived categories.
- All new mutations require platform-admin authorization and write an audit event.

Reclassification of linked reviewed parts, arbitrary-depth parent trees, category images, and independent group CRUD are intentionally outside this change. Historical external spreadsheets that use a renamed category may require corrected mappings. The existing failed-row correction workflow remains available.

## Staging release gate

Wait for complete CI, review migration 010, and obtain explicit approval for a fresh backup, isolated rehearsal and application on the dedicated staging database. Do not deploy this branch before the migration is applied. The previous staging commit remains the application rollback candidate: migration 010 is additive, but do not use its older UI to mutate categories after archival is enabled. Verify the new management page, permission denial, import and search, and mobile layout against the deployed commit. Do not merge or promote production without separate approval.
