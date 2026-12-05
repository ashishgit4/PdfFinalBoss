# Token Efficiency Report

Counts are conservative estimates from shipped UTF-8 text using a whitespace-token baseline multiplied by 1.3. No tokenizer package was available in the workspace; attempts to use temporary `gpt-tokenizer` and `js-tiktoken` packages were unavailable in the configured npm cache. The report therefore labels these as estimates rather than pretending they are model-token measurements.

| File | Tokens |
|---|---:|
| SKILL.md | ~1,206 |
| references/supported-operations.md | ~202 |
| references/workflows.md | ~309 |
| references/external-tools.md | ~160 |
| references/security-privacy.md | ~218 |
| references/error-handling.md | ~201 |
| MARKETPLACE-LISTING.md | ~241 |
| VALIDATION-REPORT.md | ~357 |
| TOKEN-EFFICIENCY-REPORT.md | ~349 |
| **Total documentation** | **~3,243** |

## Estimated context consumption

- Unlock: SKILL.md + workflows + security/privacy + errors: approximately 1,934 tokens.
- Lock: SKILL.md + workflows + security/privacy + errors: approximately 1,934 tokens.
- Conversion: SKILL.md + supported operations + workflows + external tools + errors: approximately 2,078 tokens.
- Unsupported or refusal request: SKILL.md + supported operations + security/privacy: approximately 1,626 tokens.

## Techniques used

- Kept the main entrypoint under the 1,000–2,000 target.
- Routed conditional detail to small references.
- Avoided repeated examples and duplicated security rules.
- Required local inspection, streaming, page-wise/chunked handling, and bounded retries.
- Explicitly prohibited sending full PDFs to the model when local tools can act.
- Added a per-workflow reading rule so agents do not load the package at once.

## Budget compliance

PASS — conservative estimate places the main SKILL.md within the 1,000–2,000 target and below the 3,000-token maximum. A model-specific tokenizer should be rerun if the marketplace provides one.
