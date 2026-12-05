# Security and privacy rules

- Process only documents the user owns or is authorized to process.
- Never crack passwords or bypass access controls. A supplied password is required for protected PDFs unless the authorized workflow explicitly covers an owner-restriction-only document.
- Keep passwords out of logs, command output, filenames, telemetry, screenshots, and model context. Use secure secret input when the host supports it.
- Do not use plaintext browser storage for passwords on shared or untrusted devices. The source project’s optional vault stores the password in localStorage; it must not be described as encrypted.
- Do not expose full document contents to the LLM. Prefer local validation, hashing, streaming, and tool-level processing.
- Ask before sending documents to remote converters. State what is transferred and why.
- Isolate temporary files, use restrictive permissions, remove partial outputs, and enforce size/time/rate limits.
- Do not reuse the source project’s fallback vault secret or include environment values, API keys, personal payment data, or confidential samples in a package.
