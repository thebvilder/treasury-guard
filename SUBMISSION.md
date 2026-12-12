# Treasury Guard — Long Tail AI Agents

**Project:** Treasury Guard by BVILDER LABS
**Live application:** https://treasury-guard-seven.vercel.app/
**Repository:** https://github.com/thebvilder/treasury-guard
**Original demo video (2m 44s, BVILDER LABS):** https://youtu.be/6OdWlZjrTeI
**Track:** AI Agents

## What it does
Treasury Guard helps Solana businesses understand how much they can spend without leaving essential bills unpaid. It is a read-only treasury decision-support agent. It combines on-chain wallet balances and CoinGecko market data with configurable risk policies, stress scenarios, pool-reserve exposure and a prioritization agent. It detects changes in risk and stores observations when configured monitoring runs, rather than merely displaying wallet value.

## Reproduce the decision

Open https://treasury-guard-seven.vercel.app/proof for a recorded run of two real Solana observations against an illustrative $600 target. The same monitor opens one alert and suppresses a duplicate. The example uses native SOL only and says nothing about the actual owner’s financial health. Check the provider stress scenario on the dashboard, compare obligations in /pilot, then open /research for the failure analysis and wallet recheck.

## The problem
Businesses holding digital assets can appear adequately funded today while remaining exposed to adverse market conditions before payroll or other obligations become due. Ordinary dashboards display balances, but they seldom translate that exposure into a concrete early warning against a business policy.

## How CoinGecko is used
The Analyst API provides SOL and token-mint valuations, timestamped price observations, market changes and trading volume. The Onchain API provides pool reserve context. Missing or stale prices remain unknown. Pool exposure is explicitly a screening proxy, not an executable quote or guaranteed liquidity.

## How Solana is used
Read-only RPC requests obtain native SOL and SPL/Token-2022 holdings, grouped by mint address. Frozen tokens are excluded from available reserves. No private keys, signing, payments or custody are used.

## Autonomous agent
GitHub Actions invokes an authenticated hosted scan endpoint. Each scan captures wallet and market data, evaluates deterministic policies, compares observations with prior alerts, asks GPT-OSS 20B via Groq to prioritize bounded findings, and saves the result and transitions in Neon. The agent cannot override policy calculations or execute transactions. Three earlier GitHub Actions scheduler runs completed successfully with `processed: 0` (no wallet was due). Active due-wallet processing (`TG-WIN-001-A`) was verified live on `ab26926` against the authenticated preview deployment (`https://treasury-guard-git-audit-release-evidence-bvilder-labs.vercel.app`) using an isolated Neon branch (`tg-synthetic-fixture-iso`, `br-cool-cloud-bbl0zhqc`) and least-privilege RLS-enforced role (`tg_fixture_runtime`): `authGuard: 401`, `enable: 200`, `tick1: processed: 1` (`events: 1`, `PAYROLL_COVERAGE:critical`, opened history), `tick2ImmediateLock: processed: 0`, `tick3ReDueDedup: processed: 1` (`events: 0`, `observationsCount: 2`, `historyUnchanged: true`), and `cleanup: fullyAbsent: true` (1 wallet, 1 org, 2 observations, 1 event removed) with `devOrgUnchanged: true` on every step. Scheduling remains best effort and subject to GitHub delays.

## Demo story
A fictional business has $26,000 in crypto, with $11,000 designated for $10,000 staff pay. A proposed $1,500 expense from that fund would leave $9,500 and a $500 gap. The assistant explains the result, and a $500 alternative leaves the fund adequately covered in the example. No spending occurs. A separate hypothetical USDC price-drop test shows potential payroll shortfalls. These are labeled simulations, not predictions.

## Protected reserves & auditable decision packet (policy simulation)
The dashboard tests proposed expenses against a minimum payroll reserve and produces a lightweight, copyable **read-only decision packet** containing data provenance (simulation vs live source and timestamp), eligible reserve and payroll coverage, price and liquidity assumptions, deterministic risk drivers, safe next steps, and an explicit human approval boundary. Missing or stale prices fail closed and are never valued at $0. No signing, custody, wallet locks, or financial execution exist in this preview; real enforcement is future work.

## Judge walkthrough
1. **Payroll reserve:** Inspect $11,000 payroll-eligible USDC vs $10,000 payday (`110.0%` coverage, $1,000 headroom; SOL excluded).
2. **Real data provenance:** Verify explicit separation between simulated demo and live Solana RPC + CoinGecko observations with UTC timestamps and pool-reserve screening disclaimers.
3. **Hypothetical stress:** Step through *Early warning* (`93.5%` projected coverage) and *Not enough for staff pay* (`91.3%`, $870 shortfall).
4. **Proactive alert trail:** Review active warning reasons, rule/AI action recommendations, and the *Past warnings* transition timeline.
5. **Deterministic approval decision:** Compare $1,500 (`POLICY WOULD BLOCK`) vs $500 (`ELIGIBLE FOR HUMAN REVIEW`) and inspect or copy the JSON decision packet with its human approval boundary.
6. **Limitations & verification:** Single-operator preview, read-only architecture, best-effort scheduler timing, **116** local tests passing on the December 12 proof build, and live isolated Neon due-wallet verification (`TG-WIN-001-A` on `ab26926`, least-privilege role + RLS) proving `processed: 1`, immediate lock (`processed: 0`), re-due deduplication (`events: 0`), and `fullyAbsent: true` cleanup without touching the dev org.

## Assistant and fast public demo
The public demo is computed locally with the same risk engine, and the assistant supports spending, reserve planning, asset breakdowns, data explanations, hypothetical shocks and limited follow-ups. Optional Groq interpretation routes unclear questions to verified calculations behind a daily public cap. It does not generate financial numbers or execute trades.

## Current limitations
Single-operator authorized live preview; not multi-tenant production software. Public demo uses intentionally simulated values and deterministic explanations. Recurring scheduler timing is best effort. No executable liquidity quotes or financial execution. Independent tenant security and external notification delivery are future work.

## Submission assets
- Live app and public repository: above.
- Verification: docs/VERIFICATION.md.
- Demo video: https://youtu.be/6OdWlZjrTeI (`164s` / 2m 44s, 1080p30 H.264 + stereo AAC, published on `BVILDER LABS` `@thebvilderlabs`, unauthenticated playback verified `playabilityStatus: OK`).
- Dashboard screenshots: docs/screenshots/01-healthy.jpg, 02-early-warning.jpg, and 03-policy-breach.jpg.
