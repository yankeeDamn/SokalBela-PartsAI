# Verification

Use Node 24 and Python 3 on PATH. Start with npm ci, then run:

```sh
npm run format:check
npm run lint
npm run typecheck
npm test
npm run build
npx playwright install --with-deps chromium
npm run test:e2e
```

The browser suite starts an HTTP server for the production export. To use a preinstalled compatible browser, set CHROMIUM_PATH to its executable. Hosted CI uses the Chrome included in the Ubuntu 24.04 image. Desktop uses 1366×900 light mode. Phone uses 360×800, touch and dark mode. Both exercise navigable search, filters, inline evidence, empty-state recovery, supplier/demo briefs, file contents and notices. Tests use fictional contact details. A viewport simulation does not certify physical Android hardware.

The unit suite covers environment defaults, invalid origins and mailbox settings, disabled AI, normalized identifiers, multilingual aliases, combined filters and review transitions. Test private-data isolation, SQL policies, imports, idempotent procurement, OCR and performance in their owning phases. Record hosted CI and staging results separately from local checks. No production benchmark has been performed.

## PostgreSQL recovery and search acceptance

Run the server build and the complete Playwright suite against a fresh local PostgreSQL 17 cluster. Use the same development environment as the Verify pilot workflow. Then run `node scripts/release-drill.mjs` with matching PostgreSQL client tools on PATH. CI uses the tools inside its PostgreSQL service container.

The drill accepts a loopback source named `partsai_test` and requires representative order, audit, organization and identification fixtures from the browser suite. It writes a private temporary custom-format dump and restores it into a new, randomly named database in the disposable cluster. It checks every public table's row count and row fingerprints, migration checksums, constraints, indexes and row security policies. It tests access to a restored request with the ordinary application login in two organization contexts. Cluster roles must already exist for this logical recovery procedure. The runner disposes of the entire cluster at the end of CI.

The benchmark runs only in the restored copy. It adds 1,000 fictional published identities across six categories and one withheld draft. A separate production-mode Next process connects as the scoped test login. The harness calls the actual public search HTTP endpoint, warms each case once, rotates request order and records 15 samples for each of nine cases. It checks the returned identities or categories, pagination and absence of results for missing and unpublished identifiers. Timings include HTTP and JSON decoding on loopback. Hosted latency, cold starts, sustained concurrency and provider backup retention require separate measurements.
