# Architecture and discovery

The linked repository is yankeeDamn/SokalBela-PartsAI. At discovery main contained only a README (cf958c9). The separate development branch at 35e819c already had Next.js, a lockfile, CI, normalization and a verification state machine. Phase A incorporates that commit. All changes target the independent feature branch. No existing garage or exam application is a dependency.

## Runtime decisions

| Boundary        | Phase A                                                                                                   | Next step                                                                                         |
| --------------- | --------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| Presentation    | Strict TypeScript, Next.js App Router, Tailwind, server-rendered public pages and small client components | Dynamic authenticated routes in the same application                                              |
| Discovery       | Bundled fictional catalogue and local search, no telemetry                                                | Published-only PostgreSQL projections with exact, full-text and trigram indexes                   |
| Pilot enquiries | Prepare a downloadable plain-text brief, or open an email draft if the operator configures a mailbox      | Authenticated organization onboarding in B and E                                                  |
| Private data    | None collected by the application server                                                                  | Dedicated Neon project, Drizzle, per-transaction tenant context and PostgreSQL row-level policies |
| Delivery        | Static export can be served from a filesystem-backed HTTP server or Cloudflare Pages                      | Move to a server-capable runtime before introducing sessions or mutable APIs                      |

Route files compose modules. Domain modules own queries, validation and commands. Public projections return an allowlist of fields. Organization services receive a server-derived actor and active membership. Import workers claim durable database jobs in bounded batches; the same codebase can run separate worker processes when measured load warrants it. Procurement transactions own quotation acceptance, order creation and outbox events.

## Compatibility and cost

Next 16 and React 19 meet the installed framework's peer range. Use Node 24 for matching local and CI toolchains. Tailwind uses the scaffold's Turbopack integration. The Phase A export requires no Node APIs at the host. Cloudflare documents Pages for static Next exports; full-stack Next routes need a server adapter. Neon offers a free plan. Drizzle documents a Neon driver and Auth.js documents a Drizzle adapter. Their integration and session/transaction behavior on the eventual hosting runtime require Phase B tests before adoption. Choose transaction-capable connections for RLS and order acceptance. Never use a worker filesystem for durable documents.

References: [Next installation](https://nextjs.org/docs/app/getting-started/installation), [Cloudflare static export](https://developers.cloudflare.com/pages/framework-guides/nextjs/deploy-a-static-nextjs-site/), [Workers Next support](https://developers.cloudflare.com/workers/framework-guides/web-apps/nextjs/), [Neon Free](https://neon.com/pricing), [Drizzle on Neon](https://orm.drizzle.team/docs/connect-neon), [Auth.js adapter](https://authjs.dev/getting-started/adapters/drizzle).

## Dependencies and outstanding risks

Authorized catalogue files, reviewed evidence, verified supplier contacts, operator mailbox, a dedicated database and hosting account are external inputs for later gates. Indian market names indicate intended coverage. Sensitive data and searches can leak through logs, caches or permissive queries; B–I require tenant tests, log minimization and restore drills. Demonstration search has no performance implications for a production corpus. Hosted CI availability and free-tier quotas depend on the owner's account. Phase A requires no paid service. See ROADMAP and RELEASE_CHECKLIST for gates.

## Server implementation

The public prototype described above is the Phase A baseline. The application now also offers a Node server build with database-backed membership. See [the Phase B implementation record](phases/B.md).
