# SokalBela Parts AI

Every Part. Every Machine. One Intelligence Network.

Independent discovery and procurement software for Indian heavy commercial vehicles. Phase A delivers a working public pilot. Search six clearly fictional components by reference, name or multilingual alias, filter by family, view evidence-collection prompts and prepare supplier or demo enquiry briefs. The site includes an original bearing illustration and blank CSV/XLSX collection templates. A confirmed public mailbox is optional.

## Run locally

Use Node 24, npm and Python 3 (static preview and browser tests).

```sh
npm ci
npm run dev
```

Open http://localhost:3000. With no env file the application runs in development mode. Optional variables are listed in .env.example. To test the built site, run npm run build followed by npm start.

## Project map

| Files                                     | Purpose                                                                  |
| ----------------------------------------- | ------------------------------------------------------------------------ |
| src/app, src/components                   | Public landing, catalogue interaction, enquiry drafts, privacy and terms |
| src/modules/search, src/modules/catalogue | Sample matching and the review state machine                             |
| src/lib/env.ts, next.config.ts            | Environment gate and static export                                       |
| public/media, public/templates            | Original illustrative artwork and blank collection files                 |
| tests/e2e, src/lib/env.test.ts            | Browser and unit regression checks                                       |
| .github/workflows/ci.yml                  | Read-only verification, with no deployment step                          |

## Project documents

- [Product vision](docs/PRODUCT_VISION.md) and [phase gates](docs/ROADMAP.md)
- [Architecture and dependencies](docs/ARCHITECTURE.md), [database relationships](docs/DATABASE_SCHEMA.md) and [API contracts](docs/API_CONTRACTS.md)
- [Security](docs/SECURITY_MODEL.md), [data governance](docs/DATA_GOVERNANCE.md), [verification](docs/VERIFICATION_WORKFLOW.md) and [catalogue imports](docs/CATALOGUE_IMPORT.md)
- [Deployment configuration](docs/DEPLOYMENT.md), [testing](docs/TESTING.md) and [release checklist](docs/RELEASE_CHECKLIST.md)
- [Future Go-GarageDesk integration](docs/GO_GARAGEDESK_INTEGRATION.md)

Authentication, separate Neon provisioning, live catalogue imports, RFQs, order handling, OCR and enterprise endpoints belong to later phases. No real supplier, workshop, OEM reference, fitment or stock claim is seeded.

## Direct dependency licenses

MIT applies to Next.js, React, React DOM, Zod, Tailwind CSS and its Turbopack loader, the Node and React type packages, ESLint, eslint-config-next, Prettier and Vitest. TypeScript and Playwright Test use Apache-2.0. Versions and package license metadata are recorded in package-lock.json. The illustration was rendered for this project from original procedural geometry; it depicts a generic component and carries no manufacturer marks.
