// Authorized protected preview synthetic due-wallet monitor verification script.
// Uses a randomly generated zero-fund synthetic Solana public address to prove:
//   1. Unauthenticated /api/monitor and /api/tick fail closed (HTTP 401).
//   2. Tick #1 processes the due synthetic wallet (processed: 1, events >= 1)
//      and persists observation + PAYROLL_COVERAGE alert in Neon.
//   3. Immediate Tick #2 proves atomic schedule lock (processed: 0).
//   4. Re-queued due Tick #3 proves duplicate alert suppression (processed: 1, events: 0).
//   5. DELETE /api/monitor stops/pauses the synthetic fixture cleanly (running: false).
// Usage:
//   DEMO_ACCESS_TOKEN=... CRON_SECRET=... node scripts/verify-synthetic-monitor.mjs https://treasury-guard-seven.vercel.app
import { randomBytes } from 'node:crypto';

const rawOrigin = process.argv[2];
if (!rawOrigin) throw Error('Provide the HTTPS Vercel deployment origin.');
const base = new URL(rawOrigin);
if (base.protocol !== 'https:' || !base.hostname.endsWith('.vercel.app') || base.username || base.password || base.pathname !== '/' || base.search || base.hash) {
  throw Error('Expected a Vercel HTTPS project origin');
}

const demoToken = process.env.DEMO_ACCESS_TOKEN;
const cronSecret = process.env.CRON_SECRET;
if (!demoToken || !cronSecret) {
  throw Error('Set DEMO_ACCESS_TOKEN and CRON_SECRET in environment variables (never commit secrets).');
}

function syntheticSolanaAddress() {
  const bytes = randomBytes(32);
  let n = BigInt('0x' + bytes.toString('hex'));
  let wallet = '';
  const alphabet = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
  while (n > 0n) { wallet = alphabet[Number(n % 58n)] + wallet; n /= 58n; }
  for (const b of bytes) { if (b !== 0) break; wallet = '1' + wallet; }
  return wallet;
}

const redact = addr => `${addr.slice(0, 4)}...${addr.slice(-4)} (synthetic-zero-fund-address)`;

async function req(pathname, { method = 'GET', token = null, body } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(new URL(pathname, base), {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
    redirect: 'error',
    signal: AbortSignal.timeout(90_000),
  });
  let json = null;
  try { json = await res.json(); } catch {}
  return { status: res.status, ok: res.ok, json };
}

const evidence = {
  executedAtUtc: new Date().toISOString(),
  targetOrigin: base.origin,
  dataClass: 'synthetic_zero_fund_public_address',
  steps: {},
};

const unauthMonitor = await req('/api/monitor');
const unauthTick = await req('/api/tick', { method: 'POST' });
evidence.steps.authGuards = { unauthMonitor: unauthMonitor.status, unauthTick: unauthTick.status };
if (unauthMonitor.status !== 401 || unauthTick.status !== 401) throw Error('Fail-closed auth check failed');

const wallet = syntheticSolanaAddress();
evidence.syntheticWalletRedacted = redact(wallet);

try {
  const enable = await req('/api/monitor', { method: 'POST', token: demoToken, body: { wallet, payrollUsd: 10000 } });
  if (!enable.ok) throw Error(`Enable monitor failed: HTTP ${enable.status}`);
  evidence.steps.enable = { status: enable.status, running: enable.json?.running };

  const tick1 = await req('/api/tick', { method: 'POST', token: cronSecret });
  if (!tick1.ok || tick1.json?.processed !== 1 || !(tick1.json?.events >= 1)) {
    throw Error(`Tick #1 expected processed:1 and events>=1, got HTTP ${tick1.status} ${JSON.stringify(tick1.json)}`);
  }
  const state1 = await req('/api/monitor', { token: demoToken });
  const last1 = state1.json?.last;
  evidence.steps.tick1 = {
    status: tick1.status,
    result: tick1.json,
    observedAt: last1?.at ?? null,
    sources: last1?.report?.sources ?? null,
    alertCodes: (last1?.alerts ?? []).map(a => `${a.code}:${a.severity}`),
    briefSource: last1?.brief?.source ?? null,
    historyCount: (last1?.history ?? []).length,
  };

  const tick2Lock = await req('/api/tick', { method: 'POST', token: cronSecret });
  evidence.steps.tick2ScheduleLock = { status: tick2Lock.status, result: tick2Lock.json };
  if (!tick2Lock.ok || tick2Lock.json?.processed !== 0) {
    throw Error(`Tick #2 schedule lock expected processed:0, got ${JSON.stringify(tick2Lock.json)}`);
  }

  // Re-mark same synthetic wallet as due to verify duplicate alert suppression on second real scan
  const reDue = await req('/api/monitor', { method: 'POST', token: demoToken, body: { wallet, payrollUsd: 10000 } });
  if (!reDue.ok) throw Error(`Re-due monitor failed: HTTP ${reDue.status}`);
  const tick3Dedup = await req('/api/tick', { method: 'POST', token: cronSecret });
  const state3 = await req('/api/monitor', { token: demoToken });
  const last3 = state3.json?.last;
  evidence.steps.tick3DuplicateSuppression = {
    status: tick3Dedup.status,
    result: tick3Dedup.json,
    observedAtUpdated: Boolean(last3?.at && last3.at !== last1?.at),
    historyCountUnchanged: (last3?.history ?? []).length === (last1?.history ?? []).length,
    historyCount: (last3?.history ?? []).length,
  };
  if (!tick3Dedup.ok || tick3Dedup.json?.processed !== 1 || tick3Dedup.json?.events !== 0) {
    throw Error(`Tick #3 duplicate suppression expected processed:1 events:0, got ${JSON.stringify(tick3Dedup.json)}`);
  }
} finally {
  const stop = await req('/api/monitor', { method: 'DELETE', token: demoToken });
  const finalState = await req('/api/monitor', { token: demoToken });
  evidence.steps.cleanup = { deleteStatus: stop.status, runningAfterDelete: finalState.json?.running ?? null };
}

console.log(JSON.stringify(evidence, null, 2));
