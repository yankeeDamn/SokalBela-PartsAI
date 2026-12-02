# SokalBela Parts AI — Architecture (Phase A)

Independent modular monolith (Next.js App Router, strict TypeScript, Tailwind v4, Zod).
Separate database, auth, env and deployment from any other application (Go-GarageDesk and ExamPro are untouched).

- `src/app` — routes and UI
- `src/lib` — shared utilities (`env.ts` validated configuration)
- `src/modules/catalogue` — verification lifecycle
- `src/modules/search` — part-number normalization (originals stored separately)

Scripts: `npm run lint | typecheck | test | build`. CI: `.github/workflows/ci.yml`.

Dependency licenses: Next.js, React, Tailwind, Zod, Vitest, Prettier — all MIT.

Roadmap: Phase B (Neon/Drizzle schema, Auth.js, RBAC, tenant isolation) and Phase C (data engine, imports)
are not yet implemented. No paid services or AI providers are enabled.
