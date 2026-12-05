import test, {describe} from 'node:test';
import assert from 'node:assert/strict';
import {
  FIXTURE_PREFIX,
  DEV_ORG_ID,
  generateFixtureIdentity,
  deriveSyntheticWallet,
  isSyntheticFixtureWallet,
  fixtureContext,
  verifyFixtureDatabaseIsolation,
  enableFixture,
  claimFixture,
  cleanupFixture,
  readFixtureState,
  runFixtureTick,
  handleFixtureGet,
  handleFixturePost,
  redactSecrets
} from '../src/synthetic-fixture.mjs';
import {GET as routeGet, POST as routePost} from '../app/api/synthetic-fixture/route.js';
import {runSyntheticFixtureVerification} from '../scripts/verify-synthetic-fixture.mjs';
import {isAddress, USDC_MINT} from '../src/solana.mjs';

const TOKEN = 's'.repeat(40);
const PREVIEW_ORIGIN = 'https://tg-isolated-preview.vercel.app';
const SHARED_DB = 'postgresql://dev_user:dev_pass@ep-shared-dev.us-east-2.aws.neon.tech/neondb?sslmode=require';
const ISOLATED_DB = 'postgresql://fixture_app:fixture_pass@ep-isolated-fixture.us-east-2.aws.neon.tech/tg_fixture?sslmode=require';

const PREVIEW_ENV = {
  VERCEL_ENV: 'preview',
  TG_SYNTHETIC_FIXTURE_ENABLED: '1',
  TG_SYNTHETIC_ORIGIN: PREVIEW_ORIGIN,
  DATABASE_URL: SHARED_DB,
  TG_SYNTHETIC_DATABASE_URL: ISOLATED_DB,
  TG_SYNTHETIC_FIXTURE_TOKEN: TOKEN
};

