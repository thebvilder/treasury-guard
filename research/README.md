# Treasury Guard historical replay · 12 December 2026

## Public wallet observations

Across 146 successful transactions on 50 addresses, five balance drops on four wallets met both thresholds. All 50 latest observed balances reconciled to their sampled SOL balances.

| UTC date | Before (SOL) | After (SOL) | Decline |
|---|---:|---:|---:|
| [2022-04-27](https://explorer.solana.com/tx/4BiiUBFc4GnR3GzLQVH7XakQGBvD8Jgw6BNJtNJ4cSETcnhTy4hjssWyLSn4VhBg6Ssg4EeNENxYg8Whe5HsCB6e) | 13.907585 | 0.107585 | 99.23% |
| [2024-02-27](https://explorer.solana.com/tx/5fDtsXDmJmV5SURVwXFdkrwNuCmLxjYgah6C5FmoFWA9zyXsPaRN4yyCCJZtPKCZBKyye7s1uyC6YjsSNniY1wr5) | 6.006508 | 1.006508 | 83.24% |
| [2025-08-15](https://explorer.solana.com/tx/YJ6M71C6jbit6QZLwL37SaPxqL5mbeduZWtFxkbuSnuNRsiv3jh6SeNcyjWSAq1birQj5tnhihqugpkKzaxniqG) | 19.704932 | 8.304932 | 57.85% |
| [2025-12-22](https://explorer.solana.com/tx/4s3JmkFdyzYCxeuNB9G4gK91mPaLDPvgVRXEjnqXZqf15XJAvCrCzR8Qq1t3Hct56ht2zdvs4EYN8BrSvkmoGtpw) | 8.304932 | 0.304932 | 96.33% |
| [2026-09-25](https://explorer.solana.com/tx/5GGe8okG4yV44k6Y515KiyyT62d16CshNdvTkA3TgUjCajFHdSUU5B1tw3HbxdsBTaejQpmXDvdFheU9f95iziQN) | 11.483571 | 0.183571 | 98.40% |

Run `node scripts/replay.mjs native research/native.json` from the project root. The screen flags a decline of at least 1 SOL and at least 25% of pre-transaction SOL in the same finalized transaction. This exploratory rule was chosen for this study. The research page links to the original transactions. All times are UTC. Values in the JSON are integer lamports.

We sorted GovernanceV2 accounts by base58 public key under the [SPL Governance program](https://github.com/solana-labs/solana-program-library/blob/master/governance/program/src/state/enums.rs) and derived each [native treasury](https://github.com/solana-labs/solana-program-library/blob/master/governance/program/src/state/native_treasury.rs). We took the first 50 system-owned addresses holding at least 0.1 SOL at the recorded slots. For each we read up to three latest successful transactions from the latest 30 signatures and matched the wallet's account index to preBalances and postBalances. We used finalized Solana mainnet RPC. This is a convenience sample with survivorship bias. Wallets have different activity dates. It excludes emptied accounts, other programs, token balances, liabilities, approvals and off-chain context. Treat the results as observations of native balances only.

The first flag encountered in sample order was on [27 February 2024](https://explorer.solana.com/tx/5fDtsXDmJmV5SURVwXFdkrwNuCmLxjYgah6C5FmoFWA9zyXsPaRN4yyCCJZtPKCZBKyye7s1uyC6YjsSNniY1wr5). The preceding [6 SOL increase](https://explorer.solana.com/tx/4QCyxHsCdxGpgHGTuQooa52qfWtht4yB4UWZTqTk3sjKRjHaz1zpKkfEUBoP6yBmDnYkRV92m3snSLDur4ap9kqF) came about 28 hours before a 5 SOL decline. A separate query returned four signatures. The additional earliest observation is in first-funding.json and is excluded from the screen. Under this rule there was no advance signal. No evidence establishes misappropriation, an actual business failure or prevented losses.

To collect a new sample, use an empty working directory, Python 3.10+ with solders 0.29.0 and requests installed, and run scripts/sample.py followed by scripts/history.py via their full paths. Resume the same sample after a provider interruption by rerunning history.py. Results change over time. The saved study stays fixed.

## Historical USDC test with hypothetical obligations

Run `node scripts/usdc-study.mjs`. The input is the usd-coin series from [DeFiLlama](https://stablecoins.llama.fi/stablecoinprices) for all 365 UTC dates in 2023. [Circle described the March depeg](https://www.circle.com/pressroom/3-3-billion-of-usdc-reserve-risk-removed-dollar-de-peg-closes). The test holds reserves and the $10,000 payroll target constant, without spending or replenishment. We apply the example 15% shock to each daily mark using the existing risk engine. The study measures payroll coverage only. Daily observations miss intraday lows and may incorporate later data revisions.

| USDC held | Stress warning days | Below target days | Lowest marked value |
|---:|---:|---:|---:|
| 10,100 | 364 | 1 | $9,706.76 |
| 10,300 | 364 | 1 | $9,898.97 |
| 10,500 | 365 | 0 | $10,091.18 |
| 12,000 | 1 | 0 | $11,532.78 |

A warning starts a window ending at the first breach or after 30 days. The end date may start a new window. Gaps, missing prices and unfinished windows remain unresolved. At 10,300 USDC, 11 of 12 completed windows had no breach. One window was unresolved. The March 2 window opened ten days before the March 12 breach solely because the recurring window reset. The stress condition already existed on January 1. Counting that as a ten-day prediction would mislead readers.

Keep persistent stress exposure visible as a planning measure. Evaluate fresh changes against independent event labels before claiming useful lead time or a false alarm rate. Real company validation requires timestamped obligations, accessible reserves, planned transfers and independently confirmed outcomes.

For external daily snapshots, run `node scripts/replay.mjs coverage input.json`. Supply policy, optional horizonDays, and rows with UTC time in seconds and complete assets in the format accepted by src/risk.mjs. Use only prices and assumptions available at the time.

## Field validation

On 12 December 2026 a second finalized getMultipleAccounts read compared the 50 public addresses in native.json order against their archived balances. checkpoint.json holds that second read in lamports. The live check compares the same addresses with the original baseline. It cannot detect activity that nets to zero.

The experimental benchmark uses marks.json, extracted from https://stablecoins.llama.fi/stablecoinprices for 2022–2025 UTC. Each date maps to prices in keys order. Missing or nonpositive marks break continuity. The sample includes assets chosen with knowledge of past incidents. No out-of-sample accuracy claim is warranted. This independent research rule does not run in the production wallet monitor.

A downward crossing from at least $0.995 into [$0.98, $0.995) opens one watch. A cross below $0.98 on days 1–7 closes it as a hit. The watch otherwise expires after seven continuous days or remains unresolved on missing data. Each crossing from at least $0.98 to below it is counted, even during repeated fluctuations. Daily price marks are unverified against other venues. Run node --test test/evidence.test.mjs to reproduce counts.

## Validation audit · December 12, 2026

The original 15 misses split into four daily jumps over the warning range, ten crossings while already inside it without an active watch, and one case after a missing previous reading (TerraUSD on May 7). A missing mark breaks continuity. This explains rule behaviour, not the market causes of the events.

Using only marks.json for tuning, we tested eleven watch thresholds from 0.982 to 0.998 with renewal every seven days while still in range. We maximized crossing F1 (twice hits divided by completed watches plus crossings) subject to no extra expired watches. We froze 0.984 before scoring the additional sets. Renewals also allow a watch when data resumes. No alert counts as advance warning on its own day.

holdout0.json covers the same feed and assets in 2026 through December 11. holdout1.json covers seven other series on that feed in 2022–25. These are retrospective holdouts, not independent or preregistered trials. They start with empty history. Missing or zero prices are excluded. Dates with unavailable outcomes remain unresolved. The seven-day stable-history breakdown was added after seeing the results to expose repeat crossings. It is diagnostic. Run npm test to reproduce the archived comparisons, or node scripts/validate.mjs PATH_TO_DEFiLLAMA_JSON for a fresh export from https://stablecoins.llama.fi/stablecoinprices (revisions possible).

hourly.json stores column five of Binance [January](https://data.binance.vision/data/spot/monthly/klines/TUSDUSDT/1h/TUSDUSDT-1h-2024-01.zip) and [February](https://data.binance.vision/data/spot/monthly/klines/TUSDUSDT/1h/TUSDUSDT-1h-2024-02.zip) 2024 hourly candles in UTC order. Each close becomes usable at hour end. The 168-hour candidate missed the first crossing in the January 18 00:00 UTC candle. The baseline caught none. This selected case uses another venue and quote currency, not a direct USD replication.

Forward observations use the prior completed UTC mark when retrieved. The first file is a baseline only. Run node scripts/forward.mjs FEED_JSON PRIOR_RECORDS... once per UTC day. Retain the first observation per day and never backfill missing days. The script scores by collection day. Daily labels cannot establish intraday lead or guaranteed action time. Only a warning recorded before a later observed crossing is eligible for prospective credit. No money is moved.
