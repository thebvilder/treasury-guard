import test, {describe} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {getMarketData, getTokenMarketData} from '../src/coingecko.mjs';
import {getWallet, USDC_MINT} from '../src/solana.mjs';
import {scanTreasury} from '../src/treasury.mjs';
import {evaluate} from '../src/risk.mjs';
import {reservePlan, parseUsd} from '../src/reserves.mjs';
import {getPoolDepth, assessLiquidity} from '../src/liquidity.mjs';
import {monitorOnce} from '../src/monitor.mjs';
import {createScheduler} from '../src/scheduler.mjs';
import {hostedTick} from '../src/hosted-monitor.mjs';
import {databaseStore} from '../src/database.mjs';
import {explainScan} from '../src/agent.mjs';
import {answerQuestion} from '../src/assistant.mjs';
import {POST as hostedScanPost} from '../app/api/scan/route.js';
import {POST as hostedMonitorPost} from '../app/api/monitor/route.js';
import {POST as hostedAssistantPost} from '../app/api/assistant/route.js';

const WALLET = '11111111111111111111111111111111';
const ALT_MINT = 'So11111111111111111111111111111111111111112';
const BASE_POLICY = {payrollUsd: 10000, maxConcentration: 0.6, minPayrollCoverage: 1};
const NOW = 1700000000000;

const splItem = (mint, amount, decimals = 6, state = 'initialized', owner = WALLET) => ({
  account: {data: {parsed: {info: {owner, mint, state, tokenAmount: {amount, decimals}}}}}
});

const sleep = ms => new Promise(r => setTimeout(r, ms));

