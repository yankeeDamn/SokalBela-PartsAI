# Phase M.5 — End-to-end procurement acceptance

## Baseline

The deployed staging baseline is commit `465d0c5`, CI run 48391312576, Render deployment dep-dccujfom7kps738get80. The baseline workflow passed its unit, browser, migration, recovery and build checks. A read-only staging audit found three verified suppliers, zero stock listings, zero RFQs, zero quotations and zero purchase orders.

## Corrections

- Display quotation deadlines, discounts, requested versus offered quantity, and expired or unverified supplier warnings.
- Hide quotation submission or acceptance actions when the existing eligibility rules would reject them. Use database current-date comparisons to match server rules.
- Show component and quantity context on existing orders when visible, without removing historical orders if catalogue data is unavailable.
- Limit order status actions to the existing permitted member roles. Server-side permission checks remain authoritative.
- The existing workspace snapshot has additive display fields; no endpoint, existing field, database schema, order transition, supplier matching rule or payment policy is removed or changed.

## Regression acceptance

The expanded disposable pilot tests cover insufficient stock, stale stock, unverified suppliers, region mismatch, past RFQ deadlines, invalid quotations, supplier browser quotation entry, decimal units, discount and GST arithmetic, expired offers, competitor isolation, concurrent idempotent award, competing award rejection, invalid order transitions, buyer/supplier role enforcement and ordered status events. Fixtures are confined to the guarded local CI database. New checks require a successful CI run before they can be counted as passed.

## Real pilot gate

Real supplier procurement is not accepted yet. Add actual authorized stock and confirm a genuine buyer and supplier can complete a permitted staging exercise from discovery through RFQ, quotation, acceptance, dispatch, delivery and receipt. Obtain participant approval before creating a real order. Record the outcomes and timings. No supplier stock, quotation, review or order has been fabricated on staging.

No migration, production deployment, merge or paid service is authorized by this increment.
