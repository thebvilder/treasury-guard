# Treasury Guard architecture overview
Baseline summarized from README; confirm against implementation before changing architecture.
- Next.js UI and server endpoints; public fictional scenario executes locally using shared deterministic risk engine.
- Protected live mode: read-only Solana RPC for balances and CoinGecko for timestamped valuations and observed pool-reserve exposure. Identify assets by mint. Unknown prices remain unknown.
- Deterministic risk engine assesses payroll, liquidity and concentration against configured policies. Groq may prioritize findings or interpret unclear questions with opt-in and limits; model output cannot invent financial figures.
- Neon PostgreSQL stores monitors, scans and alert transitions; authenticated scheduler endpoint is called from GitHub Actions. Server-side credentials only. Local runner is also available.
- Trust boundaries: browser demo vs authenticated preview; server vs providers; database vs app credentials. No signing, custody, transfers or actual enforcement.
- Current limitation: single-operator hackathon preview, not multi-tenant production; tenant auth, isolation/RLS, audited enforcement if needed and privacy/security testing are future gates. Document actual evidence in docs/VERIFICATION.md.