describe('TG-QA-002 adversarial regressions (verified on P0 release candidate)', () => {
  // 1. Stale & missing prices
  test('stale, future-skewed, zero, negative, NaN, Infinity, or string CoinGecko prices are never treated as valid or zero', async () => {
    const ids = ['a-zero', 'b-neg', 'c-str', 'd-nan', 'e-inf', 'f-future', 'g-old', 'h-nots', 'i-fresh'];
    const payload = {
      'a-zero': {usd: 0, last_updated_at: NOW / 1000},
      'b-neg': {usd: -10, last_updated_at: NOW / 1000},
      'c-str': {usd: '150', last_updated_at: NOW / 1000},
      'd-nan': {usd: Number.NaN, last_updated_at: NOW / 1000},
      'e-inf': {usd: Number.POSITIVE_INFINITY, last_updated_at: NOW / 1000},
      'f-future': {usd: 100, last_updated_at: NOW / 1000 + 61},
      'g-old': {usd: 100, last_updated_at: NOW / 1000 - 301},
      'h-nots': {usd: 100, last_updated_at: null},
      'i-fresh': {usd: 100, last_updated_at: NOW / 1000 - 10}
    };
    const quotes = await getMarketData(ids, {
      key: 'test-key',
      now: NOW,
      fetcher: async () => ({ok: true, json: async () => payload})
    });
    const byId = new Map(quotes.map(q => [q.id, q]));
    for (const bad of ['a-zero', 'b-neg', 'c-str', 'd-nan', 'e-inf']) {
      assert.equal(byId.get(bad).priceUsd, null, bad + ' must stay null');
      assert.equal(byId.get(bad).status, 'missing');
    }
    for (const stale of ['f-future', 'g-old', 'h-nots']) {
      assert.equal(byId.get(stale).priceUsd, null, stale + ' must stay null');
      assert.equal(byId.get(stale).status, 'stale');
    }
    assert.equal(byId.get('i-fresh').priceUsd, 100);
    assert.equal(byId.get('i-fresh').status, 'fresh');
  });

  test('scanTreasury caps tokenReader at 300 mints and keeps unqueried mints explicitly unpriced', async () => {
    const holdings = [
      {id: 'native-sol', coinId: 'solana', units: 10, availableUnits: 10},
      {id: USDC_MINT, coinId: 'usd-coin', units: 11000, availableUnits: 11000}
    ];
    for (let i = 0; i < 305; i++) {
      holdings.push({id: 'mint-' + i, mint: 'mint-' + i, coinId: null, units: 1, availableUnits: 1});
    }
    const batches = [];
    const report = await scanTreasury(WALLET, BASE_POLICY, {
      walletReader: async () => ({wallet: WALLET, holdings, observedAt: '2026-12-05T00:00:00Z', slots: [1, 1, 1]}),
      coinReader: async () => [
        {id: 'solana', status: 'fresh', priceUsd: 150},
        {id: 'usd-coin', status: 'fresh', priceUsd: 1}
      ],
      tokenReader: async mints => {
        batches.push(mints.length);
        return mints.map(m => ({id: m, status: 'fresh', priceUsd: 1}));
      }
    });
    assert.deepEqual(batches, [100, 100, 100]);
    assert.equal(report.incomplete, true);
    assert.equal(report.reserveIncomplete, false);
    assert.equal(report.positions.find(p => p.id === 'mint-304').priceUsd, null);
    assert.equal(report.positions.find(p => p.id === 'mint-304').priceStatus, 'unpriced');
    assert.ok(report.alerts.some(a => a.code === 'UNPRICED_ASSET'));
  });

  test('reservePlan and assistant fail closed when reserve pricing is incomplete', () => {
    const report = evaluate(
      [
        {id: 'native-sol', symbol: 'SOL', units: 100, availableUnits: 100, priceUsd: 150, shock: 0.25, payrollEligible: false},
        {id: USDC_MINT, symbol: 'USDC', units: 11000, availableUnits: 11000, priceUsd: null, shock: 0.15, payrollEligible: true}
      ],
      BASE_POLICY
    );
    assert.equal(report.reserveIncomplete, true);
    assert.equal(report.coverage, null);
    assert.equal(report.stressedCoverage, null);
    assert.equal(reservePlan(report, '10000', '500').decision, 'unknown');
    const scan = {demo: false, payrollUsd: 10000, report, alerts: report.alerts};
    assert.match(answerQuestion('Can I cover payroll?', scan), /cannot be confirmed/i);
    assert.match(answerQuestion('How much can I spend?', scan), /cannot be verified/i);
    assert.match(answerQuestion('Can I spend $500?', scan), /cannot be verified/i);
    assert.match(answerQuestion('What if USDC drops by 20%?', scan), /Some prices are missing/i);
  });

  // 2. Frozen & ineligible reserves
  test('100% frozen USDC and uninitialized accounts are excluded from eligible reserves and trigger critical PAYROLL_COVERAGE', async () => {
    const fetcher = async (_, opts) => {
      const b = JSON.parse(opts.body);
      const value =
        b.id === 1
          ? 200_000_000_000
          : b.id === 2
            ? [splItem(USDC_MINT, '11000000000', 6, 'frozen'), splItem(USDC_MINT, '5000000000', 6, 'uninitialized')]
            : [splItem(ALT_MINT, '1000000000', 6, 'initialized')];
      return {ok: true, json: async () => ({id: b.id, result: {context: {slot: 42}, value}})};
    };
    const report = await scanTreasury(WALLET, BASE_POLICY, {
      walletReader: w => getWallet(w, {fetcher}),
      coinReader: async () => [
        {id: 'solana', status: 'fresh', priceUsd: 150},
        {id: 'usd-coin', status: 'fresh', priceUsd: 1}
      ],
      tokenReader: async () => [{id: ALT_MINT, status: 'fresh', priceUsd: 100}]
    });
    const usdc = report.positions.find(p => p.id === USDC_MINT);
    assert.equal(usdc.units, 16000);
    assert.equal(usdc.availableUnits, 0);
    assert.equal(usdc.reserveValue, 0);
    assert.equal(report.reserve, 0);
    assert.equal(report.coverage, 0);
    assert.ok(report.alerts.some(a => a.code === 'PAYROLL_COVERAGE' && a.severity === 'critical'));
    assert.equal(reservePlan(report, '10000', '1').decision, 'blocked');
  });

  test('volatile/illiquid ineligible assets never satisfy payroll reserve or spending headroom', () => {
    const report = evaluate(
      [
        {id: 'native-sol', symbol: 'SOL', units: 1000, availableUnits: 1000, priceUsd: 200, shock: 0.25, payrollEligible: false},
        {id: ALT_MINT, symbol: 'MEME', units: 1000000, availableUnits: 1000000, priceUsd: 0.5, shock: 0.8, payrollEligible: false},
        {id: USDC_MINT, symbol: 'USDC', units: 9000, availableUnits: 9000, priceUsd: 1, shock: 0.15, payrollEligible: true}
      ],
      BASE_POLICY
    );
    assert.equal(report.total, 709000);
    assert.equal(report.reserve, 9000);
    assert.equal(report.coverage, 0.9);
    assert.equal(reservePlan(report, '10000', '100').decision, 'blocked');
  });

  // 3. Decimal precision
  test('BigInt multi-account aggregation for 6-decimal USDC and 9-decimal SOL avoids binary float addition drift', async () => {
    const fetcher = async (_, opts) => {
      const b = JSON.parse(opts.body);
      const value =
        b.id === 1
          ? 300_000_001
          : b.id === 2
            ? [splItem(USDC_MINT, '100000', 6), splItem(USDC_MINT, '200000', 6)]
            : [splItem(ALT_MINT, '1', 9)];
      return {ok: true, json: async () => ({id: b.id, result: {context: {slot: 100}, value}})};
    };
    const snap = await getWallet(WALLET, {fetcher});
    assert.equal(snap.holdings[0].units, 0.300000001);
    assert.equal(snap.holdings[1].units, 0.3);
    assert.equal(snap.holdings[1].rawAmount, '300000');
    assert.equal(snap.holdings[2].units, 1e-9);
  });

  test('dust balances and parseUsd boundary values remain finite and exact', () => {
    const dustReport = evaluate(
      [{id: USDC_MINT, units: 0.000001, availableUnits: 0.000001, priceUsd: 1, shock: 0.15, payrollEligible: true}],
      BASE_POLICY
    );
    assert.equal(dustReport.reserve, 0.000001);
    assert.ok(Number.isFinite(dustReport.coverage) && dustReport.coverage > 0);
    assert.equal(reservePlan(dustReport, '10000', '0.01').decision, 'blocked');
    assert.equal(parseUsd('0.01'), 1);
    assert.equal(parseUsd('1000000000.00'), 100000000000);
    assert.equal(parseUsd('1000000000.01'), null);
    assert.equal(parseUsd('0.00'), null);
    assert.equal(parseUsd(' 500.5 '), 50050);
  });

  // 4. Simultaneous expenses & concurrent payroll commitments
  test('assistant refuses simultaneous multi-amount and non-USD expense prompts', () => {
    const scan = {
      demo: true,
      report: evaluate(
        [{id: 'usd-coin', symbol: 'USDC', units: 11000, availableUnits: 11000, priceUsd: 1, shock: 0.05, payrollEligible: true}],
        BASE_POLICY
      )
    };
    for (const q of [
      'Can I spend $500 and $600?',
      'Can I spend $500 for 2 vendors?',
      'Can I spend €500?',
      'Can I spend £500?',
      'Can I spend 500 USDC?',
      'Can I spend 500 SOL?'
    ]) {
      assert.match(answerQuestion(q, scan), /Enter one proposed expense in USD/i, 'Failed on: ' + q);
    }
  });

  test('concurrent expense evaluation requires deducting prior commitments to detect combined breach', () => {
    const report = {reserve: 11000, reserveIncomplete: false};
    const first = reservePlan(report, '10000', '600');
    assert.equal(first.decision, 'review');
    assert.equal(first.remaining, 10400);
    const secondAfterFirst = reservePlan({reserve: first.remaining, reserveIncomplete: false}, '10000', '600');
    assert.equal(secondAfterFirst.decision, 'blocked');
    assert.equal(secondAfterFirst.postGap, 200);
  });

  // 5. Duplicate scheduler events, idempotency & alert deduplication
  test('monitorOnce deduplicates repeated alerts, emits severity_changed, and blocks resolution under incomplete observation', async () => {
    let clock = 0;
    const now = () => '2026-12-05T00:00:0' + ++clock + 'Z';
    const warn = {code: 'PAYROLL_COVERAGE', severity: 'warning', coverage: 0.95};
    const crit = {code: 'PAYROLL_COVERAGE', severity: 'critical', coverage: 0.8};
    const poolAlert = {code: 'POOL_DEPTH_EXPOSURE', severity: 'warning', asset: ALT_MINT, ratio: 0.2};

    const s1 = await monitorOnce({
      wallet: WALLET,
      policy: BASE_POLICY,
      now,
      scanner: async () => ({positions: [{id: ALT_MINT, units: 100}], alerts: [warn], incomplete: false, reserveIncomplete: false}),
      liquidity: async () => ({results: [{asset: ALT_MINT, status: 'elevated'}], alerts: [poolAlert]})
    });
    assert.equal(s1.events.length, 2);
    assert.ok(s1.events.every(e => e.type === 'opened'));

    const s2 = await monitorOnce({
      wallet: WALLET,
      policy: BASE_POLICY,
      previous: s1,
      now,
      scanner: async () => ({positions: [{id: ALT_MINT, units: 100}], alerts: [warn], incomplete: false, reserveIncomplete: false}),
      liquidity: async () => ({results: [{asset: ALT_MINT, status: 'elevated'}], alerts: [poolAlert]})
    });
    assert.equal(s2.events.length, 0);

    const s3 = await monitorOnce({
      wallet: WALLET,
      policy: BASE_POLICY,
      previous: s2,
      now,
      scanner: async () => ({positions: [{id: ALT_MINT, units: 100}], alerts: [crit], incomplete: false, reserveIncomplete: false}),
      liquidity: async () => ({results: [{asset: ALT_MINT, status: 'elevated'}], alerts: [poolAlert]})
    });
    assert.equal(s3.events.length, 1);
    assert.equal(s3.events[0].type, 'severity_changed');

    const s4 = await monitorOnce({
      wallet: WALLET,
      policy: BASE_POLICY,
      previous: s3,
      now,
      scanner: async () => ({positions: [{id: ALT_MINT, units: 100}], alerts: [], incomplete: true, reserveIncomplete: true}),
      liquidity: async () => ({results: [{asset: ALT_MINT, status: 'unknown'}], alerts: []})
    });
    assert.equal(s4.events.length, 0);
    assert.equal(s4.alerts.length, 2);

    const s5 = await monitorOnce({
      wallet: WALLET,
      policy: BASE_POLICY,
      previous: s4,
      now,
      scanner: async () => ({positions: [{id: ALT_MINT, units: 100}], alerts: [], incomplete: false, reserveIncomplete: false}),
      liquidity: async () => ({results: [{asset: ALT_MINT, status: 'observed'}], alerts: []})
    });
    assert.equal(s5.events.length, 2);
    assert.ok(s5.events.every(e => e.type === 'resolved'));
    assert.equal(s5.alerts.length, 0);
  });

  test('scheduler retains last observation on transient outage and rejects duplicate start', async () => {
    let calls = 0;
    const sched = createScheduler({
      intervalMs: 15,
      monitor: async () => {
        calls++;
        if (calls === 1) return {at: '2026-12-05T00:00:00Z', alerts: [{code: 'CONCENTRATION', severity: 'warning'}], events: [{type: 'opened', key: 'k', alert: {code: 'CONCENTRATION', severity: 'warning'}}], report: {}};
        throw new Error('RPC 503');
      },
      explain: async () => ({source: 'deterministic rules', summary: 'ok', priorities: []})
    });
    try {
      sched.start(WALLET, BASE_POLICY);
      assert.throws(() => sched.start(WALLET, BASE_POLICY), /already active/);
      await sleep(55);
      const st = sched.state();
      assert.ok(calls >= 2);
      assert.equal(st.last.alerts.length, 1, 'Last successful alerts must be retained');
      assert.match(st.error, /last successful observations retained/i);
    } finally {
      sched.stop();
    }
  });

  test('hostedTick prevents duplicate work when atomic claim returns empty and databaseStore save uses idempotent ON CONFLICT', async () => {
    let claimed = false;
    const sql = {
      query: async () => {
        if (claimed) return [];
        claimed = true;
        return [{address: WALLET, policy: BASE_POLICY}];
      }
    };
    let saves = 0;
    const store = {load: async () => null, save: async () => { saves++; }};
    const monitor = async () => ({at: '2026-12-05T00:00:00Z', report: {}, liquidity: {}, alerts: [], events: []});
    const explain = async () => ({source: 'deterministic rules', summary: 'ok', priorities: []});
    const [r1, r2] = await Promise.all([
      hostedTick({sql, storeFactory: () => store, monitor, explain}),
      hostedTick({sql, storeFactory: () => store, monitor, explain})
    ]);
    assert.deepEqual([r1.processed, r2.processed].sort(), [0, 1]);
    assert.equal(saves, 1);

    const captured = [];
    const txSql = {
      query: (text, args) => ({text, args}),
      transaction: async stmts => { captured.push(...stmts); }
    };
    await databaseStore(txSql).save(
      WALLET,
      {at: '2026-12-05T00:00:00Z', report: {}, liquidity: {}, alerts: [], events: []},
      BASE_POLICY
    );
    assert.match(captured[1].text, /ON CONFLICT\(wallet_id,observed_at\) DO UPDATE/);
    assert.match(captured[1].text, /ON CONFLICT\(scan_id,alert_key,event_type\) DO NOTHING/);
  });

  // 6. Malformed provider responses
  test('CoinGecko rejects invalid JSON, arrays, null, and primitive payloads', async () => {
    for (const bad of [
      () => ({ok: true, json: async () => { throw new SyntaxError('Unexpected token <'); }}),
      () => ({ok: true, json: async () => []}),
      () => ({ok: true, json: async () => null}),
      () => ({ok: true, json: async () => 'ok'})
    ]) {
      await assert.rejects(getMarketData(['solana'], {key: 'k', now: NOW, fetcher: async () => bad()}));
    }
    const [proto] = await getMarketData(['constructor'], {
      key: 'k',
      now: NOW,
      fetcher: async () => ({ok: true, json: async () => ({})})
    });
    assert.equal(proto.priceUsd, null);
    assert.equal(proto.status, 'missing');
  });

  test('Solana RPC rejects error objects, mismatched id, negative/non-integer balances, wrong owner, invalid decimals, and decimal mismatch', async () => {
    const rpcCases = [
      async () => ({ok: true, json: async () => ({id: 1, error: {code: -32005, message: 'rate limit'}})}),
      async () => ({ok: true, json: async () => ({id: 999, result: {context: {slot: 1}, value: 0}})}),
      async () => ({ok: true, json: async () => ({id: 1, result: {context: {}, value: 0}})}),
      async (_, opts) => {
        const b = JSON.parse(opts.body);
        return {ok: true, json: async () => ({id: b.id, result: {context: {slot: 1}, value: b.id === 1 ? -1 : []}})};
      },
      async (_, opts) => {
        const b = JSON.parse(opts.body);
        return {ok: true, json: async () => ({id: b.id, result: {context: {slot: 1}, value: b.id === 1 ? 1.5 : []}})};
      },
      async (_, opts) => {
        const b = JSON.parse(opts.body);
        const val = b.id === 1 ? 0 : b.id === 2 ? [splItem(USDC_MINT, '100', 6, 'initialized', ALT_MINT)] : [];
        return {ok: true, json: async () => ({id: b.id, result: {context: {slot: 1}, value: val}})};
      },
      async (_, opts) => {
        const b = JSON.parse(opts.body);
        const val = b.id === 1 ? 0 : b.id === 2 ? [splItem(USDC_MINT, '100', 256)] : [];
        return {ok: true, json: async () => ({id: b.id, result: {context: {slot: 1}, value: val}})};
      },
      async (_, opts) => {
        const b = JSON.parse(opts.body);
        const val = b.id === 1 ? 0 : b.id === 2 ? [splItem(USDC_MINT, '100', 6), splItem(USDC_MINT, '100', 8)] : [];
        return {ok: true, json: async () => ({id: b.id, result: {context: {slot: 1}, value: val}})};
      }
    ];
    for (const fetcher of rpcCases) {
      await assert.rejects(getWallet(WALLET, {fetcher}));
    }
  });

  test('AI explainScan rejects malformed outputs and preserves critical alerts even beyond index 30', async () => {
    const alerts = Array.from({length: 31}, (_, i) => ({
      code: i === 30 ? 'PAYROLL_COVERAGE' : 'CONCENTRATION',
      severity: i === 30 ? 'critical' : 'warning',
      asset: 'A' + i
    }));
    for (const badContent of ['not-json', '{}', '{"priorityIndexes":[]}', '{"priorityIndexes":[0,0]}', '{"priorityIndexes":[0,1,2,3,4,5]}', '{"priorityIndexes":[-1]}', '{"priorityIndexes":[1.5]}']) {
      const r = await explainScan({alerts}, {
        provider: 'groq',
        key: 'k',
        fetcher: async () => ({ok: true, json: async () => ({choices: [{message: {content: badContent}}]})})
      });
      assert.equal(r.source, 'deterministic rules');
      assert.ok(r.priorities.some(p => p.severity === 'critical'));
    }
    const okRes = await explainScan({alerts}, {
      provider: 'groq',
      key: 'k',
      fetcher: async () => ({ok: true, json: async () => ({choices: [{message: {content: '{"priorityIndexes":[0]}'}}]})})
    });
    assert.equal(okRes.source, 'Groq model');
    assert.ok(okRes.priorities.some(p => p.code === 'PAYROLL_COVERAGE' && p.severity === 'critical'));
  });

  test('hosted assistant route rejects oversized questions and unauthorized non-demo requests', async () => {
    const tooLong = await hostedAssistantPost(new Request('https://example.test/api/assistant', {
      method: 'POST',
      headers: {'content-type': 'application/json'},
      body: JSON.stringify({question: 'a'.repeat(241), demo: true})
    }));
    assert.equal(tooLong.status, 400);

    const unauthLive = await hostedAssistantPost(new Request('https://example.test/api/assistant', {
      method: 'POST',
      headers: {'content-type': 'application/json'},
      body: JSON.stringify({question: 'Can I pay my team?', demo: false})
    }));
    assert.equal(unauthLive.status, 401);
  });

  // 7. Provider outages (500, 429, network errors & timeouts)
  test('Solana RPC, CoinGecko, Pool Depth, AI, and DB outages fail closed safely', async () => {
    await assert.rejects(getWallet(WALLET, {fetcher: async () => ({ok: false, status: 500})}), /HTTP 500/);
    await assert.rejects(getWallet(WALLET, {fetcher: async () => ({ok: false, status: 429})}), /HTTP 429/);
    await assert.rejects(getWallet(WALLET, {fetcher: async () => { throw new DOMException('timeout', 'AbortError'); }}), /timeout/);

    await assert.rejects(getMarketData(['solana'], {key: 'k', fetcher: async () => ({ok: false, status: 500})}), /CoinGecko HTTP 500/);
    await assert.rejects(getMarketData(['solana'], {key: 'k', fetcher: async () => ({ok: false, status: 429})}), /CoinGecko HTTP 429/);
    await assert.rejects(getTokenMarketData([USDC_MINT], {key: 'k', fetcher: async () => { throw new TypeError('fetch failed'); }}), /CoinGecko connection failed/);

    const liq = await assessLiquidity([{id: USDC_MINT, mint: USDC_MINT, value: 11000, units: 11000}], {
      reader: m => getPoolDepth(m, {key: 'k', fetcher: async () => ({ok: false, status: 429})})
    });
    assert.equal(liq.results[0].status, 'unknown');
    assert.equal(liq.alerts.length, 0);

    const scan = {alerts: [{code: 'PAYROLL_COVERAGE', severity: 'critical', coverage: 0.8}]};
    for (const fetcher of [
      async () => ({ok: false, status: 500}),
      async () => ({ok: false, status: 429}),
      async () => { throw new DOMException('timeout', 'AbortError'); }
    ]) {
      const brief = await explainScan(scan, {provider: 'groq', key: 'k', fetcher});
      assert.equal(brief.source, 'deterministic rules');
      assert.equal(brief.priorities[0].code, 'PAYROLL_COVERAGE');
      assert.ok(brief.note);
    }

    await assert.rejects(
      hostedTick({sql: {query: async () => { throw new Error('Neon connection refused'); }}}),
      /Neon connection refused/
    );
  });
});

