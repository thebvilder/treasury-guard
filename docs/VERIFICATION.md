# Treasury Guard verification evidence

Public deployment: https://treasury-guard-seven.vercel.app/

| Boundary | Evidence |
|---|---|
| Automated tests | 28/28 pass |
| Production build | Next.js production build completed; Vercel deployment successful |
| Public UI | Browser verified healthy reserves, early warning and policy breach stages |
| Solana and CoinGecko | Hosted read-only live scan returned data for a synthetic public address |
| Groq | Hosted alert prioritization returned the model source |
| Access controls | Unauthenticated monitor endpoint returned HTTP 401 |
| Neon | Hosted scan, alert and alert timeline persisted and read back |
| GitHub Actions | [Run 1](https://github.com/thebvilder/treasury-guard/actions/runs/47015242501) manually dispatched; tick job succeeded and persisted a synthetic scan and AI-prioritized alert |

The synthetic test monitor was disabled after verification. Its history was preserved. The five-minute workflow is configured, but the first clock-triggered run had not yet been observed at the time of this record. GitHub scheduling is best effort, not a timing SLA.

The public demo contains illustrative balances and hypothetical shocks, and does not consume external API credits. The live protected preview uses real blockchain and market data. No funds are moved. This is a hackathon MVP, not multi-tenant production treasury software.

## Clock-triggered workflow evidence (3 Dec 2026)
GitHub Actions reported scheduled runs [#3](https://github.com/thebvilder/treasury-guard/actions/runs/47037388056) and [#4](https://github.com/thebvilder/treasury-guard/actions/runs/47055477013) as successful; each job and its Request scheduled scan step completed successfully. This confirms clock-triggered requests, not active-wallet processing counts. The earlier manual invocation verified a processed synthetic scan.
