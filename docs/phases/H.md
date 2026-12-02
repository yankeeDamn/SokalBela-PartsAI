# H · Mobile capture and offline-safe shell

The mobile capture panel in /operations lets an authenticated organization member
choose a JPEG, PNG or WebP image, invoke local English OCR or supported native
BarcodeDetector recognition, and edit the result before submitting an existing
tenant-scoped identification request. Only confirmed markings are submitted.
The captured image is not uploaded or retained. The manual path remains
available if camera access, local recognition or browser barcode support fails.

The build prepares same-origin Tesseract worker, WASM and English model files
from the locked dependencies. No paid service, model training or third-party
OCR endpoint is used. The generated assets are ignored by Git. The application
manifest uses generated PNG icons. The service worker provides a generic offline
navigation response and never writes API responses, authenticated pages, images
or workspace data into Cache Storage.

Acceptance remains open until hosted CI, actual OCR recognition, supported and
unsupported barcode browsers, HTTPS installation, device camera fallback,
offline navigation and cross-tenant isolation are verified. Image attachments
to identification requests, broad barcode symbology compatibility, OCR
performance on low-memory devices and non-English text recognition are not
complete. Existing governed catalogue image uploads remain separate.
