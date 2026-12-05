# Verified support matrix

Source basis: the PDF Final Boss frontend and Express backend. This file records observed behavior, not a promise of broader PDF support.

| Operation | Inputs | Verified implementation | Output |
|---|---|---|---|
| Unlock | PDF; authorized password when encrypted | qpdf; empty-password restriction removal may occur | unlocked PDF |
| Lock | PDF; user password | qpdf AES-256 with random owner password | locked PDF |
| Convert | DOC/DOCX, XLS/XLSX, PPT/PPTX, JPG/JPEG/PNG, TXT, CSV, HTML/HTM, MD | browser converters and/or LibreOffice | PDF |

Observed limits: 100 MB per uploaded file, temporary server storage, 24-hour in-memory record expiry, and rate limits on API requests/uploads. Conversion fidelity depends on source format, fonts, and conversion path. The PPTX browser fallback reconstructs slide text and should not be described as full-format preservation.

Not verified: merge, split, rotate, crop, OCR, redaction, signatures, forms, metadata editing, watermarks, comparison, extraction, or AI analysis.
