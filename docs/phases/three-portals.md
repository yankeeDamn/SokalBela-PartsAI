# Three-portal staging acceptance

The customer website is at `/`. Suppliers sign in at `/supplier/` and platform administrators at `/admin/`. Both use the existing account and session service. A workspace owner who needs commercial help can use `/services/` to request a private proposal. Quoted INR amounts are offers. The pilot does not collect payments.

For an authorized catalogue, open **Import a catalogue** in the supplier or admin portal, choose the source format, confirm the rows, and open the draft processing queue. Existing independent review still governs publication.

## Verify a staging candidate

1. Match the live commit in the independent Render service to the candidate PR head. Confirm migrations 008 and 009 in the dedicated staging database before checking exact-part supplier lookups or service proposals.
2. Run `node scripts/staging-portals.mjs` for the public and signed-out routes. To verify privileged pages, use `node scripts/staging-portals.mjs --authenticated` with local Playwright session files `STAGING_ADMIN_STATE` and `STAGING_SUPPLIER_OWNER_STATE`, plus their corresponding `STAGING_ADMIN_ORG` and `STAGING_SUPPLIER_OWNER_ORG` IDs. Use a supplier owner without a platform grant. Keep the session files outside the repository. The script makes GET requests to the fixed staging origin.
3. On an Android phone, open **Identify with a photo**, allow camera access, capture a readable marking, confirm the text and open a matching published part. Verify the directory shows eligible sellers for that part. Real listings need an authorized, published identity and independently verified supplier stock.
4. Check a service request and response using designated staging accounts. Verify the requesting owner can see the private fee and terms and another organization cannot. The database-backed CI suite also exercises this workflow, PDF imports and procurement on disposable records.

Record the tested commit and the actual results in release gate #12. A run against the earlier staging build cannot certify this candidate.
