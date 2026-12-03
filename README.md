# Treasury Guard — initial checkpoint
Solana treasury risk intelligence for businesses. Long Tail AI Agents track.
This is an early risk-engine implementation, not a working hackathon submission.
## Run
Install Node.js 20+ and run `npm test`. No dependencies needed for the engine.
## Product
- Read-only wallet monitoring, market valuations, concentration, liquidity and payroll stress.
- Configurable risk policies; autonomous alerts; grounded explanations, no custody or trading.
- CoinGecko Analyst API will supply market data; Solana RPC will supply native and SPL balances. The CoinGecko client is implemented and mock-tested; live market data and read-only Solana RPC are verified. Solana mint-address pricing is now implemented and live-tested with USDC. Unknown or stale token prices remain unpriced.
- The combined treasury scan and reserve stress checks are mock-tested. Next.js UI, PostgreSQL persistence, recurring scans, pool-level liquidity analysis and AI explanation layer are pending.
## Demo
A founder has payroll due. Current eligible reserves cover payroll, but a clearly labelled hypothetical shock can reveal a potential shortfall. The engine generates an alert before current coverage falls below policy. Scenario results are not forecasts. Stablecoin eligibility is configurable and does not establish liquidity or guaranteed redemption.
## Security
No private keys, signing, transactions or token approvals. Keep all API credentials server-side. Missing prices must remain unknown, not zero-valued in an apparently complete report.

## Configure CoinGecko locally
Run `./setup-coingecko.command` in a Mac Terminal. Paste the key into the hidden prompt. The script writes a private .env file and tries a live market-data request. Never share .env or commit it.

## Local preview and monitor
Run `./start-dashboard.command` and open http://127.0.0.1:8787. The default scenario is deliberately simulated, and a live scan accepts a public wallet address. The loopback preview is not the production Next.js app and should never be exposed to the internet.
Copy policy.example.json to policy.local.json, set a public wallet address and desired policy, then run `node --env-file=.env scripts/watch.mjs policy.local.json`. Add --once for a single scan. The recurring runner stores local state under .local-state and deduplicates alert transitions. It stops when its process stops.
The AI explanation module uses a bounded subset of deterministic findings, with no wallet addresses or credentials sent in the prompt. If the model is unavailable, explicitly labeled rule-based findings remain visible. Groq is the verified live AI provider via setup-groq.command (AI_PROVIDER=groq); OpenAI remains optional and is never automatically used as fallback. Model ranking is bounded; explanations use deterministic fact-specific wording. Provider rate limits apply.
The dashboard has Start/Stop monitoring and an autonomous three-stage, explicitly simulated scenario.
The PostgreSQL schema draft is in db/schema.sql. Not yet applied or verified; tenant authentication, application roles, RLS policies and deployment are pending.

## Hosted hackathon preview
Prerequisites: Node.js 20.9+ and npm. Install with `npm ci`, test with `npm test`, run `npm run dev`, and compile with `npm run build`. Public demo mode is a deterministic fictional treasury scenario; live scans and monitoring require a private preview access token. This is a single-operator preview, not production multi-tenant software.
Run `node scripts/generate-preview-secrets.mjs` locally to generate a dedicated preview token and scheduler secret. Never commit or share .env. Configure the following server-side environment variables on the deployment platform: DATABASE_URL, COINGECKO_API_KEY, AI_PROVIDER=groq, GROQ_API_KEY, DEMO_ACCESS_TOKEN and CRON_SECRET. OPENAI_API_KEY is optional and not required for the chosen provider.
Initialize the development database once using `node --env-file=.env scripts/check-database.mjs`; it applies the schema and verifies a synthetic scan and alert round trip, cleaning up its own test fixture.
Vercel Hobby cron has daily frequency limits. The included GitHub Actions workflow instead requests the authenticated /api/tick endpoint every five minutes, subject to GitHub scheduling delays and quotas. Configure repository variable TREASURY_GUARD_URL and secret CRON_SECRET, matching the deployment. The workflow is disabled by default until TREASURY_GUARD_MONITOR_ENABLED=true is explicitly set after checking the development monitor entries. Enabling the monitor in the app stores an active wallet policy in Neon. The public demo does not call AI or external APIs. Live preview requires the private access token.
Do not use with real customers until independent tenant auth, isolation, privacy review, and rate-limit/security testing have been completed.
