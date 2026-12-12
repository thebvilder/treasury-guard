# Treasury Guard
Solana treasury risk intelligence for businesses. Long Tail AI Agents track.
Live hackathon preview: https://treasury-guard-seven.vercel.app/
Original narrated demo video (2m 44s, BVILDER LABS): https://youtu.be/6OdWlZjrTeI

This is a working single-operator preview; it is not a production multi-tenant financial service.
## Judge walkthrough · December 12

1. [Compare two real scans](https://treasury-guard-seven.vercel.app/proof). Replay [finalized Solana balances and CoinGecko quotes](research/proof.json) through the same alert comparison code. The $600 threshold is fictional. No wallet connection or API key is needed for this replay.
2. [Open the dashboard](https://treasury-guard-seven.vercel.app/). Compare $1,500 and $500 expenses against $11,000 set aside for $10,000 payroll. Inspect the decision packet. Select the early warning stage, then change the payment outlook and provider access slider.
3. [Run the payment pilot](https://treasury-guard-seven.vercel.app/pilot) with fictional numbers. Compare a judgment with the first uncovered date. The local export excludes amounts.
4. [Inspect the research](https://treasury-guard-seven.vercel.app/research#audit). Look for missed first drops and the live 50-wallet balance check. The experimental price rule stays outside live alerts.

### Work built from December 1

The hackathon build includes Solana wallet reads, CoinGecko valuation and pool checks, a policy engine, scheduled monitoring, optional model ranking, decision packets, the evidence replay and the local payment pilot. The public fictional scenario is separate from the protected operator mode. The [recorded scan replay](app/proof/page.jsx) runs without a model using the deterministic fallback. Test it with `node --test test/proof.test.mjs`.

## Run
Install Node.js 20.9+ and npm, then run `npm ci` and `npm test`.
## Quick start — public demo without credentials

```bash
npm ci
npm test
npm run dev
```
Open http://localhost:3000 and select See how it works. The three illustrative scenario stages work without external API credentials. For protected live mode, configure the variables listed in .env.example.

## Product
- Read-only wallet monitoring, market valuations, concentration, liquidity and payroll stress.
- Configurable risk policies; autonomous alerts; grounded explanations, no custody or trading.
- CoinGecko Analyst API supplies market data; Solana RPC supplies native and SPL balances. The CoinGecko client is implemented and mock-tested; live market data and read-only Solana RPC are verified. Solana mint-address pricing is now implemented and live-tested with USDC. Unknown or stale token prices remain unpriced.
- The combined treasury scan, pool-reserve exposure screen, risk engine, Next.js UI, Groq ranking and PostgreSQL persistence are implemented. Hosted live scan and authenticated scheduled endpoint were verified with a synthetic address. See [verification evidence](docs/VERIFICATION.md). The recurring GitHub workflow has been configured and three Actions requests succeeded; their logs returned processed:0.
## Demo
A founder has payroll due. Current eligible reserves cover payroll, but a clearly labelled hypothetical shock can reveal a potential shortfall. The engine generates an alert before current coverage falls below policy. Scenario results are not forecasts. Stablecoin eligibility is configurable and does not establish liquidity or guaranteed redemption.
## Security
No private keys, signing, transactions or token approvals. Keep all API credentials server-side. Missing prices must remain unknown, not zero-valued in an apparently complete report.

## Configure CoinGecko locally
Run `./setup-coingecko.command` in a Mac Terminal. Paste the key into the hidden prompt. The script writes a private .env file and tries a live market-data request. Never share .env or commit it.

## Local preview and monitor
Run `./start-dashboard.command` and open http://127.0.0.1:8787. The default scenario is deliberately simulated, and a live scan accepts a public wallet address. The loopback preview is not the production Next.js app and should never be exposed to the internet.
Copy policy.example.json to policy.local.json, set a public wallet address and desired policy, then run `node --env-file=.env scripts/watch.mjs policy.local.json`. Add --once for a single scan. The recurring runner uses Neon when DATABASE_URL is configured, otherwise local state under .local-state; it deduplicates alert transitions. It stops when its process stops.
The AI explanation module uses a bounded subset of deterministic findings, with no wallet addresses or credentials sent in the prompt. If the model is unavailable, explicitly labeled rule-based findings remain visible. Groq is the verified live AI provider via setup-groq.command (AI_PROVIDER=groq); OpenAI remains optional and is never automatically used as fallback. Model ranking is bounded; explanations use deterministic fact-specific wording. Provider rate limits apply.
The dashboard has Start/Stop monitoring and an autonomous three-stage, explicitly simulated scenario.
The PostgreSQL schema is in db/schema.sql. Applied and verified against the development database; tenant authentication, independent application roles and RLS policies remain pending.

## Hosted hackathon preview
Prerequisites: Node.js 20.9+ and npm. Install with `npm ci`, test with `npm test`, run `npm run dev`, and compile with `npm run build`. Public demo mode is a deterministic fictional treasury scenario; live scans and monitoring require a private preview access token. This is a single-operator preview, not production multi-tenant software.
Run `node scripts/generate-preview-secrets.mjs` locally to generate a dedicated preview token and scheduler secret. Never commit or share .env. Configure the following server-side environment variables on the deployment platform: DATABASE_URL, COINGECKO_API_KEY, AI_PROVIDER=groq, GROQ_API_KEY, DEMO_ACCESS_TOKEN and CRON_SECRET. OPENAI_API_KEY is optional and not required for the chosen provider.
Initialize the development database once using `node --env-file=.env scripts/check-database.mjs`; it applies the schema and verifies a synthetic scan and alert round trip, cleaning up its own test fixture.
Vercel Hobby cron has daily frequency limits. The included GitHub Actions workflow instead requests the authenticated /api/tick endpoint every five minutes, subject to GitHub scheduling delays and quotas. Configure repository variable TREASURY_GUARD_URL and secret CRON_SECRET, matching the deployment. The workflow is disabled by default in a fresh install; set TREASURY_GUARD_MONITOR_ENABLED=true after checking development monitor entries. The deployed hackathon project has been enabled and manually dispatched. Enabling the monitor in the app stores an active wallet policy in Neon. The public demo starts and changes scenarios locally without external APIs. Optional unclear-question interpretation uses Groq behind a global daily cap; it is off by default. Live preview requires the private access token.
Do not use with real customers until independent tenant auth, isolation, privacy review, and rate-limit/security testing have been completed.

## Evidence
The original 28 automated tests passed; subsequent product changes expand automated coverage. The public site, simulated demo, protected live API, and a manually invoked hosted scheduled endpoint were verified. The synthetic monitor is disabled and its history preserved. The default public demo is deterministic and free of provider usage; the private live path uses actual data and Groq ranking. Three GitHub Actions requests completed successfully (runs #1, #3, and #4). A December 5 log review confirmed processed:0 for each. Earlier separately recorded hosted scan evidence is not proof of processing by these workflow runs.


## How CoinGecko API is used
- Pro Simple Price endpoint: timestamped SOL and known-token valuations, market cap, volume and change.
- Token Price by Contract Addresses: Solana mint-address valuations, not ticker matching.
- Onchain Top Pools by Token Address: observed reserve exposure screening, not executable liquidity.
- Data freshness and missing values are explicit. [Powered by CoinGecko API](https://www.coingecko.com/en/api/).

## How Solana is used
- Read-only getBalance and getTokenAccountsByOwner for SPL and Token-2022.
- Token identity comes from mint addresses; frozen token amounts are excluded from eligible reserves.
- No private keys, transactions, signing, custody or payments.

## Judge walkthrough (3-minute evaluation path)
1. **Payroll reserve baseline:** Open the public preview (`https://treasury-guard-seven.vercel.app/`). The example business holds $26,000 total ($15,000 SOL + $11,000 USDC), with only USDC designated as payroll-eligible against a $10,000 payday (`110.0%` coverage, $1,000 headroom).
2. **Real data provenance & missing-price discipline:** Review the **Auditable Decision Packet** inside *Protect staff pay*. Demo mode is explicitly labeled as an illustrative simulation with no live timestamp; live read-only scans record exact Solana RPC + CoinGecko sources and UTC timestamps, never value missing or stale prices at $0, and treat pool reserves strictly as screening proxies.
3. **Hypothetical stress test:** Select **02 Early warning** (`15%` hypothetical USDC drop → `93.5%` projected coverage) and **03 Not enough for staff pay** (`$0.83` USDC → `91.3%` coverage, $870 shortfall). Scenarios are labeled simulations, not forecasts.
4. **Proactive alert trail:** Inspect **Problems and what to check** and **Past warnings** to trace alert transitions (`NEW`, `LEVEL CHANGED`, `FIXED`) and deterministic vs AI-prioritized recommendations.
5. **Deterministic approval decision packet:** Test spending **$1,500** (`POLICY WOULD BLOCK`, `95.0%` post-expense coverage, $500 shortfall) versus **$500** (`ELIGIBLE FOR HUMAN REVIEW`, `105.0%` post-expense coverage). Copy the structured JSON decision packet to inspect provenance, risk drivers, safe next steps, and the explicit human approval boundary.
6. **Honest limitations:** Single-operator hackathon preview; read-only analysis with zero signing, custody, or automated transfers; recurring GitHub Actions scheduling is best-effort (`processed: 0` when no wallet is due); live active due-wallet processing (`TG-WIN-001-A`: `processed: 1`, immediate lock `processed: 0`, re-due deduplication `events: 0`, and `fullyAbsent: true` cleanup) was verified on an isolated Neon branch (`tg-synthetic-fixture-iso`, least-privilege RLS role) — see [docs/VERIFICATION.md](docs/VERIFICATION.md).

## Screenshots
All three images are fresh captures of the updated public simulated demo (including the Auditable Decision Packet).

| Healthy reserves | Early warning | Modeled breach |
|---|---|---|
| ![Healthy reserves](docs/screenshots/01-healthy.jpg) | ![Early warning](docs/screenshots/02-early-warning.jpg) | ![Policy breach](docs/screenshots/03-policy-breach.jpg) |

## Build chronology
Treasury Guard was built during the Long Tail hackathon beginning 2 December 2026. The first public commits, verified deployment, 28 automated tests and workflow evidence were completed during the build window. No claim of preexisting production users.

### Ask Treasury Guard

The dashboard assistant explains the displayed treasury check, payroll coverage, alerts and hypothetical price drops in plain language. Public answers use deterministic calculations for payroll, reserves, proposed expenses, holdings, sources, risk, scenarios, definitions and supported follow-ups. Optional Groq interpretation handles unclear questions, with a shared daily allowance and local fallback. Private preview supports the same opt-in interpretation. It never generates financial figures with the model, submits transactions or predicts market prices.

### Protected reserves (policy simulation)

Test a proposed expense against a minimum payroll reserve, see how much remains, and simulate finance-team approval for compliant demo payments. The simulator blocks plans below the reserve minimum; it does not enforce wallet restrictions, lock funds, execute transfers, or persist approvals. Actual enforcement requires a separately audited wallet-policy or smart-contract integration.

## Performance and verification
The fictional dashboard calculates its starting state and all three scenarios locally from the shared risk engine. There are zero demo API requests for initial render or scenario switching. The live wallet scan remains a real authenticated Solana/CoinGecko request. Public AI interpretation is optional, capped daily using a shared Neon counter, and never receives wallet holdings or keys. Only the question text is sent with opt-in.

Baseline verification (5 Dec 2026): 48 automated tests passed from clean commit c1059d3, and the production build succeeded. The deployed public interface was exercised for spending headroom, blocked and allowable expenses, a contextual follow-up, the early-warning scenario, a real optional Groq interpretation, and the critical payroll answer. The public demo uses no network for its scenario calculations. These are not customer outcomes or a benchmark of full browser load speed.

## Historical replay

Open /research for a read-only, fixed Solana sample and an interactive 2023 USDC payroll scenario. [Methods, evidence and limitations](research/README.md).

## Payment outlook and wallet activity

The dashboard models 365 days of recurring payroll plus one immediate expense. Defaults are 14 days to payroll, every 30 days thereafter and zero other spend. Inputs only affect the browser scenario. The first gap is conditional on fixed balances before expenses, constant marks and no inflows. Incomplete eligible pricing blocks the projection.

Scheduled monitoring stores up to 96 absolute native SOL balance changes in the scan report. It needs 12 prior intervals lasting 4–10 minutes each. A decline must reach both 1 SOL and 25% and exceed three times the prior median absolute change. These exploratory thresholds require prospective validation. Repeated active findings share one alert key. A resolved change means the latest interval stopped meeting the rule, without implying recovery of funds. One-off scans have no baseline.

## Decision tools and optional notifications

The dashboard compares payment timing before and after spending. It measures direct USDC reserve exposure and models a user-selected fraction becoming inaccessible across eligible reserves. This is a sensitivity test. It cannot discover hidden issuer or protocol dependencies. The March replay uses daily market marks with fictional obligations. Dashboard scenario edits stay local and do not update the scheduled policy.

The first successful scheduled scan per UTC day records a policy summary. New or escalated findings can trigger additional messages. External delivery defaults off. Configure only approved server-side destinations on the monitoring deployment. Set TG_SEND_ENABLED=true with one or more of these groups.

- Slack uses TG_SLACK_URL (incoming webhook).
- Telegram uses TG_BOT_TOKEN and TG_CHAT_ID.
- Resend uses TG_RESEND_KEY, TG_FROM (verified sender) and TG_TO.

Amounts and policy findings go to every configured destination. No private keys are required. Inspect the authenticated tick response for per-channel success. Delivery is best effort after scan persistence. Failed sends are not retried automatically. No scheduled report is sent without an active monitor and successful tick.
