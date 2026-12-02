# Catalogue collection and import

Phase A includes blank [CSV](../public/templates/catalogue.csv) and [Excel](../public/templates/catalogue.xlsx) collection templates. Open the CSV using text columns for all part identifiers, particularly references with leading zeros. Store the original document separately. Leave uncertain specifications, compatibility and rights blank for review.

Phase C will accept authorized CSV and XLSX uploads, retain the original privately, preview column mapping and units, record permission scope and display duplicate candidates within a manufacturer. A durable job processes bounded batches; a unique source/row/revision key prevents duplicate inserts after retry. Persist errors on individual rows, allow correction and rerun, then submit valid drafts. Require independent review before publication. Reject macros and formula execution. PDF extraction, OCR and public catalogue publication are separate gates.

## Read an authorized PDF or photograph

1. Sign in with a supplier owner, inventory or platform catalogue grant. Open **Automotive data centre → Catalogue Digitisation Studio**.
2. Choose an authorized PNG, JPEG or WebP up to 3 MB, or a PDF up to 12 MB. Select the printed source’s corresponding file page and choose **Extract text locally**.
3. Review the extracted text against the original markings. Scanned pages use English OCR and display recognition confidence. Enter each identifier, including leading zeros, in its own draft field. Record the source owner, document reference and display permission.
4. Confirm the markings and permissions and queue the row. Process it in the existing import queue and submit the draft for independent technical review. Use the CSV/XLSX template when many rows are already structured.

The PDF and full transcription stay in the browser. Only the explicitly mapped row and source page are sent. Open another page to repeat, or clear the source to enter fields manually. The browser loads the Apache-2.0 PDF.js distribution and worker from the application origin on demand. The build packages the matching license notice.
