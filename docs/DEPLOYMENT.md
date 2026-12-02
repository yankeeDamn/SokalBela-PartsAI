# Build and deployment

Phase A has a static delivery target. Use Node 24 for npm ci and npm run build. The out/ directory contains the complete public site. For local verification use npm start (Python 3) and open http://localhost:3000. The Python server is a local preview tool.

| Setting                 | Development             | Staging                           | Production                           |
| ----------------------- | ----------------------- | --------------------------------- | ------------------------------------ |
| APP_ENV                 | development (default)   | staging                           | production                           |
| NEXT_PUBLIC_APP_URL     | http://localhost:3000   | Explicit independent HTTPS origin | Explicit owner-approved HTTPS origin |
| NEXT_PUBLIC_PILOT_EMAIL | Optional public mailbox | Staging mailbox or empty          | Confirmed public mailbox or empty    |
| AI_PROVIDER_ENABLED     | false                   | false                             | false                                |

Settings are validated when Next loads its configuration. Rebuild to change public values. The foundation requires no database URL, auth secret, object storage, paid APIs or runtime server. Enquiry data stays on the device unless the visitor chooses to share it.

For a future staging preview, use an independent Cloudflare Pages **static export** project, root directory at the repository root, build command npm run build and output out. Assign the staging origin and environment in that project's settings. Verify deep route reloads, assets and both enquiry paths on the provider preview. Keep production in a separate project with separate variables and explicit promotion approval. CI does not publish or provision anything.

Before B, replace the static-only delivery target with a server-capable adapter and test the chosen auth, database driver, session cookies and transaction-scoped RLS in its actual runtime. Secrets and private files belong outside public/. Use independent staging/production databases and credentials. Future releases require a tested restore, migration rehearsal, prior known-good artifact and a rollback plan. Free-plan ceilings require checking against actual account usage before deployment. Current required recurring infrastructure spend is zero.

For the newer server build, use the environment and database setup in [Phase B](phases/B.md). The supported standalone Phase A build command is now npm run build:public. Only its out directory belongs on static hosting.
