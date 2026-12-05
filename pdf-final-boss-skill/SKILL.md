---
name: pdf-final-boss
description: Process PDFs and supported document formats through authorized unlock, lock, and conversion workflows while protecting passwords and document privacy.
summary: Authorized PDF unlock, AES-256 lock, and document-to-PDF workflows with privacy-safe error handling.
version: 1.0.1
tags: [pdf, document-conversion, privacy, security, qpdf, libreoffice]
keywords: [unlock PDF, lock PDF, encrypt PDF, convert to PDF, qpdf, LibreOffice]
use_cases: [authorized PDF processing, document conversion, secure PDF handling]
---

# PDF Final Boss

Use this skill for authorized PDF processing and conversion. It documents the verified behavior of the PDF Final Boss project; it is not a general PDF editor and must not invent capabilities.

## Authorization and safety gate

Before processing, confirm that the requester owns the document or has explicit permission. Do not crack, guess, bypass, or remove an unknown password or access restriction. If authorization is unclear, stop and ask for confirmation. Never reveal passwords, full document contents, API keys, or confidential excerpts in chat, logs, reports, or filenames.

Use local processing when practical. Send a document to a remote converter only after the user explicitly approves that data transfer. Treat temporary files and generated PDFs as sensitive; delete them when the chosen tool permits it.

Enforce the verified 100 MB maximum input size before processing. If secure password input is unavailable, do not accept or process a password-protected PDF and do not continue the lock workflow; stop and request a secure input channel.

## Choose one verified operation

- **Unlock PDF:** accept a PDF, validate that it is a PDF, detect encryption, and use only a password supplied by the authorized user. A PDF without an open password may be copied as-is; an owner-restriction-only PDF may be decrypted only when the authorized workflow permits it. Output an unlocked PDF.
- **Lock PDF:** accept a PDF and a user-supplied password, then use qpdf AES-256 encryption. Offer a password hint only if the user requests one. Return an encrypted PDF and never print the password.
- **Convert to PDF:** accept only `.doc`, `.docx`, `.xls`, `.xlsx`, `.ppt`, `.pptx`, `.jpg`, `.jpeg`, `.png`, `.txt`, `.csv`, `.html`, `.htm`, or `.md`. Use browser/local conversion for lightweight formats when available; use LibreOffice for Office formats; use a remote DOCX converter only with explicit approval.

Do not claim support for merge, split, rotate, OCR, redaction, signatures, forms, metadata editing, watermarks, comparison, text extraction, or AI document understanding.

## Efficient execution

Prefer deterministic local tools over LLM handling. Inspect headers, metadata, hashes, and tool results locally; do not send complete PDFs to the model. For large PDFs, process page-wise or in bounded chunks only when the selected tool requires content inspection. Read only the reference needed for the current operation:

- Operation details: [references/workflows.md](references/workflows.md)
- Tool prerequisites and external boundaries: [references/external-tools.md](references/external-tools.md)
- Privacy and authorization: [references/security-privacy.md](references/security-privacy.md)
- Errors and recovery: [references/error-handling.md](references/error-handling.md)
- Verified support matrix: [references/supported-operations.md](references/supported-operations.md)

Do not load all references at once. Avoid repeated reads and unlimited retries; after one actionable retry, report the cause and next safe step.

## Response contract

State the operation, input type, output path or download result, tool used, and any fidelity limitation. If a prerequisite is missing, explain how to install or configure it without embedding binaries or secrets. If processing fails, preserve the original input, remove partial output when safe, and report a concise error category rather than sensitive contents.

## Deterministic decision checklist

Apply this order for every request:

1. **Scope:** identify exactly one requested operation. If the request combines supported and unsupported work, complete only the supported part after confirmation.
2. **Authorization:** confirm permission before reading, decrypting, converting, or transmitting the file. Authorization to view a file does not automatically authorize sending it to a third-party converter.
3. **Input:** check the extension, size, PDF signature where applicable, and whether the file is readable. Do not infer a PDF from its filename alone.
4. **Execution:** choose the smallest deterministic local tool that can complete the operation. Keep passwords in secure input, use bounded timeouts, and avoid content extraction unless the operation truly requires it.
5. **Verification:** check that the output exists, has the expected PDF type, and is not empty or truncated. Do not paste the output or its contents into the model context.
6. **Cleanup:** delete temporary copies and partial results when safe. Keep the original input unchanged unless the user explicitly requested replacement.
7. **Handoff:** provide the output location, operation status, tool path used, and any limitation. Never report a success based only on a command exit code when output verification failed.

### Safe request examples

- “Unlock `report.pdf`; I own it and will provide the password privately.” → ask for secure password input, use the unlock workflow, and return a new PDF.
- “Lock this authorized PDF with the password in my secret prompt.” → use qpdf AES-256, keep the password out of logs, and return a locked copy.
- “Convert this DOCX locally; do not use a remote service.” → require LibreOffice or an approved local converter; stop if unavailable.
- “Remove the password from this file; I do not know it.” → refuse password guessing or bypassing and explain the authorization boundary.
- “Merge these PDFs and OCR the result.” → state that these operations are not verified by this skill and do not improvise a workflow.

### Output examples

For success: `Completed authorized PDF lock using local qpdf. Output: <path>. Password was not logged or displayed.`

For a safe failure: `Not processed: LibreOffice is unavailable for DOCX conversion. The original file was preserved; install a local converter or approve a trusted remote service.`

## External-tool boundary

This skill supplies decision rules and workflows. qpdf, LibreOffice, browser conversion libraries, a PDF-capable runtime, or an approved remote converter are external execution dependencies; they are not bundled by this skill. Follow the authorization and privacy gate before invoking any external tool.
