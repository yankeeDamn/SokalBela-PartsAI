# Proposed PostgreSQL entity design

Design for B–I. Phase A creates zero tables and runs zero migrations. UUID primary keys, timestamptz in UTC, explicit foreign keys, archive timestamps and restrictive deletion of referenced records are defaults.

```mermaid
erDiagram
    USERS ||--o{ ORGANIZATION_MEMBERSHIPS : joins
    ORGANIZATIONS ||--o{ ORGANIZATION_MEMBERSHIPS : includes
    MANUFACTURERS ||--o{ PARTS : identifies
    PARTS ||--o{ PART_NUMBERS : carries
    PARTS ||--o{ PART_COMPATIBILITY : has
    VEHICLE_VARIANTS ||--o{ PART_COMPATIBILITY : applies
    SOURCE_DOCUMENTS ||--o{ VERIFICATION_REVIEWS : supports
    PARTS ||--o{ VERIFICATION_REQUESTS : requires
    VERIFICATION_REQUESTS ||--o{ VERIFICATION_REVIEWS : receives
    ORGANIZATIONS ||--o{ SUPPLIER_PRODUCTS : owns
    PARTS ||--o{ SUPPLIER_PRODUCTS : lists
    ORGANIZATIONS ||--o{ RFQS : requests
    RFQS ||--o{ RFQ_SUPPLIER_INVITATIONS : invites
    RFQ_SUPPLIER_INVITATIONS ||--o{ QUOTATIONS : permits
    QUOTATIONS ||--o| PURCHASE_ORDERS : produces
```

| Domain      | Planned relations                                                                                                                                                                                                                                                | Ownership and consistency                                                                                                                                                                                                                                                                                       |
| ----------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Identity    | users, organizations, organization_memberships, roles, permissions, role_permissions, membership_roles, platform_role_grants, organization_settings, user_sessions                                                                                               | Unique membership per user/organization. Platform and tenant grants have distinct scopes; revoke sessions on suspension.                                                                                                                                                                                        |
| Master      | manufacturers, brands, vehicle_types, vehicle_models, vehicle_variants, vehicle_specifications, part_categories, part_attributes, parts, part_numbers, part_aliases, part_specifications, part_images, part_compatibility, part_cross_references, part_revisions | Brand and model reference manufacturer; variant references model. Parent category is optional. Preserve original numbers as text. Index manufacturer and normalized number together; collisions go to review. Aliases carry language. Typed attributes carry units. Keep supplier references private.           |
| Evidence    | catalogue_sources, source_permissions, source_documents, catalogue_import_jobs, catalogue_import_rows, verification_requests, verification_reviews, data_quality_issues, data_correction_requests                                                                | Source owner, allowed uses, expiry, page, revision, reviewer and decision dimension are explicit. Jobs own rows; stable job/row keys support replay. Public visibility is a reviewed projection.                                                                                                                |
| Sourcing    | supplier_profiles, supplier_locations, supplier_products, supplier_stock, supplier_price_history                                                                                                                                                                 | Every private row has organization ownership. Unique supplier/listing keys, timestamped stock, quantity/unit, service region and minimum order.                                                                                                                                                                 |
| Procurement | rfqs, rfq_items, rfq_supplier_invitations, quotations, quotation_items, purchase_orders, purchase_order_items, order_status_history, delivery_confirmations                                                                                                      | RFQ belongs to buyer. Quote links to invitation and submitting supplier. Composite keys/FKs prevent cross-organization joins. Acceptance locks RFQ and winning quote; unique accepted RFQ and quote/order keys ensure one order per award. Snapshot immutable line prices, quantities, tax, shipping and terms. |
| Operations  | notifications, audit_logs, feature_flags, subscription_plans, organization_subscriptions, api_credentials, api_usage_logs, webhook_events, integration_connections                                                                                               | Actor, scope, event ID, correlation and UTC time on audit records. Append-only grants. Unique webhook event/idempotency keys. Hash credentials. No active paid entitlements.                                                                                                                                    |

Use decimal quantities and rates, integer minor-unit money with ISO currency and explicit rounding. Index owner/status/time keysets, published normalized references, a search vector and trigram fields. Versioned migrations run against a clean test database and a prior schema; privilege and tenant policy tests run with the application role. Runtime roles cannot bypass RLS. Document storage keys never double as public URLs.

Versioned executable migrations in migrations/ supersede the proposed table names wherever the implementation differs. The schema_migrations ledger records SHA-256 checksums. CI reapplies the migrator and verifies guards using a non-owner login.
