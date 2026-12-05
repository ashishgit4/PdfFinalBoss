# Error handling

| Condition | Safe response |
|---|---|
| Missing authorization | Stop and ask for permission confirmation. |
| Unsupported operation/extension | Decline and list only verified alternatives. |
| Bad signature or corrupted PDF | Preserve the input; report validation failure. |
| Wrong password | Do not retry guesses; report authentication failure. |
| Missing qpdf/LibreOffice | Report the prerequisite and stop or request an approved local setup. |
| Remote service not approved | Do not upload; offer local conversion if available. |
| Timeout or disk exhaustion | Remove partial output, preserve original, and report retry guidance once. |
| Expired/missing temporary ID | Ask the user to upload again; do not infer or reuse another ID. |

Return concise categories and actionable next steps. Do not include stack traces containing paths, passwords, document text, or service URLs unless the user explicitly supplied a non-sensitive development context.
