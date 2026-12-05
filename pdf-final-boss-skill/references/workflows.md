# Workflows

## Unlock

1. Confirm authorization and receive the password only through a private input channel.
2. Check extension and PDF signature locally; reject a mismatched or corrupted input.
3. Detect encryption with qpdf. If not encrypted, return a copy without claiming decryption.
4. If encrypted, invoke qpdf with the supplied password. Never put the password in logs, shell history, prompts visible to others, or the response.
5. Verify the output is a readable PDF, remove temporary artifacts, and report the output location.

## Lock

1. Confirm authorization and collect a password privately. Encourage a strong password; do not invent or store one without consent.
2. Validate the input PDF and available disk space.
3. Invoke qpdf AES-256 encryption with a generated owner password kept out of output.
4. Verify the result and return a clearly named locked PDF. A hint is user-visible and must not contain the password.

## Convert

1. Validate the extension and size against the supported matrix.
2. Prefer local/browser conversion for CSV, TXT, HTML/Markdown, and images when the runtime provides it.
3. Use LibreOffice for Office formats. Use a remote DOCX service only after explicit approval and disclose the transfer.
4. Verify a PDF was produced, preserve the original, remove temporary input/output files, and report fidelity caveats.

For large inputs, stream or process bounded pages/chunks. Do not load or transmit the full document to the LLM merely to decide an operation.
