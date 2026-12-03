# SokalBela Parts AI

Every Part. Every Machine. One Intelligence Network.

Independent discovery and procurement software for Indian heavy commercial vehicles. Phase A delivers a working public pilot. Search six clearly fictional components by reference, name or multilingual alias, filter by family, view evidence-collection prompts and prepare supplier or demo enquiry briefs. The site includes an original bearing illustration and blank CSV/XLSX collection templates. A confirmed public mailbox is optional.

## Using the workshop pilot

This default branch contains the Phase A public demonstration. The independent staging service runs the database-backed pilot. Sign in there, select your organization, and use the appropriate screen below. The release issue records which commit is deployed and which checks remain open. [Staging workspace](https://sokalbela-parts-ai-staging.onrender.com/workspace/) · [Release gate](https://github.com/yankeeDamn/SokalBela-PartsAI/issues/12)

| What you have                                              | Where to start                                                                                                      | What happens                                                                                                                     |
| ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| A CSV or Excel parts list                                  | [Catalogue drafts and imports](https://sokalbela-parts-ai-staging.onrender.com/operations/?section=imports#imports) | Select the file, map columns, preview and queue draft rows. Use **Process next 20 rows** to see drafts and row errors.           |
| An authorized catalogue PDF, page scan or part-label photo | [Catalogue Digitisation Studio](https://sokalbela-parts-ai-staging.onrender.com/foundation/#digitisation)           | Choose a page, review the text or OCR, and confirm the markings, source and permission before queuing a draft.                   |
| A published reference or component name                    | [Published parts search](https://sokalbela-parts-ai-staging.onrender.com/discover/)                                 | Open a matching identity and inspect its reviewed evidence. You can share the product URL.                                       |
| A supply enquiry                                           | [Supplier directory](https://sokalbela-parts-ai-staging.onrender.com/suppliers/)                                    | Look for a verified supplier listing. Signed-in buyers can request and compare private quotations in **Catalogue and sourcing**. |

Catalogue contributors need a supplier owner/inventory membership or a platform catalogue grant. A platform catalogue administrator can register a missing manufacturer in **Catalogue administration**. Keep original identifiers as text, including punctuation and leading zeros. Record the document owner and page. A second person reviews the submitted draft before a catalogue administrator can publish it. Vehicle fitment and alternatives need their own evidence.

Multi-page price-list review is tracked in [PR #19](https://github.com/yankeeDamn/SokalBela-PartsAI/pull/19). On a build containing it, choose **Bulk PDF import** in the data centre. Review all proposed rows and omitted lines, then select the rows for the draft queue. The PDF and its price columns stay on the contributor’s device. [Blank CSV template](public/templates/catalogue.csv) · [Blank Excel template](public/templates/catalogue.xlsx)

## Run the Phase A branch locally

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

The standalone public demonstration contains fictional sample identities. The server pilot uses separate authentication and PostgreSQL, draft imports, evidence review, supplier-direct RFQs and order tracking. Its feature branch documents server deployment and the required environment. [Server pilot setup](https://github.com/yankeeDamn/SokalBela-PartsAI/blob/codex/workspace-usability/docs/phases/B.md)

## Direct dependency licenses

MIT applies to Next.js, React, React DOM, Zod, Tailwind CSS and its Turbopack loader, the Node and React type packages, ESLint, eslint-config-next, Prettier and Vitest. TypeScript and Playwright Test use Apache-2.0. Versions and package license metadata are recorded in package-lock.json. The illustration was rendered for this project from original procedural geometry; it depicts a generic component and carries no manufacturer marks.