function createStatefulMockDb({
  databaseName = 'tg_fixture',
  roleName = 'tg_fixture_role',
  searchPath = '"$user", public',
  isSuperuser = false,
  failCleanup = false,
  ghostCleanup = false
} = {}) {
  const organizations = new Map([
    [DEV_ORG_ID, {id: DEV_ORG_ID, name: 'Treasury Guard development'}]
  ]);
  const wallets = new Map([
    [`${DEV_ORG_ID}:11111111111111111111111111111111`, {
      id: 'dev-wallet-row',
      organization_id: DEV_ORG_ID,
      address: '11111111111111111111111111111111',
      policy: {payrollUsd: 10000},
      enabled: false,
      due: false,
      next_scan_at: '2026-12-05T00:00:00.000Z'
    }]
  ]);
  const scans = [];
  const alertEvents = [];
  const queryLog = [];
  let scanSeq = 0;

  const exec = (text, params = []) => {
    const q = text.replace(/\s+/g, ' ').trim();
    queryLog.push({q, params});

    if (q.includes('FROM pg_roles')) {
      return [{
        database_name: databaseName,
        role_name: roleName,
        search_path: searchPath,
        is_superuser: isSuperuser,
        bypass_rls: false
      }];
    }

    if (q.startsWith('SELECT count(*)::int AS count FROM organizations WHERE id=$1 AND name LIKE $2')) {
      const org = organizations.get(params[0]);
      const prefix = String(params[1]).replace(/%$/, '');
      return [{count: org && org.name.startsWith(prefix) ? 1 : 0}];
    }

    if (q.startsWith('INSERT INTO organizations(id,name)')) {
      const [id, name] = params;
      if (!organizations.has(id)) organizations.set(id, {id, name});
      return [];
    }

    if (q.startsWith('INSERT INTO monitored_wallets(organization_id,address,policy,enabled,next_scan_at)')) {
      const [orgId, orgName, address, policyJson] = params;
      const org = organizations.get(orgId);
      if (!org || org.name !== orgName) return [];
      const key = `${orgId}:${address}`;
      const existing = wallets.get(key);
      wallets.set(key, {
        id: existing?.id ?? `wallet-${wallets.size + 1}`,
        organization_id: orgId,
        address,
        policy: JSON.parse(policyJson),
        enabled: true,
        due: true,
        next_scan_at: new Date().toISOString()
      });
      return [];
    }

    if (q.startsWith('UPDATE monitored_wallets w SET enabled=true,next_scan_at=now()')) {
      const [orgId, orgName, address] = params;
      const org = organizations.get(orgId);
      const w = wallets.get(`${orgId}:${address}`);
      if (!org || org.name !== orgName || !w) return [];
      w.enabled = true;
      w.due = true;
      w.next_scan_at = new Date().toISOString();
      return [{address: w.address, next_scan_at: w.next_scan_at}];
    }

    if (q.includes('FOR UPDATE OF w SKIP LOCKED')) {
      const [orgId, orgName, address] = params;
      const org = organizations.get(orgId);
      const w = wallets.get(`${orgId}:${address}`);
      if (!org || org.name !== orgName || !w || !w.enabled || !w.due) return [];
      // Atomically claim and advance next_scan_at
      w.due = false;
      w.next_scan_at = new Date(Date.now() + 300_000).toISOString();
      return [{address: w.address, policy: w.policy}];
    }

    if (q.startsWith('DELETE FROM monitored_wallets w USING organizations o')) {
      if (failCleanup) {
        throw Error(`Cleanup failed on ${ISOLATED_DB} with Bearer ${TOKEN}`);
      }
      const [orgId, orgName, address] = params;
      const org = organizations.get(orgId);
      const key = `${orgId}:${address}`;
      const w = wallets.get(key);
      if (!org || org.name !== orgName || !w) return [];
      if (ghostCleanup) return [];
      wallets.delete(key);
      for (let i = scans.length - 1; i >= 0; i--) {
        if (scans[i].wallet_id === w.id) {
          const sid = scans[i].id;
          scans.splice(i, 1);
          for (let j = alertEvents.length - 1; j >= 0; j--) {
            if (alertEvents[j].scan_id === sid) alertEvents.splice(j, 1);
          }
        }
      }
      return [{address: w.address}];
    }

    if (q.startsWith('SELECT w.address,w.policy,w.enabled,w.next_scan_at FROM monitored_wallets w')) {
      const [orgId, orgName, address] = params;
      const org = organizations.get(orgId);
      const w = wallets.get(`${orgId}:${address}`);
      if (!org || org.name !== orgName || !w) return [];
      return [{address: w.address, policy: w.policy, enabled: w.enabled, next_scan_at: w.next_scan_at}];
    }

    if (q.startsWith('SELECT count(*)::int AS count FROM scans s')) {
      const [orgId, orgName, address] = params;
      const org = organizations.get(orgId);
      const w = wallets.get(`${orgId}:${address}`);
      if (!org || org.name !== orgName || !w) return [{count: 0}];
      return [{count: scans.filter(s => s.wallet_id === w.id).length}];
    }

    if (q.startsWith('SELECT s.observed_at AS at,s.report,s.liquidity,s.alerts,s.brief FROM scans s')) {
      const [orgId, address] = params;
      const w = wallets.get(`${orgId}:${address}`);
      if (!w) return [];
      const latest = scans
        .filter(s => s.wallet_id === w.id)
        .sort((a, b) => b.observed_at.localeCompare(a.observed_at))[0];
      if (!latest) return [];
      return [{
        at: latest.observed_at,
        report: latest.report,
        liquidity: latest.liquidity,
        alerts: latest.alerts,
        brief: latest.brief
      }];
    }

    if (q.startsWith('SELECT e.event_type AS type,e.alert_key AS key,e.observed_at AS at,e.alert FROM alert_events e')) {
      const [orgId, address] = params;
      const w = wallets.get(`${orgId}:${address}`);
      if (!w) return [];
      const walletScanIds = new Set(scans.filter(s => s.wallet_id === w.id).map(s => s.id));
      return alertEvents
        .filter(e => walletScanIds.has(e.scan_id))
        .sort((a, b) => b.observed_at.localeCompare(a.observed_at))
        .map(e => ({type: e.event_type, key: e.alert_key, at: e.observed_at, alert: e.alert}));
    }

    if (q.includes('INSERT INTO alert_events(scan_id,alert_key,event_type,observed_at,alert)')) {
      const [orgId, address, policyJson, observedAt, reportJson, liqJson, alertsJson, briefJson, eventsJson] = params;
      const key = `${orgId}:${address}`;
      let w = wallets.get(key);
      if (!w) {
        w = {
          id: `wallet-${wallets.size + 1}`,
          organization_id: orgId,
          address,
          policy: JSON.parse(policyJson),
          enabled: false,
          due: false,
          next_scan_at: new Date().toISOString()
        };
        wallets.set(key, w);
      } else {
        w.policy = JSON.parse(policyJson);
      }
      let scan = scans.find(s => s.wallet_id === w.id && s.observed_at === observedAt);
      if (!scan) {
        scan = {
          id: `scan-${++scanSeq}`,
          wallet_id: w.id,
          observed_at: observedAt,
          report: JSON.parse(reportJson),
          liquidity: JSON.parse(liqJson),
          alerts: JSON.parse(alertsJson),
          brief: JSON.parse(briefJson)
        };
        scans.push(scan);
      } else {
        scan.report = JSON.parse(reportJson);
        scan.liquidity = JSON.parse(liqJson);
        scan.alerts = JSON.parse(alertsJson);
        scan.brief = JSON.parse(briefJson);
      }
      for (const ev of JSON.parse(eventsJson)) {
        const dup = alertEvents.some(e => e.scan_id === scan.id && e.alert_key === ev.key && e.event_type === ev.type);
        if (!dup) {
          alertEvents.push({
            scan_id: scan.id,
            alert_key: ev.key,
            event_type: ev.type,
            observed_at: ev.at,
            alert: ev.alert
          });
        }
      }
      return [];
    }

    throw Error('Unhandled mock SQL query: ' + q);
  };

  return {
    organizations,
    wallets,
    scans,
    alertEvents,
    queryLog,
    sql: {
      query(text, params = []) {
        const result = Promise.resolve().then(() => exec(text, params));
        result._stmt = {text, params};
        return result;
      },
      async transaction(stmts) {
        return Promise.all(stmts);
      }
    }
  };
}

