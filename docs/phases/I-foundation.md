# Foundation expansion and Phase K preparation

## I.1 — Automotive Master Data Centre

Reuse manufacturers, brands, vehicle_models, vehicle_variants,
categories, category_attributes, parts and part_claims. The foundation
page adds creation of brands, Indian vehicle variants and category
attributes, plus evidence claims for OEM, compatibility, alternative and
specification data. Claims remain unpublished until independent review
and existing part publication. No catalogue seed records are introduced.

## I.2 — Catalogue Digitisation Studio

Reuse governed CSV/XLSX imports, draft processing and duplicate checks.
Add browser-only English OCR from authorized source images and PDF page
screenshots, editable extracted text and a manually confirmed draft row
submitted to the existing import queue. Full PDF file parsing, multipage
batch extraction and automated mapping remain unimplemented.

## I.3 — Technical Image Library

Reuse existing authorized media, protected media delivery, independent
approval and dataset redistribution permissions. Add a central scoped
library, view types, source/license, dates and approval controls. Formal
supersession/version history and PDF drawing storage remain follow-ups.

## I.4 — Super Admin Control Centre

Existing platform admin grants are checked server-side. List users and
organizations, suspend/restore non-admin accounts with audit reasons,
revoke their sessions, and link existing metrics, supplier approval,
publication and annotation workflows. No self-promotion, new grant
management API or default administrator is introduced. The operator must
verify the intended administrator account before granting the existing
platform role through a controlled database operation.

## K — Open-source intelligence preparation (not a trained model)

Start with the existing local Tesseract English OCR and PostgreSQL
pg_trgm/full-text ranking. Establish an evidence-labelled corpus with
explicit dataset rights. Evaluate on held-out part families using exact
marking accuracy, recall@5, false match rate and abstention rate. Never
present an inferred fitment or alternative as verified.

Future candidates: PDF.js for local text extraction and page rendering;
OpenCV for local image preprocessing; a reviewed permissively licensed
embedding model via ONNX Runtime for similarity retrieval. Check code and
model-weight licenses independently before adoption. Evaluate CPU/memory
on the actual free hosting tier; no new provider or model downloads,
paid API, dependency changes or training are authorized by this document.

All features require CI and staging acceptance before release. Phase J
and Phase L are deferred. No production changes or shared garage database.
