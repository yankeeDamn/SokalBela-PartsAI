# API contracts

Phase A ships public HTML and assets only. There are no deployed REST operations, credentials, integration endpoints or OpenAPI operations. Public sample search is an in-process read-only function. Its input is a query and optional component family; outputs are fictional record references, labels and descriptions.

| Phase | Planned /api/v1 resources                                                                  | Access                                                                                |
| ----- | ------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------- |
| C/D   | manufacturers, vehicles, categories, parts/search, parts/{id}, compatibility, alternatives | Published projections; administration/import requires organization or platform grants |
| D     | parts/identify                                                                             | Scoped customer submission with minimal evidence                                      |
| E/F   | rfqs, invited quotations, quotation acceptance, orders                                     | Active owner membership plus invitation/party checks                                  |
| J     | integrations/connect, integrations/status, webhooks/orders                                 | Explicitly enabled, scoped credentials and signed idempotent events                   |

Add OpenAPI definitions in the same PR as each implemented endpoint. Specify auth scope, payload limits, cursor pagination, field allowlists, validation, rate limit response, and a stable error envelope with code, message and request ID. Acceptance requires an idempotency key; retries return the original purchase reference.
