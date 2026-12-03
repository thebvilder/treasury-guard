# Treasury Guard — 3-minute demonstration

**Opening image:** Payroll covered, $26,000 total treasury, $11,000 money available for payroll, $10,000 payroll due. Label the scenario as simulated throughout.

| Time | Screen direction | Narration |
|---|---|---|
| 0:00–0:20 | Open healthy scenario, focus on current coverage | “Imagine you run a business that holds its treasury on Solana. Payroll is due, and your dashboard says you have enough money. But what happens if market conditions change before payday?” |
| 0:20–0:40 | Introduce Treasury Guard; show policy status and allocation | “Treasury Guard is an autonomous, read-only treasury risk agent. It turns on-chain balances and CoinGecko market intelligence into business-level alerts against the policies you define.” |
| 0:40–1:15 | Select Early warning; show 110% current coverage and 93.5% stressed coverage | “Here, the business still has 110% payroll coverage. Under this hypothetical shock, coverage falls to 93.5%. Treasury Guard raises an early warning before the modeled shortfall becomes reality. This is a stress scenario, not a price prediction.” |
| 1:15–1:40 | Select Payroll shortfall; show 91.3% current coverage and alert timeline | “If the modeled price shock occurs, current coverage falls below policy and the agent escalates. We can see the warning, escalation and history without ever moving funds.” |
| 1:40–2:05 | Show protected live preview with an approved public demo wallet; enter token off-screen | “The real data path reads native SOL and SPL balances through Solana RPC and retrieves timestamped prices and pool-reserve context from CoinGecko. Unknown prices remain unknown. Liquidity screening is not an executable quote.” |
| 2:05–2:35 | Show successful GitHub Actions run and evidence; never show secrets | “GitHub Actions triggers the hosted scan, the deterministic engine detects risk, the model prioritizes bounded findings, and Neon persists the observations. Here is a real successful workflow invocation and stored result. The model has no transaction or signing tools.” |
| 2:35–2:55 | Return to dashboard; show GitHub and live URL | “Treasury Guard is built for businesses that need to see their exposure before it becomes a crisis. This is an independent, read-only hackathon MVP; the next step is secure multi-tenant onboarding.” |
| 2:55–3:00 | Title and project URL | “Treasury Guard. Risk, before it becomes a crisis.” |

Keep footage under three minutes. Capture the public demo and technical evidence directly from the tested app. Do not expose environment variables, API keys, access tokens or a personal treasury address.
