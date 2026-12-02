# Phase A release record

Scope: independent public foundation, based on the existing scaffold at 35e819c, reviewed as a feature-branch change. Repository target is the owner's linked SokalBela-PartsAI spelling. The live commercial MVP gate is still open.

| Check                          | Local evidence on 2 December 2026                                                                                                                                          |
| ------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Clean dependency installation  | npm ci completed. Node 24.22.3; locked Next 16.4.6 and React 19.3.0.                                                                                                       |
| Format, lint and strict types  | Prettier check, ESLint and TypeScript completed successfully.                                                                                                              |
| Domain and configuration tests | 13 Vitest tests passed.                                                                                                                                                    |
| Production export              | npm run build passed with staging configuration, both pilot routes and both notices.                                                                                       |
| Browser acceptance             | 10 Playwright cases passed across desktop/light and phone-sized/dark Chromium. Covered sample search, zero-result recovery, enquiry downloads, notices and both templates. |
| Collection workbook            | Reopened the XLSX and checked headers against CSV plus the text format for original part numbers.                                                                          |
| Runtime dependencies           | npm audit --omit=dev reported zero known advisories at execution time.                                                                                                     |
| Data and cost                  | No database project, tables, migrations or production changes. No paid services configured.                                                                                |

The local system browser launcher lacked its executable and the Playwright browser CDN returned HTTP 403. Browser checks used a separately installed headless Chromium 158 executable with CHROMIUM_PATH. CI uses Chrome from the GitHub-hosted Ubuntu 24.04 runner image. Check the PR's own Actions run for hosted evidence.

## Release limits

- Direct contact requires an owner-confirmed public mailbox; visitors can already prepare and download an enquiry. The site does not receive or retain enquiries.
- The catalogue has six fictional demonstration records. Production-grade search, permissions, real OEM data, stock and orders are unimplemented.
- Phase B requires a dedicated database project and a server-capable hosting adapter. Staging deployment, full authentication/RBAC, real-device Android, restore drills and the 1,000-record benchmark have not been verified.
- The inherited ESLint 9 dependency is deprecated upstream; verify React plugin peer support before a major upgrade.
- Hosting provider acceptance, production release, commercial plans and future Go-GarageDesk integration require their respective later gates.
