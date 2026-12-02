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
Read authorized images and individual pages of multipage PDFs on the contributor’s device. Text PDFs use PDF.js. Scanned pages use local English Tesseract OCR and show confidence. Contributors can correct markings, confirm permission and queue a draft row with the document and page reference. Whole-document batch extraction and automatic field mapping remain open.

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

PDF.js now provides local page extraction and rendering. Future candidates include
OpenCV for local image preprocessing and a reviewed permissively licensed
embedding model via ONNX Runtime for similarity retrieval. Check code and
model-weight licenses independently before adoption. Evaluate CPU/memory
on the actual free hosting tier; no new provider or model downloads,
paid API, dependency changes or training are authorized by this document.

All features require CI and staging acceptance before release. Phase J
and Phase L are deferred. No production changes or shared garage database.
