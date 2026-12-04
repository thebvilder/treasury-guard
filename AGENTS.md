# Agent development instructions
Read README.md, PRODUCT.md, ARCHITECTURE.md and DESIGN.md before changing code. Inspect current implementation and tests; docs describe a target and may lag code. No unrequested redesign or scope expansion.
- Work on a branch; preserve existing work and establish baseline using npm ci, npm test and npm run build where supported. Report failures honestly.
- Keep demo deterministic and credential-free; never send private keys, credentials or wallet holdings to an external model. Do not commit .env, tokens or customer data.
- Preserve read-only scanning, explicit simulated scenarios, missing-price semantics, opt-in bounded model interpretation, authentication and server-side secrets.
- Implement design using existing components/tokens before adding dependencies. Free-first: use DESIGN.md references only for principles, obey licenses, do not clone proprietary UIs or use unlicensed assets. Optional external design integrations require configured access; no paid subscription or publishing without authorization.
- Exercise affected UX with keyboard and mobile/desktop widths; verify contrast and error states. Update relevant docs and evidence with actual results, not assumptions. Stop before production release or merging unless authorized.
