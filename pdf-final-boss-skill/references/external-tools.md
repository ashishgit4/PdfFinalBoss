# External tools and prerequisites

The skill contains no executables or dependencies.

- **qpdf:** required for encryption detection, authorized decryption, and AES-256 encryption.
- **LibreOffice/soffice:** required for server-side Office conversion.
- **Browser/runtime libraries:** pdf-lib, html2pdf.js, Mammoth, and JSZip are implementation dependencies when using the browser conversion paths; install them in the host project, not in this package.
- **Remote DOCX conversion:** optional, requires a user-approved trusted endpoint such as a Gotenberg-compatible service. Documents leave the local host.

Before execution, check that the selected executable is available, the input/output directories are isolated, and the process timeout is bounded. Never download or bundle an executable automatically. If a dependency is missing, stop with a prerequisite error rather than silently switching to an unsafe remote service.
