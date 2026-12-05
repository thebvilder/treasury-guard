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

Audit branch adds two hosted-tick tests using a synthetic due wallet, injected market data and an in-memory store. They verify no-op, processing, alert persistence calls and deduplication at the orchestration boundary; they do not prove a production database round trip. All 50 tests and the production build pass on the candidate branch.
