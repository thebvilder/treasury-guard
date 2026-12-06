# Treasury Guard verification evidence

Public deployment: https://treasury-guard-seven.vercel.app/

| Boundary | Evidence |
|---|---|
| Automated tests | 48/48 pass (clean baseline c1059d3, Dec 5) |
| Production build | Next.js production build completed; Vercel deployment successful |
| Public UI | Browser verified healthy reserves, early warning and policy breach stages |
| Solana and CoinGecko | Hosted read-only live scan returned data for a synthetic public address |
| Groq | Hosted alert prioritization returned the model source |
| Access controls | Unauthenticated monitor endpoint returned HTTP 401 |
| Neon | Hosted scan, alert and alert timeline persisted and read back |
| GitHub Actions | [Run 1](https://github.com/thebvilder/treasury-guard/actions/runs/47015242501) tick request succeeded, but its log reports processed:0 |

The synthetic test monitor was disabled after verification. Its history was preserved. The five-minute workflow is configured, but the first clock-triggered run had not yet been observed at the time of this record. GitHub scheduling is best effort, not a timing SLA.

The public demo contains illustrative balances and hypothetical shocks, and does not consume external API credits. The live protected preview uses real blockchain and market data. No funds are moved. This is a hackathon MVP, not multi-tenant production treasury software.

## Clock-triggered workflow evidence (3 Dec 2026)
GitHub Actions reported scheduled runs [#3](https://github.com/thebvilder/treasury-guard/actions/runs/47037388056) and [#4](https://github.com/thebvilder/treasury-guard/actions/runs/47055477013) as successful; each job and its Request scheduled scan step completed successfully. All three checked job logs report processed:0. These prove successful authenticated requests, not active-wallet processing. Earlier hosted scan evidence is separate.

## December 5 release audit
Clean baseline c1059d3: 48 tests passed, production build succeeded, targeted secret-format scan across 35 commits found no matches (not a comprehensive secret audit). Public browser tests verified healthy, early-warning, critical, assistant and simulated expense cases. Hosted processing with a due synthetic wallet remains unverified.

Audit branch adds two hosted-tick tests using a synthetic due wallet, injected market data and an in-memory store, plus auditable decision packet tests covering provenance, risk drivers, fail-closed unpriced reserves, and human approval boundaries. All **52/52 automated tests** and the Next.js production build pass on the candidate branch.

## TG-WIN-001 verification update (5 Dec 2026)
- **Auditable decision packet (`TG-WIN-001-B` / `TG-WIN-001-C`):** Implemented deterministic `buildDecisionPacket()` in `src/reserves.mjs` and wired into `app/reserves.jsx` and `app/page.jsx` with 1-click JSON export, provenance/timestamp separation, missing-price fail-closed handling, risk drivers, safe next steps, and explicit human approval boundary (`52/52` tests passing, production build verified).
- **Screenshots & walkthrough (`TG-WIN-001-D`):** Refreshed `docs/screenshots/01-healthy.jpg`, `02-early-warning.jpg`, and `03-policy-breach.jpg` against the current UI build; verified `.env.example`, Solana RPC and CoinGecko attribution, and added a 6-step Judge Walkthrough to `README.md` and `SUBMISSION.md`.
- **Protected synthetic due-wallet run (`TG-WIN-001-A`):** Replaced the disabled legacy `scripts/verify-synthetic-monitor.mjs` with the preview-only isolated fixture API (`app/api/synthetic-fixture/route.js` + `src/synthetic-fixture.mjs`) and `scripts/verify-synthetic-fixture.mjs` runner (strictly requires `VERCEL_ENV==='preview'`, `TG_SYNTHETIC_FIXTURE_ENABLED==='1'`, exact HTTPS `TG_SYNTHETIC_ORIGIN`, `redirect:'error'`, distinct normalized Neon endpoint/branch from `DATABASE_URL`, mandatory `TG_SYNTHETIC_EXPECTED_DB` and `TG_SYNTHETIC_EXPECTED_ROLE`, server-generated v4 UUID + synthetic wallet rejecting arbitrary real wallets and the fixed dev org, least-privilege role attestation rejecting `rolsuper`/`rolbypassrls`/`rolcreaterole`/`rolcreatedb`/`rolreplication` before every mutating action (`enable`/`tick`/`re_due`/`cleanup`), before/after shared dev-org unchanged proof, `SKIP LOCKED` concurrency with concurrent tick/cleanup re-creation guard, atomic full fixture-owned cleanup including `organizations` verified `fullyAbsent`, and redacted HTTP `500` cleanup-failure evidence). All **93/93 automated tests** (52 baseline + 26 adversarial P0/P1 QA + 15 isolated synthetic fixture tests) and the Next.js production build pass locally. Live active-wallet processing is **not** claimed until executed against an independently attested isolated Neon preview branch.
