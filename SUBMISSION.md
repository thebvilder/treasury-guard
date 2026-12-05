# Treasury Guard — Long Tail AI Agents

**Project:** Treasury Guard by BVILDER LABS
**Live application:** https://treasury-guard-seven.vercel.app/
**Repository:** https://github.com/thebvilder/treasury-guard
**Track:** AI Agents

## What it does
Treasury Guard helps Solana businesses understand how much they can spend without leaving essential bills unpaid. It is a read-only treasury decision-support agent. It combines on-chain wallet balances and CoinGecko market data with configurable risk policies, stress scenarios, pool-reserve exposure and a prioritization agent. It detects changes in risk and stores observations when configured monitoring runs, rather than merely displaying wallet value.

## The problem
Businesses holding digital assets can appear adequately funded today while remaining exposed to adverse market conditions before payroll or other obligations become due. Ordinary dashboards display balances, but they seldom translate that exposure into a concrete early warning against a business policy.

## How CoinGecko is used
The Analyst API provides SOL and token-mint valuations, timestamped price observations, market changes and trading volume. The Onchain API provides pool reserve context. Missing or stale prices remain unknown. Pool exposure is explicitly a screening proxy, not an executable quote or guaranteed liquidity.

## How Solana is used
Read-only RPC requests obtain native SOL and SPL/Token-2022 holdings, grouped by mint address. Frozen tokens are excluded from available reserves. No private keys, signing, payments or custody are used.

## Autonomous agent
GitHub Actions invokes an authenticated hosted scan endpoint. Each scan captures wallet and market data, evaluates deterministic policies, compares observations with prior alerts, asks GPT-OSS 20B via Groq to prioritize bounded findings, and saves the result and transitions in Neon. The agent cannot override policy calculations or execute transactions. A manually dispatched GitHub Actions run completed successfully; two later clock-triggered workflow requests completed successfully; all three checked logs returned processed:0; no due wallet was processed in those runs. Scheduling is subject to GitHub delays.

## Demo story
A fictional business has $26,000 in crypto, with $11,000 designated for $10,000 staff pay. A proposed $1,500 expense from that fund would leave $9,500 and a $500 gap. The assistant explains the result, and a $500 alternative leaves the fund adequately covered in the example. No spending occurs. A separate hypothetical USDC price-drop test shows potential payroll shortfalls. These are labeled simulations, not predictions.

## Protected reserves (policy simulation)
The dashboard tests proposed expenses against a minimum payroll reserve and shows whether the policy would block them. An eligible demo expense can receive simulated human approval. This illustrates business continuity protection without changing balances, locking funds or executing transactions. Real enforcement is future work.

## Assistant and fast public demo
The public demo is computed locally with the same risk engine, and the assistant supports spending, reserve planning, asset breakdowns, data explanations, hypothetical shocks and limited follow-ups. Optional Groq interpretation routes unclear questions to verified calculations behind a daily public cap. It does not generate financial numbers or execute trades.

## Current limitations
Single-operator authorized live preview; not multi-tenant production software. Public demo uses intentionally simulated values and deterministic explanations. Recurring scheduler timing is best effort. No executable liquidity quotes or financial execution. Independent tenant security and external notification delivery are future work.

## Submission assets
- Live app and public repository: above.
- Verification: docs/VERIFICATION.md.
- Demo video: pending recording and public upload.
- Dashboard screenshots: docs/screenshots/01-healthy.jpg, 02-early-warning.jpg, and 03-policy-breach.jpg.
