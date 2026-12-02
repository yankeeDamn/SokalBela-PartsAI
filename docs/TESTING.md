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