describe('TG-QA-002 P0/P1 release fixes verification (0 todo, all passing)', () => {
  test('TG-QA-002-01a (P0): unpriced eligible reserve never reports $0.00 in assistant stress, compare, or holdings outputs', () => {
    const report = evaluate(
      [
        {id: 'native-sol', symbol: 'SOL', units: 100, availableUnits: 100, priceUsd: 150, shock: 0.25, payrollEligible: false},
        {id: USDC_MINT, symbol: 'USDC', units: 11000, availableUnits: 11000, priceUsd: null, shock: 0.15, payrollEligible: true}
      ],
      BASE_POLICY
    );
    const scan = {demo: false, payrollUsd: 10000, report, alerts: report.alerts};
    const stressReply = answerQuestion('What if prices drop?', scan);
    assert.doesNotMatch(stressReply, /\$0\.00/, 'Stress reply must not claim $0.00 when eligible reserve price is missing');
    assert.match(stressReply, /unknown because eligible asset prices are missing/i);
    const compareReply = answerQuestion('Compare current and stress', scan);
    assert.doesNotMatch(compareReply, /\$0\.00/, 'Compare reply must not claim $0.00 decline when reserve is unpriced');
    assert.match(compareReply, /unknown because eligible asset prices are missing/i);
    const holdingsReply = answerQuestion('What are my holdings?', scan);
    assert.doesNotMatch(holdingsReply, /\$0\.00/, 'Holdings reply must not claim $0.00 approved for payroll when reserve is unpriced');
    assert.match(holdingsReply, /Eligible payroll reserve is unknown/i);
  });

  test('TG-QA-002-01b (P0): dashboard KPI cards guard reserve and stressedReserve on r?.reserveIncomplete', async () => {
    const pageSrc = await readFile(new URL('../app/page.jsx', import.meta.url), 'utf8');
    assert.match(pageSrc, /r\?\.reserveIncomplete\?null:r\?\.reserve/);
    assert.match(pageSrc, /r\?\.reserveIncomplete\?null:r\?\.stressedReserve/);
    assert.match(pageSrc, /Eligible prices missing/);
  });

  test('TG-QA-002-02 (P0): dashboard suppresses allocation chart and legend when r?.incomplete is true', async () => {
    const pageSrc = await readFile(new URL('../app/page.jsx', import.meta.url), 'utf8');
    assert.match(pageSrc, /r\?\.incomplete\?\[\]:\(r\?\.positions\?\?\[\]\)/);
    assert.match(pageSrc, /Allocation unknown — some asset prices are missing\./);
    assert.doesNotMatch(
      pageSrc,
      /\{total>0\?pct\(p\.value\/total\):'—'\}/,
      'app/page.jsx must not compute p.value/total directly without incomplete/weight guard'
    );
  });

  test('TG-QA-002-03 (P1): POOL_DEPTH_EXPOSURE resolves cleanly after the illiquid token is exited (units = 0 / absent)', async () => {
    const poolAlert = {code: 'POOL_DEPTH_EXPOSURE', severity: 'warning', asset: ALT_MINT, ratio: 0.25};
    const s1 = await monitorOnce({
      wallet: WALLET,
      policy: BASE_POLICY,
      scanner: async () => ({positions: [{id: ALT_MINT, units: 1000, value: 50000}], alerts: [], incomplete: false, reserveIncomplete: false}),
      liquidity: async () => ({results: [{asset: ALT_MINT, status: 'elevated'}], alerts: [poolAlert]})
    });
    assert.equal(s1.alerts.length, 1);

    const s2 = await monitorOnce({
      wallet: WALLET,
      policy: BASE_POLICY,
      previous: s1,
      scanner: async () => ({positions: [], alerts: [], incomplete: false, reserveIncomplete: false}),
      liquidity: async () => ({results: [], alerts: []})
    });
    assert.equal(s2.alerts.length, 0, 'Exited asset must not remain an active POOL_DEPTH_EXPOSURE alert');
    assert.ok(s2.events.some(e => e.type === 'resolved' && e.alert.code === 'POOL_DEPTH_EXPOSURE'));
  });

  test('TG-QA-002-04 (P1): reservePlan preserves exact cents without IEEE-754 truncation ($10,001.13 / $19.99)', () => {
    const plan = reservePlan({reserve: 10001.13, reserveIncomplete: false}, '10000', '1.13');
    assert.equal(plan.available, 10001.13);
    assert.equal(plan.headroom, 1.13);
    assert.equal(plan.decision, 'review');

    const small = reservePlan({reserve: 19.99, reserveIncomplete: false}, '10', '9.99');
    assert.equal(small.available, 19.99);
    assert.equal(small.decision, 'review');

    // Sub-cent fractions still floor conservatively
    const subCent = reservePlan({reserve: 10000.009, reserveIncomplete: false}, '10000', '0.01');
    assert.equal(subCent.available, 10000);
    assert.equal(subCent.decision, 'blocked');
  });

  test('TG-QA-002-05 (P1): assistant rejects malformed comma decimal "$500,50" instead of evaluating $50,050.00', () => {
    const scan = {
      demo: true,
      report: evaluate(
        [{id: 'usd-coin', symbol: 'USDC', units: 11000, availableUnits: 11000, priceUsd: 1, shock: 0.05, payrollEligible: true}],
        BASE_POLICY
      )
    };
    const reply = answerQuestion('Can I spend $500,50?', scan);
    assert.match(reply, /Enter one proposed expense in USD/i, 'Malformed comma decimal should be rejected, got: ' + reply);
    assert.match(answerQuestion('Can I spend $1,500?', scan), /block \$1,500\.00/);
    assert.match(answerQuestion('Can I spend $500, please?', scan), /allow review of \$500\.00/);
  });

  test('TG-QA-002-08a (P1): hosted /api/scan and /api/monitor return HTTP 400 (not 502) on malformed JSON body', async () => {
    const prev = process.env.DEMO_ACCESS_TOKEN;
    const secret = 't'.repeat(32);
    process.env.DEMO_ACCESS_TOKEN = secret;
    try {
      const badReq = path => new Request('https://example.test' + path, {
        method: 'POST',
        headers: {'content-type': 'application/json', authorization: 'Bearer ' + secret},
        body: '{malformed-json'
      });
      assert.equal((await hostedScanPost(badReq('/api/scan'))).status, 400);
      assert.equal((await hostedMonitorPost(badReq('/api/monitor'))).status, 400);
    } finally {
      if (prev === undefined) delete process.env.DEMO_ACCESS_TOKEN;
      else process.env.DEMO_ACCESS_TOKEN = prev;
    }
  });

  test('TG-QA-002-08b (P1): getPoolDepth ignores boolean reserve_in_usd instead of coercing true to $1', async () => {
    const pool = await getPoolDepth(USDC_MINT, {
      key: 'mock',
      fetcher: async () => ({
        ok: true,
        json: async () => ({data: [{attributes: {address: 'pool-bool', reserve_in_usd: true}}, {attributes: {address: 'pool-false', reserve_in_usd: false}}]})
      })
    });
    assert.equal(pool.pools.length, 0);
    assert.equal(pool.largestPoolReserveUsd, null);
  });

  test('TG-QA-002-08c (P1): getWallet throws structured Solana RPC invalid result error on null JSON-RPC body', async () => {
    await assert.rejects(
      getWallet(WALLET, {fetcher: async () => ({ok: true, json: async () => null})}),
      /Solana RPC invalid result/
    );
  });
});