describe('TG-WIN-001-A isolated synthetic fixture guards and SQL scoping', () => {
  test('generateFixtureIdentity creates valid v4 UUID and deterministically bound synthetic Solana address', () => {
    const id1 = generateFixtureIdentity();
    const id2 = generateFixtureIdentity();
    assert.notEqual(id1.fixtureId, DEV_ORG_ID);
    assert.notEqual(id1.fixtureId, id2.fixtureId);
    assert.equal(id1.organizationName, FIXTURE_PREFIX + id1.fixtureId);
    assert.equal(isAddress(id1.wallet), true);
    assert.equal(isSyntheticFixtureWallet(id1.fixtureId, id1.wallet), true);
    assert.equal(id1.wallet, deriveSyntheticWallet(id1.fixtureId));
    // Arbitrary real wallets or mismatched fixtureIds are rejected
    assert.equal(isSyntheticFixtureWallet(id1.fixtureId, id2.wallet), false);
    assert.equal(isSyntheticFixtureWallet(id1.fixtureId, '11111111111111111111111111111111'), false);
    assert.equal(isSyntheticFixtureWallet(id1.fixtureId, USDC_MINT), false);
    assert.equal(isSyntheticFixtureWallet(DEV_ORG_ID, id1.wallet), false);
  });

  test('fixtureContext enforces preview env, enabled flag, exact HTTPS origin, separate DB URL, non-dev org, and synthetic wallet', () => {
    const id = generateFixtureIdentity();
    const args = {
      env: PREVIEW_ENV,
      origin: PREVIEW_ORIGIN,
      fixtureId: id.fixtureId,
      wallet: id.wallet
    };
    const ctx = fixtureContext(args);
    assert.equal(ctx.organizationId, id.fixtureId);
    assert.equal(ctx.organizationName, FIXTURE_PREFIX + id.fixtureId);
    assert.equal(ctx.wallet, id.wallet);

    const rejected = [
      {env: {...PREVIEW_ENV, VERCEL_ENV: 'production'}},
      {env: {...PREVIEW_ENV, TG_SYNTHETIC_FIXTURE_ENABLED: '0'}},
      {env: {...PREVIEW_ENV, TG_SYNTHETIC_FIXTURE_ENABLED: undefined}},
      {origin: 'https://other.vercel.app'},
      {origin: 'http://tg-isolated-preview.vercel.app'},
      {origin: PREVIEW_ORIGIN + '/extra'},
      {env: {...PREVIEW_ENV, TG_SYNTHETIC_DATABASE_URL: SHARED_DB}},
      {env: {...PREVIEW_ENV, TG_SYNTHETIC_DATABASE_URL: ''}},
      {env: {...PREVIEW_ENV, DATABASE_URL: ''}},
      {fixtureId: DEV_ORG_ID},
      {fixtureId: 'not-a-uuid'},
      {fixtureId: 'aabbccdd-1122-3abc-8abc-123456789012'}, // v3 UUID, not v4
      {wallet: '11111111111111111111111111111111'}, // arbitrary real wallet
      {wallet: USDC_MINT}
    ];
    for (const update of rejected) {
      assert.throws(() => fixtureContext({...args, ...update}));
    }
  });

  test('SQL helpers scope every statement strictly to fixture organizationId, organizationName, and wallet', async () => {
    const id = generateFixtureIdentity();
    const ctx = fixtureContext({
      env: PREVIEW_ENV,
      origin: PREVIEW_ORIGIN,
      fixtureId: id.fixtureId,
      wallet: id.wallet
    });
    const queries = [];
    const sql = {
      query: (q, p) => { queries.push({q, p}); return []; },
      transaction: async () => {}
    };
    await enableFixture(sql, ctx, {payrollUsd: 10000});
    await claimFixture(sql, ctx);
    await cleanupFixture(sql, ctx);
    assert.equal(queries.length, 4);
    for (const x of queries) {
      assert.equal(x.p[0], ctx.organizationId);
      assert.equal(x.p[1], ctx.organizationName);
    }
    for (const x of queries.slice(1)) {
      assert.equal(x.p[2], ctx.wallet);
    }
    assert.match(queries.at(-1).q, /w\.address=\$3/);
    assert.match(queries.at(-1).q, /o\.id=\$1 AND o\.name=\$2/);
  });

  test('verifyFixtureDatabaseIsolation rejects superuser roles and attests non-superuser isolated branch', async () => {
    const id = generateFixtureIdentity();
    const ctx = fixtureContext({env: PREVIEW_ENV, origin: PREVIEW_ORIGIN, fixtureId: id.fixtureId, wallet: id.wallet});

    const superDb = createStatefulMockDb({isSuperuser: true});
    await assert.rejects(
      verifyFixtureDatabaseIsolation(superDb.sql, ctx),
      /non-superuser/i
    );

    const okDb = createStatefulMockDb({databaseName: 'tg_fixture', roleName: 'tg_fixture_role', isSuperuser: false});
    const att = await verifyFixtureDatabaseIsolation(okDb.sql, ctx, {
      expectedDatabase: 'tg_fixture',
      expectedRole: 'tg_fixture_role'
    });
    assert.equal(att.database, 'tg_fixture');
    assert.equal(att.role, 'tg_fixture_role');
    assert.equal(att.isSuperuser, false);
    assert.equal(att.devOrgId, DEV_ORG_ID);
    assert.equal(att.devOrgUntouched, true);
  });
});

