# Treasury Guard — Long Tail AI Agents

**Project:** Treasury Guard by BVILDER LABS
**Live application:** https://treasury-guard-seven.vercel.app/
**Repository:** https://github.com/thebvilder/treasury-guard
**Track:** AI Agents

## What it does
Treasury Guard is a read-only treasury risk intelligence agent for Solana businesses. It combines on-chain wallet balances and CoinGecko market data with configurable risk policies, stress scenarios, pool-reserve exposure and a prioritization agent. It continuously identifies policy transitions and persists their evidence, rather than merely displaying wallet value.

## The problem
Businesses holding digital assets can appear adequately funded today while remaining exposed to adverse market conditions before payroll or other obligations become due. Ordinary dashboards display balances, but they seldom translate that exposure into a concrete early warning against a business policy.

## How CoinGecko is used
The Analyst API provides SOL and token-mint valuations, timestamped price observations, market changes and trading volume. The Onchain API provides pool reserve context. Missing or stale prices remain unknown. Pool exposure is explicitly a screening proxy, not an executable quote or guaranteed liquidity.

## How Solana is used
Read-only RPC requests obtain native SOL and SPL/Token-2022 holdings, grouped by mint address. Frozen tokens are excluded from available reserves. No private keys, signing, payments or custody are used.

## Autonomous agent
GitHub Actions invokes an authenticated hosted scan endpoint. Each scan captures wallet and market data, evaluates deterministic policies, compares observations with prior alerts, asks GPT-OSS 20B via Groq to prioritize bounded findings, and saves the result and transitions in Neon. The agent cannot override policy calculations or execute transactions. A manually dispatched GitHub Actions run completed successfully; recurring scheduling is configured and subject to GitHub scheduling delays.

## Demo story
A fictional business has $26,000 in treasury value and $10,000 payroll due. Eligible reserves initially cover payroll at 110%. A hypothetical shock lowers stressed coverage to 93.5%, triggering an early warning while current reserves still meet policy. A modeled price shock then lowers current coverage to 91.3%, causing a critical alert. These are clearly labeled simulated values, not live market predictions.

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
- Final screenshots: docs/screenshots/01-healthy.jpg, 02-early-warning.jpg, and 03-policy-breach.jpg.
