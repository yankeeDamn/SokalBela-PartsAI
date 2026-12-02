# Catalogue collection and import

Phase A includes blank [CSV](../public/templates/catalogue.csv) and [Excel](../public/templates/catalogue.xlsx) collection templates. Open the CSV using text columns for all part identifiers, particularly references with leading zeros. Store the original document separately. Leave uncertain specifications, compatibility and rights blank for review.

Phase C will accept authorized CSV and XLSX uploads, retain the original privately, preview column mapping and units, record permission scope and display duplicate candidates within a manufacturer. A durable job processes bounded batches; a unique source/row/revision key prevents duplicate inserts after retry. Persist errors on individual rows, allow correction and rerun, then submit valid drafts. Require independent review before publication. Reject macros and formula execution. PDF extraction, OCR and public catalogue publication are separate gates.
