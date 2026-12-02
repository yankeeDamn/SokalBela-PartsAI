# F · Procurement

A buyer opens a single-part RFQ with quantity, region, requirements and optional deadline. Eligible invitations require verified supplier status, region match and adequate stock updated within seven days. Supplier offers are immutable and party-scoped. Totals use PostgreSQL numeric arithmetic, INR minor units and basis-point discount/tax. Concurrent awards serialize on the RFQ and use unique RFQ/order and quote/order keys. Repeating acceptance of the winning quote returns its existing purchase reference. Delivery and physical receipt are separate actions. No financial settlement or garage inventory writes occur.

The integration test signs up and authenticates four distinct users, imports draft data, checks role denials, assigns an independent reviewer, verifies publication, records private quotations, compares totals, exercises concurrent acceptance and confirms physical receipt. All fixtures stay in a named disposable database.