describe('TG-WIN-001-A preview-only authenticated fixture API & full lifecycle', () => {
  test('route fails closed with 404 outside preview, 403 on wrong origin, 503 on same DB URL, and 401 without valid token', async () => {
    // Default process.env (not preview / not enabled) -> 404 via real route export
    const r404Get = await routeGet(new Request(`${PREVIEW_ORIGIN}/api/synthetic-fixture`));
    assert.equal(r404Get.status, 404);
    assert.equal(r404Get.headers.get('cache-control'), 'no-store');
    const r404Post = await routePost(new Request(`${PREVIEW_ORIGIN}/api/synthetic-fixture`, {method: 'POST', body: '{}'}));
    assert.equal(r404Post.status, 404);
    assert.equal(r404Post.headers.get('cache-control'), 'no-store');

    // Production rejected -> 404
    const prodRes = await handleFixturePost(
      new Request(`${PREVIEW_ORIGIN}/api/synthetic-fixture`, {
        method: 'POST',
        headers: {authorization: `Bearer ${TOKEN}`},
        body: JSON.stringify({action: 'enable'})
      }),
      {env: {...PREVIEW_ENV, VERCEL_ENV: 'production'}}
    );
    assert.equal(prodRes.status, 404);

    // Wrong origin rejected -> 403
    const wrongOrigin = await handleFixturePost(
      new Request('https://wrong-origin.vercel.app/api/synthetic-fixture', {
        method: 'POST',
        headers: {authorization: `Bearer ${TOKEN}`},
        body: JSON.stringify({action: 'enable'})
      }),
      {env: PREVIEW_ENV}
    );
    assert.equal(wrongOrigin.status, 403);

    // Same DB URL rejected -> 503
    const sameDb = await handleFixturePost(
      new Request(`${PREVIEW_ORIGIN}/api/synthetic-fixture`, {
        method: 'POST',
        headers: {authorization: `Bearer ${TOKEN}`},
        body: JSON.stringify({action: 'enable'})
      }),
      {env: {...PREVIEW_ENV, TG_SYNTHETIC_DATABASE_URL: SHARED_DB}}
    );
    assert.equal(sameDb.status, 503);

    // Unauthenticated or wrong token -> 401
    const unauth = await handleFixturePost(
      new Request(`${PREVIEW_ORIGIN}/api/synthetic-fixture`, {
        method: 'POST',
        body: JSON.stringify({action: 'enable'})
      }),
      {env: PREVIEW_ENV}
    );
    assert.equal(unauth.status, 401);
    assert.equal(unauth.headers.get('cache-control'), 'no-store');

    const badToken = await handleFixturePost(
      new Request(`${PREVIEW_ORIGIN}/api/synthetic-fixture`, {
        method: 'POST',
        headers: {authorization: 'Bearer ' + 'x'.repeat(40)},
        body: JSON.stringify({action: 'enable'})
      }),
      {env: PREVIEW_ENV}
    );
    assert.equal(badToken.status, 401);
  });

  test('API rejects caller-supplied real wallet, dev org ID, and malformed JSON', async () => {
    const db = createStatefulMockDb();
    const deps = {env: PREVIEW_ENV, connectSql: () => db.sql};

    const supplyWallet = await handleFixturePost(
      new Request(`${PREVIEW_ORIGIN}/api/synthetic-fixture`, {
        method: 'POST',
        headers: {authorization: `Bearer ${TOKEN}`},
        body: JSON.stringify({action: 'enable', wallet: '11111111111111111111111111111111'})
      }),
      deps
    );
    assert.equal(supplyWallet.status, 400);

    const supplyDevOrg = await handleFixturePost(
      new Request(`${PREVIEW_ORIGIN}/api/synthetic-fixture`, {
        method: 'POST',
        headers: {authorization: `Bearer ${TOKEN}`},
        body: JSON.stringify({action: 'tick', fixtureId: DEV_ORG_ID, wallet: '11111111111111111111111111111111'})
      }),
      deps
    );
    assert.equal(supplyDevOrg.status, 400);

    const id = generateFixtureIdentity();
    const realWalletOnTick = await handleFixturePost(
      new Request(`${PREVIEW_ORIGIN}/api/synthetic-fixture`, {
        method: 'POST',
        headers: {authorization: `Bearer ${TOKEN}`},
        body: JSON.stringify({action: 'tick', fixtureId: id.fixtureId, wallet: USDC_MINT})
      }),
      deps
    );
    assert.equal(realWalletOnTick.status, 400);

    const badJson = await handleFixturePost(
      new Request(`${PREVIEW_ORIGIN}/api/synthetic-fixture`, {
        method: 'POST',
        headers: {authorization: `Bearer ${TOKEN}`},
        body: '{broken-json'
      }),
      deps
    );
    assert.equal(badJson.status, 400);
  });

  test('full stateful lifecycle: enable -> tick 1 (PAYROLL_COVERAGE + opened) -> immediate tick 0 -> re-due dedup tick (events: 0, new observedAt) -> cleanup + post-cleanup absence', async () => {
    const db = createStatefulMockDb();
    let clock = 0;
    const now = () => `2026-12-05T19:55:0${++clock}.000Z`;
    let connectedUrl = null;
    const deps = {
      env: PREVIEW_ENV,
      now,
      connectSql: url => {
        connectedUrl = url;
        return db.sql;
      }
    };

    // Exercise the real verify-synthetic-fixture.mjs runner against the route handlers!
    const fetchCalls = [];
    const mockFetcher = async (url, init = {}) => {
      fetchCalls.push({url: String(url), redirect: init.redirect});
      assert.equal(init.redirect, 'error', 'Runner must forbid redirects on credentialed requests');
      const req = new Request(String(url), {
        method: init.method ?? 'GET',
        headers: init.headers,
        body: init.body
      });
      return (init.method ?? 'GET') === 'GET'
        ? handleFixtureGet(req, deps)
        : handleFixturePost(req, deps);
    };

    const evidence = await runSyntheticFixtureVerification({
      origin: PREVIEW_ORIGIN,
      token: TOKEN,
      fetcher: mockFetcher,
      env: PREVIEW_ENV
    });

    assert.equal(connectedUrl, ISOLATED_DB, 'Must connect ONLY to TG_SYNTHETIC_DATABASE_URL');
    assert.equal(evidence.steps.authGuard.status, 401);
    assert.equal(evidence.steps.enable.enabled, true);
    assert.equal(evidence.steps.enable.isolation.database, 'tg_fixture');
    assert.equal(evidence.steps.enable.isolation.isSuperuser, false);

    assert.equal(evidence.steps.tick1.processed, 1);
    assert.equal(evidence.steps.tick1.events, 1);
    assert.equal(evidence.steps.tick1.present, true);
    assert.equal(evidence.steps.tick1.observationsCount, 1);
    assert.ok(evidence.steps.tick1.alertCodes.includes('PAYROLL_COVERAGE:critical'));
    assert.equal(evidence.steps.tick1.historyCount, 1);

    assert.equal(evidence.steps.tick2ImmediateLock.processed, 0);
    assert.equal(evidence.steps.tick2ImmediateLock.events, 0);

    assert.equal(evidence.steps.tick3ReDueDedup.processed, 1);
    assert.equal(evidence.steps.tick3ReDueDedup.events, 0);
    assert.equal(evidence.steps.tick3ReDueDedup.observationsCount, 2);
    assert.equal(evidence.steps.tick3ReDueDedup.observedAtUpdated, true);
    assert.equal(evidence.steps.tick3ReDueDedup.historyUnchanged, true);
    assert.equal(evidence.steps.tick3ReDueDedup.historyCount, 1);

    assert.equal(evidence.steps.cleanup.deletedCount, 1);
    assert.equal(evidence.steps.cleanup.presentAfterCleanup, false);

    // Fixed dev org wallet row was NEVER touched or deleted
    assert.equal(db.wallets.has(`${DEV_ORG_ID}:11111111111111111111111111111111`), true);
    assert.equal(db.scans.length, 0);
    assert.equal(db.alertEvents.length, 0);

    // Ensure zero secret leakage in evidence JSON
    const serialized = JSON.stringify(evidence);
    assert.doesNotMatch(serialized, new RegExp(TOKEN));
    assert.doesNotMatch(serialized, /fixture_pass/);
    assert.doesNotMatch(serialized, /dev_pass/);
  });

  test('concurrent claim race (SKIP LOCKED) yields exactly 1 winner and 1 loser with 1 persisted observation', async () => {
    const db = createStatefulMockDb();
    const id = generateFixtureIdentity();
    const ctx = fixtureContext({env: PREVIEW_ENV, origin: PREVIEW_ORIGIN, fixtureId: id.fixtureId, wallet: id.wallet});
    await enableFixture(db.sql, ctx, {payrollUsd: 10000, maxConcentration: 0.6, minPayrollCoverage: 1});

    const [r1, r2] = await Promise.all([
      runFixtureTick(db.sql, ctx, {now: () => '2026-12-05T19:56:01.000Z'}),
      runFixtureTick(db.sql, ctx, {now: () => '2026-12-05T19:56:02.000Z'})
    ]);
    assert.deepEqual([r1.processed, r2.processed].sort(), [0, 1]);
    const state = await readFixtureState(db.sql, ctx);
    assert.equal(state.observationsCount, 1);
    assert.equal(state.history.length, 1);
  });

  test('cleanup failure preserves redacted failure evidence without swallowing errors or leaking secrets', async () => {
    const db = createStatefulMockDb({failCleanup: true});
    const deps = {env: PREVIEW_ENV, connectSql: () => db.sql, now: () => '2026-12-05T19:57:00.000Z'};

    const enableRes = await handleFixturePost(
      new Request(`${PREVIEW_ORIGIN}/api/synthetic-fixture`, {
        method: 'POST',
        headers: {'x-synthetic-fixture-token': TOKEN},
        body: JSON.stringify({action: 'enable'})
      }),
      deps
    );
    assert.equal(enableRes.status, 200);
    const {fixtureId, wallet} = await enableRes.json();

    const failRes = await handleFixturePost(
      new Request(`${PREVIEW_ORIGIN}/api/synthetic-fixture`, {
        method: 'POST',
        headers: {authorization: `Bearer ${TOKEN}`},
        body: JSON.stringify({action: 'cleanup', fixtureId, wallet})
      }),
      deps
    );
    assert.equal(failRes.status, 500);
    assert.equal(failRes.headers.get('cache-control'), 'no-store');
    const failJson = await failRes.json();
    assert.equal(failJson.ok, false);
    assert.equal(failJson.cleanupFailed, true);
    assert.equal(failJson.evidence.fixtureId, fixtureId);
    assert.match(failJson.evidence.reason, /\[REDACTED_DB_URL\]/);
    assert.match(failJson.evidence.reason, /Bearer \[REDACTED\]/);
    assert.doesNotMatch(JSON.stringify(failJson), new RegExp(TOKEN));
    assert.doesNotMatch(JSON.stringify(failJson), /fixture_pass/);

    // Also verify ghost cleanup (row still present after DELETE) returns 500 with failure evidence
    const ghostDb = createStatefulMockDb({ghostCleanup: true});
    const ghostDeps = {env: PREVIEW_ENV, connectSql: () => ghostDb.sql, now: () => '2026-12-05T19:58:00.000Z'};
    const gEnable = await (await handleFixturePost(
      new Request(`${PREVIEW_ORIGIN}/api/synthetic-fixture`, {
        method: 'POST',
        headers: {authorization: `Bearer ${TOKEN}`},
        body: JSON.stringify({action: 'enable'})
      }),
      ghostDeps
    )).json();
    const gClean = await handleFixturePost(
      new Request(`${PREVIEW_ORIGIN}/api/synthetic-fixture`, {
        method: 'POST',
        headers: {authorization: `Bearer ${TOKEN}`},
        body: JSON.stringify({action: 'cleanup', fixtureId: gEnable.fixtureId, wallet: gEnable.wallet})
      }),
      ghostDeps
    );
    assert.equal(gClean.status, 500);
    const gCleanJson = await gClean.json();
    assert.equal(gCleanJson.cleanupFailed, true);
    assert.equal(gCleanJson.evidence.presentAfterAttempt, true);

    // Runner also preserves failure evidence and rejects on cleanup failure
    let caught = null;
    try {
      await runSyntheticFixtureVerification({
        origin: PREVIEW_ORIGIN,
        token: TOKEN,
        env: PREVIEW_ENV,
        fetcher: async (url, init = {}) => {
          const req = new Request(String(url), {method: init.method ?? 'GET', headers: init.headers, body: init.body});
          return (init.method ?? 'GET') === 'GET' ? handleFixtureGet(req, deps) : handleFixturePost(req, deps);
        }
      });
    } catch (err) {
      caught = err;
    }
    assert.ok(caught, 'Runner must not swallow cleanup errors');
    assert.equal(caught.evidence.steps.cleanup.status, 500);
    assert.equal(caught.evidence.steps.cleanup.ok, false);
    assert.ok(caught.evidence.steps.cleanup.failureEvidence);
    assert.doesNotMatch(JSON.stringify(caught.evidence), new RegExp(TOKEN));
    assert.equal(redactSecrets(`db=${ISOLATED_DB} Bearer ${TOKEN}`, PREVIEW_ENV), 'db=[REDACTED_DB_URL] Bearer [REDACTED]');
  });

  test('runner refuses redirect responses and non-HTTPS or non-exact origins', async () => {
    await assert.rejects(
      runSyntheticFixtureVerification({origin: 'http://insecure.vercel.app', token: TOKEN}),
      /exact HTTPS preview origin/i
    );
    await assert.rejects(
      runSyntheticFixtureVerification({origin: `${PREVIEW_ORIGIN}/path`, token: TOKEN}),
      /exact HTTPS preview origin/i
    );
    await assert.rejects(
      runSyntheticFixtureVerification({
        origin: PREVIEW_ORIGIN,
        token: TOKEN,
        fetcher: async (_url, init) => {
          assert.equal(init.redirect, 'error');
          throw new TypeError('Failed to fetch: redirect not allowed');
        }
      }),
      /redirect/i
    );
  });
});
