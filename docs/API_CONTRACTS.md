# API contracts

The standalone Phase A export serves public HTML and an in-process search of fictional examples. The server application also serves a PostgreSQL-backed API under /api/v1. Its public catalogue returns only published identities.

| Phase | Planned /api/v1 resources                                                                  | Access                                                                                |
| ----- | ------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------- |
| C/D   | manufacturers, vehicles, categories, parts/search, parts/{id}, compatibility, alternatives | Published projections; administration/import requires organization or platform grants |
| D     | parts/identify                                                                             | Scoped customer submission with minimal evidence                                      |
| E/F   | rfqs, invited quotations, quotation acceptance, orders                                     | Active owner membership plus invitation/party checks                                  |
| J     | integrations/connect, integrations/status, webhooks/orders                                 | Explicitly enabled, scoped credentials and signed idempotent events                   |

Add OpenAPI definitions in the same PR as each implemented endpoint. Specify auth scope, payload limits, cursor pagination, field allowlists, validation, rate limit response, and a stable error envelope with code, message and request ID. Acceptance requires an idempotency key; retries return the original purchase reference.

## Published evidence

The [OpenAPI catalogue contract](../public/openapi/catalogue.yaml) covers search, public part details and the two claim collections. The server build serves it at `/openapi/catalogue.yaml`.

- `GET /api/v1/parts/{id}/compatibility` returns independently approved claims for specific vehicle models. An empty list means no public fitment evidence is available. Each claim exposes its public citation.
- `GET /api/v1/parts/{id}/alternatives` returns reviewed references whose target is currently published. Withdrawing the target removes a reference from both the response and search.
- `GET /api/v1/parts/{id}` retains the existing identity fields and the `Unverified` value for a part without reviewed fitment. With fitment evidence it reports `Verified for listed vehicle models`. Inspect the vehicle IDs in the claims before applying the information.

An unpublished source identity yields HTTP 404 for all three detail routes. Only explicitly public source summaries are returned. The same evidence rules apply to the public product and comparison pages. These reads require no integration with an external garage system.
