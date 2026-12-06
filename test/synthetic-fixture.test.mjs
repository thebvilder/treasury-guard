import test, {describe} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {
  FIXTURE_PREFIX,
  DEV_ORG_ID,
  generateFixtureIdentity,
  deriveSyntheticWallet,
  isSyntheticFixtureWallet,
  normalizeDatabaseTarget,
  assertDistinctFixtureDatabaseUrls,
  fixtureContext,
  verifyFixtureDatabaseIsolation,
  snapshotDevOrg,
  assertDevOrgUnchanged,
  enableFixture,
  reDueFixture,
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
const ISOLATED_DB = 'postgresql://fixture_app:fixture_pass@ep-isolated-fixture-pooler.us-east-2.aws.neon.tech/tg_fixture?sslmode=require';

const PREVIEW_ENV = {
  VERCEL_ENV: 'preview',
  TG_SYNTHETIC_FIXTURE_ENABLED: '1',
  TG_SYNTHETIC_ORIGIN: PREVIEW_ORIGIN,
  DATABASE_URL: SHARED_DB,
  TG_SYNTHETIC_DATABASE_URL: ISOLATED_DB,
  TG_SYNTHETIC_EXPECTED_DB: 'tg_fixture',
  TG_SYNTHETIC_EXPECTED_ROLE: 'tg_fixture_role',
  TG_SYNTHETIC_EXPECTED_ENDPOINT: 'ep-isolated-fixture.us-east-2.aws.neon.tech',
  TG_SYNTHETIC_EXPECTED_BRANCH_ID: 'br-isolated-fixture-001',
  TG_SHARED_BRANCH_ID: 'br-shared-dev-000',
  TG_SYNTHETIC_FIXTURE_TOKEN: TOKEN
};

function md5(value) {
  return createHash('md5').update(value).digest('hex');
}

function createStatefulMockDb({
  databaseName = 'tg_fixture',
  roleName = 'tg_fixture_role',
  searchPath = '"$user", public',
  neonBranchId = 'br-isolated-fixture-001',
  isSuperuser = false,
  bypassRls = false,
  canCreateRole = false,
  canCreateDb = false,
  isReplication = false,
  failCleanup = false,
  ghostCleanup = false,
  orphanOrgCleanup = false,
  onMutate = null
} = {}) {
  const state = {
    databaseName,
    roleName,
    searchPath,
    neonBranchId,
    isSuperuser,
    bypassRls,
    canCreateRole,
    canCreateDb,
    isReplication
  };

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
        database_name: state.databaseName,
        role_name: state.roleName,
        search_path: state.searchPath,
        neon_branch_id: state.neonBranchId,
        is_superuser: state.isSuperuser,
        bypass_rls: state.bypassRls,
        can_create_role: state.canCreateRole,
        can_create_db: state.canCreateDb,
        is_replication: state.isReplication
      }];
    }

    if (q.includes('AS organizations_digest') && q.includes('AS wallets_digest')) {
      const devId = params[0];
      const devOrgs = [...organizations.values()].filter(o => o.id === devId).sort((a, b) => a.id.localeCompare(b.id));
      const devWallets = [...wallets.values()].filter(w => w.organization_id === devId).sort((a, b) => a.id.localeCompare(b.id));
      const devWalletIds = new Set(devWallets.map(w => w.id));
      const devScans = scans.filter(s => devWalletIds.has(s.wallet_id));
      const devScanIds = new Set(devScans.map(s => s.id));
      const devEvents = alertEvents.filter(e => devScanIds.has(e.scan_id));
      const latestObs = devScans.length ? [...devScans].sort((a, b) => b.observed_at.localeCompare(a.observed_at))[0].observed_at : null;
      const latestEv = devEvents.length ? [...devEvents].sort((a, b) => b.observed_at.localeCompare(a.observed_at))[0].observed_at : null;
      return [{
        organizations_count: devOrgs.length,
        organizations_digest: devOrgs.length ? md5(devOrgs.map(o => `${o.id}:${o.name}`).join('|')) : 'empty',
        wallets_count: devWallets.length,
        wallets_digest: devWallets.length
          ? md5(devWallets.map(w => `${w.id}:${w.address}:${w.enabled}:${w.next_scan_at ?? ''}:${JSON.stringify(w.policy)}`).join('|'))
          : 'empty',
        observations_count: devScans.length,
        latest_observation_at: latestObs,
        alert_events_count: devEvents.length,
        latest_alert_event_at: latestEv
      }];
    }

    if (q.startsWith('SELECT count(*)::int AS count FROM organizations WHERE id=$1 AND name LIKE $2')) {
      const org = organizations.get(params[0]);
      const prefix = String(params[1]).replace(/%$/, '');
      return [{count: org && org.name.startsWith(prefix) ? 1 : 0}];
    }

    if (q.startsWith('SELECT id,name FROM organizations WHERE id=$1 AND name=$2 LIMIT 1')) {
      const [id, name] = params;
      const org = organizations.get(id);
      return org && org.name === name ? [{id: org.id, name: org.name}] : [];
    }

    if (q.startsWith('SELECT id FROM organizations WHERE id=$1 AND name=$2') && q.includes('FOR UPDATE')) {
      const [id, name, excludedId] = params;
      const org = organizations.get(id);
      if (!org || org.name !== name || (excludedId && id === excludedId)) return [];
      return [{id: org.id}];
    }

    if (q.startsWith('INSERT INTO organizations(id,name)')) {
      const [id, name] = params;
      if (!organizations.has(id)) organizations.set(id, {id, name});
      if (onMutate) onMutate('enable_org', {organizations, wallets, scans, alertEvents});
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
      if (onMutate) onMutate('enable_wallet', {organizations, wallets, scans, alertEvents});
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
      if (onMutate) onMutate('re_due', {organizations, wallets, scans, alertEvents});
      return [{address: w.address, next_scan_at: w.next_scan_at}];
    }

    if (q.includes('FOR UPDATE OF w SKIP LOCKED')) {
      const [orgId, orgName, address] = params;
      const org = organizations.get(orgId);
      const w = wallets.get(`${orgId}:${address}`);
      if (!org || org.name !== orgName || !w || !w.enabled || !w.due) return [];
      w.due = false;
      w.next_scan_at = new Date(Date.now() + 300_000).toISOString();
      return [{address: w.address, policy: w.policy}];
    }

    if (q.startsWith('DELETE FROM alert_events e USING scans s, monitored_wallets w, organizations o')) {
      if (failCleanup) {
        throw Error(`Cleanup failed on ${ISOLATED_DB} with Bearer ${TOKEN}`);
      }
      const [orgId, orgName, address, excludedId] = params;
      const org = organizations.get(orgId);
      const w = wallets.get(`${orgId}:${address}`);
      if (!org || org.name !== orgName || !w || orgId === excludedId) return [];
      if (ghostCleanup) return [];
      const walletScanIds = new Set(scans.filter(s => s.wallet_id === w.id).map(s => s.id));
      const removed = [];
      for (let i = alertEvents.length - 1; i >= 0; i--) {
        if (walletScanIds.has(alertEvents[i].scan_id)) {
          removed.push({id: `ev-${i}`});
          alertEvents.splice(i, 1);
        }
      }
      return removed;
    }

    if (q.startsWith('DELETE FROM scans s USING monitored_wallets w, organizations o')) {
      const [orgId, orgName, address, excludedId] = params;
      const org = organizations.get(orgId);
      const w = wallets.get(`${orgId}:${address}`);
      if (!org || org.name !== orgName || !w || orgId === excludedId) return [];
      if (ghostCleanup) return [];
      const removed = [];
      for (let i = scans.length - 1; i >= 0; i--) {
        if (scans[i].wallet_id === w.id) {
          removed.push({id: scans[i].id});
          scans.splice(i, 1);
        }
      }
      return removed;
    }

    if (q.startsWith('DELETE FROM monitored_wallets w USING organizations o')) {
      if (failCleanup) {
        throw Error(`Cleanup failed on ${ISOLATED_DB} with Bearer ${TOKEN}`);
      }
      const [orgId, orgName, address, excludedId] = params;
      const org = organizations.get(orgId);
      const key = `${orgId}:${address}`;
      const w = wallets.get(key);
      if (!org || org.name !== orgName || !w || (excludedId && orgId === excludedId)) return [];
      if (ghostCleanup) return [];
      wallets.delete(key);
      if (onMutate) onMutate('cleanup', {organizations, wallets, scans, alertEvents});
      return [{address: w.address}];
    }

    if (q.startsWith('DELETE FROM organizations WHERE id=$1 AND name=$2 AND id<>$3')) {
      const [orgId, orgName, excludedId] = params;
      const org = organizations.get(orgId);
      if (!org || org.name !== orgName || orgId === excludedId) return [];
      if (ghostCleanup || orphanOrgCleanup) return [];
      const hasWallets = [...wallets.values()].some(w => w.organization_id === orgId);
      if (hasWallets) return [];
      organizations.delete(orgId);
      return [{id: orgId}];
    }

    if (q.startsWith('SELECT w.address,w.policy,w.enabled,w.next_scan_at FROM monitored_wallets w')) {
      const [orgId, orgName, address] = params;
      const org = organizations.get(orgId);
      const w = wallets.get(`${orgId}:${address}`);
      if (!org || org.name !== orgName || !w) return [];
      return [{address: w.address, policy: w.policy, enabled: w.enabled, next_scan_at: w.next_scan_at}];
    }

    if (q.startsWith('SELECT count(*)::int AS count FROM scans s JOIN monitored_wallets w ON w.id=s.wallet_id WHERE w.organization_id=$1')) {
      const [orgId] = params;
      const orgWalletIds = new Set([...wallets.values()].filter(w => w.organization_id === orgId).map(w => w.id));
      return [{count: scans.filter(s => orgWalletIds.has(s.wallet_id)).length}];
    }

    if (q.startsWith('SELECT count(*)::int AS count FROM alert_events e JOIN scans s ON s.id=e.scan_id JOIN monitored_wallets w ON w.id=s.wallet_id WHERE w.organization_id=$1')) {
      const [orgId] = params;
      const orgWalletIds = new Set([...wallets.values()].filter(w => w.organization_id === orgId).map(w => w.id));
      const orgScanIds = new Set(scans.filter(s => orgWalletIds.has(s.wallet_id)).map(s => s.id));
      return [{count: alertEvents.filter(e => orgScanIds.has(e.scan_id)).length}];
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

    // Existing-only save step 1 (createIfMissing: false) — inserts scan without creating org/wallet!
    if (q.includes('SELECT mw.id FROM monitored_wallets mw') && q.includes('AS wallet_found')) {
      const [orgId, orgName, address, observedAt, reportJson, liqJson, alertsJson, briefJson] = params;
      const org = organizations.get(orgId);
      const w = wallets.get(`${orgId}:${address}`);
      if (!org || org.name !== orgName || !w) {
        return [{wallet_found: 0, scan_id: null}];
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
      if (onMutate) onMutate('tick_save', {organizations, wallets, scans, alertEvents});
      return [{wallet_found: 1, scan_id: scan.id}];
    }

    // Existing-only save step 2 (RLS-safe sequential statement inside same transaction)
    if (q.startsWith('INSERT INTO alert_events(scan_id,alert_key,event_type,observed_at,alert)')) {
      const [orgId, orgName, address, observedAt, eventsJson] = params;
      const org = organizations.get(orgId);
      const w = wallets.get(`${orgId}:${address}`);
      if (!org || org.name !== orgName || !w) return [];
      const scan = scans.find(s => s.wallet_id === w.id && s.observed_at === observedAt);
      if (!scan) return [];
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
    state,
    organizations,
    wallets,
    scans,
    alertEvents,
    queryLog,
    sql: {
      query(text, params = []) {
        let p = null;
        const run = () => (p ??= Promise.resolve().then(() => exec(text, params)));
        return {
          _stmt: {text, params},
          then(onFulfilled, onRejected) {
            return run().then(onFulfilled, onRejected);
          },
          catch(onRejected) {
            return run().catch(onRejected);
          },
          finally(onFinally) {
            return run().finally(onFinally);
          }
        };
      },
      async transaction(stmts) {
        const out = [];
        for (const s of stmts) out.push(await s);
        return out;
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
    assert.equal(isSyntheticFixtureWallet(id1.fixtureId, id2.wallet), false);
    assert.equal(isSyntheticFixtureWallet(id1.fixtureId, '11111111111111111111111111111111'), false);
    assert.equal(isSyntheticFixtureWallet(id1.fixtureId, USDC_MINT), false);
    assert.equal(isSyntheticFixtureWallet(DEV_ORG_ID, id1.wallet), false);
  });

  test('fixtureContext enforces preview env, enabled flag, exact HTTPS origin, separate DB URL, mandatory expected DB/role, non-dev org, and synthetic wallet', () => {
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
    assert.equal(ctx.expectedDatabase, 'tg_fixture');
    assert.equal(ctx.expectedRole, 'tg_fixture_role');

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
      {env: {...PREVIEW_ENV, TG_SYNTHETIC_EXPECTED_DB: undefined}},
      {env: {...PREVIEW_ENV, TG_SYNTHETIC_EXPECTED_DB: '   '}},
      {env: {...PREVIEW_ENV, TG_SYNTHETIC_EXPECTED_ROLE: undefined}},
      {env: {...PREVIEW_ENV, TG_SYNTHETIC_EXPECTED_ROLE: ''}},
      {fixtureId: DEV_ORG_ID},
      {fixtureId: 'not-a-uuid'},
      {fixtureId: 'aabbccdd-1122-3abc-8abc-123456789012'},
      {wallet: '11111111111111111111111111111111'},
      {wallet: USDC_MINT}
    ];
    for (const update of rejected) {
      assert.throws(() => fixtureContext({...args, ...update}));
    }
  });

  test('P0: rejects missing TG_SYNTHETIC_EXPECTED_DB or TG_SYNTHETIC_EXPECTED_ROLE in both context and verifyFixtureDatabaseIsolation', async () => {
    const id = generateFixtureIdentity();
    assert.throws(
      () => assertDistinctFixtureDatabaseUrls({...PREVIEW_ENV, TG_SYNTHETIC_EXPECTED_DB: ''}),
      /TG_SYNTHETIC_EXPECTED_DB/i
    );
    assert.throws(
      () => assertDistinctFixtureDatabaseUrls({...PREVIEW_ENV, TG_SYNTHETIC_EXPECTED_ROLE: undefined}),
      /TG_SYNTHETIC_EXPECTED_ROLE/i
    );

    const db = createStatefulMockDb();
    const rawCtx = {organizationId: id.fixtureId, organizationName: id.organizationName, wallet: id.wallet};
    await assert.rejects(
      verifyFixtureDatabaseIsolation(db.sql, rawCtx, {expectedRole: 'tg_fixture_role'}),
      /TG_SYNTHETIC_EXPECTED_DB/i
    );
    await assert.rejects(
      verifyFixtureDatabaseIsolation(db.sql, rawCtx, {expectedDatabase: 'tg_fixture'}),
      /TG_SYNTHETIC_EXPECTED_ROLE/i
    );

    // HTTP route also fails closed with 503 when expected DB or role is missing
    const noDbRes = await handleFixturePost(
      new Request(`${PREVIEW_ORIGIN}/api/synthetic-fixture`, {
        method: 'POST',
        headers: {authorization: `Bearer ${TOKEN}`},
        body: JSON.stringify({action: 'enable'})
      }),
      {env: {...PREVIEW_ENV, TG_SYNTHETIC_EXPECTED_DB: ''}, connectSql: () => db.sql}
    );
    assert.equal(noDbRes.status, 503);

    const noRoleRes = await handleFixturePost(
      new Request(`${PREVIEW_ORIGIN}/api/synthetic-fixture`, {
        method: 'POST',
        headers: {authorization: `Bearer ${TOKEN}`},
        body: JSON.stringify({action: 'enable'})
      }),
      {env: {...PREVIEW_ENV, TG_SYNTHETIC_EXPECTED_ROLE: ''}, connectSql: () => db.sql}
    );
    assert.equal(noRoleRes.status, 503);
  });

  test('P0: rejects same Neon branch via alternate/pooled URL, different query params/credentials, or matching options endpoint', () => {
    const parsedPooled = normalizeDatabaseTarget('postgresql://u:p@ep-alpha-pooler.us-east-2.aws.neon.tech/tg_fixture?sslmode=require');
    const parsedDirect = normalizeDatabaseTarget('postgresql://other:pass@ep-alpha.us-east-2.aws.neon.tech/neondb?sslmode=verify-full');
    assert.equal(parsedPooled.normalizedHost, parsedDirect.normalizedHost);
    assert.equal(parsedPooled.endpointId, 'ep-alpha');

    // Pooled vs direct on same Neon endpoint
    assert.throws(
      () => assertDistinctFixtureDatabaseUrls({
        ...PREVIEW_ENV,
        DATABASE_URL: 'postgresql://dev_user:dev_pass@ep-alpha.us-east-2.aws.neon.tech/neondb?sslmode=require',
        TG_SYNTHETIC_DATABASE_URL: 'postgresql://fixture_user:other_pass@ep-alpha-pooler.us-east-2.aws.neon.tech/tg_fixture?sslmode=verify-full&application_name=fixture',
        TG_SYNTHETIC_EXPECTED_ENDPOINT: undefined
      }),
      /distinct endpoint\/branch/i
    );

    // Same host with different credentials and query params
    assert.throws(
      () => assertDistinctFixtureDatabaseUrls({
        ...PREVIEW_ENV,
        DATABASE_URL: 'postgresql://dev_user:dev_pass@ep-shared-dev-pooler.us-east-2.aws.neon.tech/neondb?sslmode=require',
        TG_SYNTHETIC_DATABASE_URL: 'postgresql://fixture_role:new_pass@ep-shared-dev.us-east-2.aws.neon.tech/tg_fixture?sslmode=require&connect_timeout=10',
        TG_SYNTHETIC_EXPECTED_ENDPOINT: undefined
      }),
      /distinct endpoint\/branch/i
    );

    // Same Neon endpoint via SNI-less options=endpoint=...
    assert.throws(
      () => assertDistinctFixtureDatabaseUrls({
        ...PREVIEW_ENV,
        DATABASE_URL: 'postgresql://dev_user:dev_pass@ep-shared-dev.us-east-2.aws.neon.tech/neondb?sslmode=require',
        TG_SYNTHETIC_DATABASE_URL: 'postgresql://fixture_role:pass@us-east-2.aws.neon.tech/tg_fixture?sslmode=require&options=endpoint%3Dep-shared-dev-pooler',
        TG_SYNTHETIC_EXPECTED_ENDPOINT: undefined
      }),
      /distinct endpoint\/branch/i
    );

    // Mismatched TG_SYNTHETIC_EXPECTED_ENDPOINT rejected
    assert.throws(
      () => assertDistinctFixtureDatabaseUrls({
        ...PREVIEW_ENV,
        TG_SYNTHETIC_EXPECTED_ENDPOINT: 'ep-different-endpoint.us-east-2.aws.neon.tech'
      }),
      /endpoint mismatch/i
    );

    // Matching TG_SYNTHETIC_EXPECTED_BRANCH_ID and TG_SHARED_BRANCH_ID rejected
    assert.throws(
      () => assertDistinctFixtureDatabaseUrls({
        ...PREVIEW_ENV,
        TG_SYNTHETIC_EXPECTED_BRANCH_ID: 'br-same-001',
        TG_SHARED_BRANCH_ID: 'br-same-001'
      }),
      /distinct endpoint\/branch/i
    );
  });

  test('P0: verifyFixtureDatabaseIsolation rejects rolsuper, rolbypassrls, rolcreaterole, rolcreatedb, rolreplication, and branch mismatch', async () => {
    const id = generateFixtureIdentity();
    const ctx = fixtureContext({env: PREVIEW_ENV, origin: PREVIEW_ORIGIN, fixtureId: id.fixtureId, wallet: id.wallet});

    const privilegeCases = [
      [{isSuperuser: true}, /non-superuser/i],
      [{bypassRls: true}, /bypass RLS/i],
      [{canCreateRole: true}, /CREATEROLE/i],
      [{canCreateDb: true}, /CREATEDB/i],
      [{isReplication: true}, /REPLICATION/i],
      [{bypassRls: null}, /least-privilege/i],
      [{neonBranchId: 'br-wrong-branch'}, /Neon branch ID mismatch/i],
      [{neonBranchId: 'br-shared-dev-000'}, /branch/i]
    ];

    for (const [opts, pattern] of privilegeCases) {
      const badDb = createStatefulMockDb(opts);
      await assert.rejects(
        verifyFixtureDatabaseIsolation(badDb.sql, ctx, {env: PREVIEW_ENV}),
        pattern
      );
    }

    const okDb = createStatefulMockDb();
    const att = await verifyFixtureDatabaseIsolation(okDb.sql, ctx, {env: PREVIEW_ENV});
    assert.equal(att.database, 'tg_fixture');
    assert.equal(att.role, 'tg_fixture_role');
    assert.equal(att.endpoint, 'ep-isolated-fixture.us-east-2.aws.neon.tech');
    assert.equal(att.neonBranchId, 'br-isolated-fixture-001');
    assert.equal(att.isSuperuser, false);
    assert.equal(att.bypassRls, false);
    assert.equal(att.canCreateRole, false);
    assert.equal(att.canCreateDb, false);
    assert.equal(att.isReplication, false);
    assert.equal(att.leastPrivilegeVerified, true);
    assert.equal(att.devOrgId, DEV_ORG_ID);
  });

  test('SQL helpers scope every statement strictly to fixture organizationId, organizationName, wallet, and exclude DEV_ORG_ID', async () => {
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
      transaction: async stmts => stmts
    };
    await enableFixture(sql, ctx, {payrollUsd: 10000});
    await claimFixture(sql, ctx);
    await cleanupFixture(sql, ctx);
    // enable (2) + claim (1) + cleanup (5 atomic statements) = 8
    assert.equal(queries.length, 8);
    for (const x of queries) {
      assert.equal(x.p[0], ctx.organizationId);
      assert.equal(x.p[1], ctx.organizationName);
    }
    const cleanupQueries = queries.slice(3);
    assert.match(cleanupQueries[0].q, /SELECT id FROM organizations WHERE id=\$1 AND name=\$2 AND id<>\$3 FOR UPDATE/);
    assert.match(cleanupQueries[1].q, /DELETE FROM alert_events/);
    assert.match(cleanupQueries[2].q, /DELETE FROM scans/);
    assert.match(cleanupQueries[3].q, /DELETE FROM monitored_wallets/);
    assert.match(cleanupQueries[4].q, /DELETE FROM organizations WHERE id=\$1 AND name=\$2 AND id<>\$3/);
    assert.equal(cleanupQueries[4].p[2], DEV_ORG_ID);
  });
});

describe('TG-WIN-001-A preview-only authenticated fixture API, drift guards, dev-org proof & full cleanup', () => {
  test('route fails closed with 404 outside preview, 403 on wrong origin, 503 on same/pooled DB URL, and 401 without valid token', async () => {
    const r404Get = await routeGet(new Request(`${PREVIEW_ORIGIN}/api/synthetic-fixture`));
    assert.equal(r404Get.status, 404);
    assert.equal(r404Get.headers.get('cache-control'), 'no-store');
    const r404Post = await routePost(new Request(`${PREVIEW_ORIGIN}/api/synthetic-fixture`, {method: 'POST', body: '{}'}));
    assert.equal(r404Post.status, 404);
    assert.equal(r404Post.headers.get('cache-control'), 'no-store');

    const prodRes = await handleFixturePost(
      new Request(`${PREVIEW_ORIGIN}/api/synthetic-fixture`, {
        method: 'POST',
        headers: {authorization: `Bearer ${TOKEN}`},
        body: JSON.stringify({action: 'enable'})
      }),
      {env: {...PREVIEW_ENV, VERCEL_ENV: 'production'}}
    );
    assert.equal(prodRes.status, 404);

    const wrongOrigin = await handleFixturePost(
      new Request('https://wrong-origin.vercel.app/api/synthetic-fixture', {
        method: 'POST',
        headers: {authorization: `Bearer ${TOKEN}`},
        body: JSON.stringify({action: 'enable'})
      }),
      {env: PREVIEW_ENV}
    );
    assert.equal(wrongOrigin.status, 403);

    // Same DB URL AND pooled alternate URL on same branch -> 503
    for (const badDb of [
      SHARED_DB,
      'postgresql://fixture_app:other_pass@ep-shared-dev-pooler.us-east-2.aws.neon.tech/tg_fixture?sslmode=verify-full'
    ]) {
      const sameDb = await handleFixturePost(
        new Request(`${PREVIEW_ORIGIN}/api/synthetic-fixture`, {
          method: 'POST',
          headers: {authorization: `Bearer ${TOKEN}`},
          body: JSON.stringify({action: 'enable'})
        }),
        {env: {...PREVIEW_ENV, TG_SYNTHETIC_DATABASE_URL: badDb, TG_SYNTHETIC_EXPECTED_ENDPOINT: undefined}}
      );
      assert.equal(sameDb.status, 503);
    }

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

  test('P0: attestation runs before ALL 4 mutating actions (enable, tick, re_due, cleanup) and blocks config drift before mutating', async () => {
    const db = createStatefulMockDb();
    const deps = {env: PREVIEW_ENV, connectSql: () => db.sql, now: () => '2026-12-06T00:00:01.000Z'};

    const countAttestations = () => db.queryLog.filter(x => x.q.includes('FROM pg_roles')).length;
    const countSnapshots = () => db.queryLog.filter(x => x.q.includes('AS organizations_digest')).length;

    // 1. enable
    const enRes = await handleFixturePost(
      new Request(`${PREVIEW_ORIGIN}/api/synthetic-fixture`, {
        method: 'POST',
        headers: {authorization: `Bearer ${TOKEN}`},
        body: JSON.stringify({action: 'enable'})
      }),
      deps
    );
    assert.equal(enRes.status, 200);
    const en = await enRes.json();
    assert.equal(countAttestations(), 1);
    assert.equal(countSnapshots(), 2); // before + after
    assert.equal(en.devOrgProof.devOrgUnchanged, true);

    // 2. Simulate DB drift before tick -> MUST reject before mutating!
    db.state.databaseName = 'neondb';
    const driftTick = await handleFixturePost(
      new Request(`${PREVIEW_ORIGIN}/api/synthetic-fixture`, {
        method: 'POST',
        headers: {authorization: `Bearer ${TOKEN}`},
        body: JSON.stringify({action: 'tick', fixtureId: en.fixtureId, wallet: en.wallet})
      }),
      deps
    );
    assert.equal(driftTick.status, 502);
    assert.equal(db.scans.length, 0, 'Drifted tick must NOT mutate scans');
    assert.equal(countAttestations(), 2);

    // Restore DB, verify expectedIdentity endpoint/branch drift also blocks before mutating
    db.state.databaseName = 'tg_fixture';
    const driftEndpoint = await handleFixturePost(
      new Request(`${PREVIEW_ORIGIN}/api/synthetic-fixture`, {
        method: 'POST',
        headers: {authorization: `Bearer ${TOKEN}`},
        body: JSON.stringify({
          action: 'tick',
          fixtureId: en.fixtureId,
          wallet: en.wallet,
          expectedIdentity: {
            database: 'tg_fixture',
            role: 'tg_fixture_role',
            endpoint: 'ep-other-branch.us-east-2.aws.neon.tech',
            neonBranchId: 'br-isolated-fixture-001'
          }
        })
      }),
      deps
    );
    assert.equal(driftEndpoint.status, 502);
    assert.equal(db.scans.length, 0, 'Endpoint-drifted tick must NOT mutate scans');
    assert.equal(countAttestations(), 3);

    // Run tick with matching identity -> succeeds and attests + snapshots before/after
    const okTick = await handleFixturePost(
      new Request(`${PREVIEW_ORIGIN}/api/synthetic-fixture`, {
        method: 'POST',
        headers: {authorization: `Bearer ${TOKEN}`},
        body: JSON.stringify({action: 'tick', fixtureId: en.fixtureId, wallet: en.wallet})
      }),
      deps
    );
    assert.equal(okTick.status, 200);
    assert.equal(countAttestations(), 4);
    assert.equal(countSnapshots(), 4);

    // 3. Simulate role drift before re_due -> MUST reject before mutating!
    db.state.roleName = 'neondb_owner';
    const driftReDue = await handleFixturePost(
      new Request(`${PREVIEW_ORIGIN}/api/synthetic-fixture`, {
        method: 'POST',
        headers: {authorization: `Bearer ${TOKEN}`},
        body: JSON.stringify({action: 're_due', fixtureId: en.fixtureId, wallet: en.wallet})
      }),
      deps
    );
    assert.equal(driftReDue.status, 502);
    assert.equal(countAttestations(), 5);

    // Restore role, run re_due -> succeeds and attests + snapshots
    db.state.roleName = 'tg_fixture_role';
    const okReDue = await handleFixturePost(
      new Request(`${PREVIEW_ORIGIN}/api/synthetic-fixture`, {
        method: 'POST',
        headers: {authorization: `Bearer ${TOKEN}`},
        body: JSON.stringify({action: 're_due', fixtureId: en.fixtureId, wallet: en.wallet})
      }),
      deps
    );
    assert.equal(okReDue.status, 200);
    assert.equal(countAttestations(), 6);
    assert.equal(countSnapshots(), 6);

    // 4. Simulate rolbypassrls drift before cleanup -> MUST reject before deleting!
    db.state.bypassRls = true;
    const driftCleanup = await handleFixturePost(
      new Request(`${PREVIEW_ORIGIN}/api/synthetic-fixture`, {
        method: 'POST',
        headers: {authorization: `Bearer ${TOKEN}`},
        body: JSON.stringify({action: 'cleanup', fixtureId: en.fixtureId, wallet: en.wallet})
      }),
      deps
    );
    assert.equal(driftCleanup.status, 500);
    assert.equal(db.organizations.has(en.fixtureId), true, 'Drifted cleanup must NOT mutate DB');
    assert.equal(countAttestations(), 7);

    // Restore bypassRls, run cleanup -> succeeds, attests + snapshots, deletes ALL fixture rows
    db.state.bypassRls = false;
    const okCleanup = await handleFixturePost(
      new Request(`${PREVIEW_ORIGIN}/api/synthetic-fixture`, {
        method: 'POST',
        headers: {authorization: `Bearer ${TOKEN}`},
        body: JSON.stringify({action: 'cleanup', fixtureId: en.fixtureId, wallet: en.wallet})
      }),
      deps
    );
    assert.equal(okCleanup.status, 200);
    const cleanJson = await okCleanup.json();
    assert.equal(cleanJson.fullyAbsent, true);
    assert.equal(cleanJson.devOrgProof.devOrgUnchanged, true);
    assert.equal(countAttestations(), 8);
    assert.equal(countSnapshots(), 8);
  });

  test('P0: simulated shared dev-org mutation triggers fail-closed isolation error with redacted before/after proof', async () => {
    const db = createStatefulMockDb({
      onMutate(stage, {wallets}) {
        if (stage === 'enable_wallet') {
          // Simulate an unauthorized side-effect mutating the shared DEV_ORG_ID wallet
          const devWallet = wallets.get(`${DEV_ORG_ID}:11111111111111111111111111111111`);
          devWallet.enabled = true;
        }
      }
    });
    const deps = {env: PREVIEW_ENV, connectSql: () => db.sql};
    const res = await handleFixturePost(
      new Request(`${PREVIEW_ORIGIN}/api/synthetic-fixture`, {
        method: 'POST',
        headers: {authorization: `Bearer ${TOKEN}`},
        body: JSON.stringify({action: 'enable'})
      }),
      deps
    );
    assert.equal(res.status, 500);
    const json = await res.json();
    assert.equal(json.ok, false);
    assert.match(json.reason, /Shared development organization state changed/i);
    assert.equal(json.devOrgProof.devOrgUnchanged, false);
    assert.ok(json.devOrgProof.changedFields.includes('walletsDigest'));
    assert.notEqual(json.devOrgProof.before.walletsDigest, json.devOrgProof.after.walletsDigest);

    // Direct unit check on assertDevOrgUnchanged
    const snap1 = await snapshotDevOrg(db.sql);
    const snap2 = {...snap1, observationsCount: snap1.observationsCount + 1};
    assert.throws(() => assertDevOrgUnchanged(snap1, snap2), /Shared development organization state changed/i);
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

  test('full stateful lifecycle: enable -> tick 1 -> immediate tick 0 -> re-due dedup tick -> full cleanup (org + wallet + scans + events all absent) + dev-org unchanged proof', async () => {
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

    const mockFetcher = async (url, init = {}) => {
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
    assert.equal(evidence.steps.enable.isolation.bypassRls, false);
    assert.equal(evidence.steps.enable.isolation.leastPrivilegeVerified, true);
    assert.equal(evidence.steps.enable.devOrgUnchanged, true);

    assert.equal(evidence.steps.tick1.processed, 1);
    assert.equal(evidence.steps.tick1.events, 1);
    assert.equal(evidence.steps.tick1.present, true);
    assert.equal(evidence.steps.tick1.observationsCount, 1);
    assert.equal(evidence.steps.tick1.isolationAttested, true);
    assert.equal(evidence.steps.tick1.devOrgUnchanged, true);
    assert.ok(evidence.steps.tick1.alertCodes.includes('PAYROLL_COVERAGE:critical'));
    assert.equal(evidence.steps.tick1.historyCount, 1);

    assert.equal(evidence.steps.tick2ImmediateLock.processed, 0);
    assert.equal(evidence.steps.tick2ImmediateLock.events, 0);
    assert.equal(evidence.steps.tick2ImmediateLock.isolationAttested, true);
    assert.equal(evidence.steps.tick2ImmediateLock.devOrgUnchanged, true);

    assert.equal(evidence.steps.tick3ReDueDedup.processed, 1);
    assert.equal(evidence.steps.tick3ReDueDedup.events, 0);
    assert.equal(evidence.steps.tick3ReDueDedup.observationsCount, 2);
    assert.equal(evidence.steps.tick3ReDueDedup.observedAtUpdated, true);
    assert.equal(evidence.steps.tick3ReDueDedup.historyUnchanged, true);
    assert.equal(evidence.steps.tick3ReDueDedup.historyCount, 1);
    assert.equal(evidence.steps.tick3ReDueDedup.isolationAttested, true);
    assert.equal(evidence.steps.tick3ReDueDedup.devOrgUnchanged, true);

    // P1: Full cleanup proof — wallet, organization, observations, and events ALL deleted
    assert.equal(evidence.steps.cleanup.deletedWalletsCount, 1);
    assert.equal(evidence.steps.cleanup.deletedOrganizationsCount, 1);
    assert.equal(evidence.steps.cleanup.deletedObservationsCount, 2);
    assert.equal(evidence.steps.cleanup.deletedEventsCount, 1);
    assert.equal(evidence.steps.cleanup.presentAfterCleanup, false);
    assert.equal(evidence.steps.cleanup.organizationPresentAfterCleanup, false);
    assert.equal(evidence.steps.cleanup.observationsRemaining, 0);
    assert.equal(evidence.steps.cleanup.alertsRemaining, 0);
    assert.equal(evidence.steps.cleanup.eventsRemaining, 0);
    assert.equal(evidence.steps.cleanup.fullyAbsent, true);
    assert.equal(evidence.steps.cleanup.isolationAttested, true);
    assert.equal(evidence.steps.cleanup.devOrgUnchanged, true);

    // Fixture org AND wallet AND scans AND alert_events completely gone; dev org untouched
    assert.equal(db.organizations.has(evidence.fixtureId), false);
    assert.equal(db.organizations.size, 1);
    assert.equal(db.organizations.has(DEV_ORG_ID), true);
    assert.equal(db.wallets.size, 1);
    assert.equal(db.wallets.has(`${DEV_ORG_ID}:11111111111111111111111111111111`), true);
    assert.equal(db.scans.length, 0);
    assert.equal(db.alertEvents.length, 0);

    // Ensure zero INSERT INTO organizations occurred after enable
    const orgInserts = db.queryLog.filter(x => x.q.startsWith('INSERT INTO organizations'));
    assert.equal(orgInserts.length, 1, 'Only enableFixture may INSERT INTO organizations');

    // Ensure zero secret leakage in evidence JSON
    const serialized = JSON.stringify(evidence);
    assert.doesNotMatch(serialized, new RegExp(TOKEN));
    assert.doesNotMatch(serialized, /fixture_pass/);
    assert.doesNotMatch(serialized, /dev_pass/);
  });

  test('P1: concurrent tick vs cleanup race cannot re-create fixture organization or wallet', async () => {
    const db = createStatefulMockDb();
    const id = generateFixtureIdentity();
    const ctx = fixtureContext({env: PREVIEW_ENV, origin: PREVIEW_ORIGIN, fixtureId: id.fixtureId, wallet: id.wallet});
    await enableFixture(db.sql, ctx, {payrollUsd: 10000, maxConcentration: 0.6, minPayrollCoverage: 1});

    // Clear query log after enable so we can prove tick/re_due never INSERT INTO organizations
    db.queryLog.length = 0;

    // Simulate cleanup racing right between claimFixture and store.save (during scanFn)!
    const tickResult = await runFixtureTick(db.sql, ctx, {
      now: () => '2026-12-06T00:05:00.000Z',
      scanFn: async ({wallet, policy, now}) => {
        // Concurrent cleanup executes and deletes org + wallet while tick is scanning!
        const cleaned = await cleanupFixture(db.sql, ctx);
        assert.equal(cleaned.deletedWalletsCount, 1);
        assert.equal(cleaned.deletedOrganizationsCount, 1);
        return {
          wallet,
          at: now(),
          report: {total: 0, reserve: 0, stressedReserve: 0, coverage: 0, stressedCoverage: 0, positions: []},
          liquidity: {results: [], alerts: []},
          alerts: [{code: 'PAYROLL_COVERAGE', severity: 'critical'}],
          events: [{key: 'PAYROLL_COVERAGE', type: 'opened', at: now(), alert: {code: 'PAYROLL_COVERAGE', severity: 'critical'}}],
          policy
        };
      }
    });

    assert.equal(tickResult.processed, 0);
    assert.equal(tickResult.events, 0);
    assert.equal(tickResult.abortedBecauseCleanedUp, true);

    // Organization, wallet, scans, and alert_events MUST remain completely absent!
    const state = await readFixtureState(db.sql, ctx);
    assert.equal(state.fullyAbsent, true);
    assert.equal(state.organizationPresent, false);
    assert.equal(state.walletPresent, false);
    assert.equal(state.observationsCount, 0);
    assert.equal(state.eventsCount, 0);
    assert.equal(db.organizations.has(ctx.organizationId), false);
    assert.equal(db.wallets.has(`${ctx.organizationId}:${ctx.wallet}`), false);

    // Prove neither tick nor re_due ever ran INSERT INTO organizations or INSERT INTO monitored_wallets
    await reDueFixture(db.sql, ctx);
    const forbiddenInserts = db.queryLog.filter(
      x => x.q.includes('INSERT INTO organizations') || x.q.includes('INSERT INTO monitored_wallets')
    );
    assert.equal(forbiddenInserts.length, 0);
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

  test('P1: failed, ghost, or orphaned-org cleanup returns HTTP 500 with complete redacted residual evidence and zero secrets', async () => {
    // 1. Thrown SQL error during cleanup -> 500 with redacted secrets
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

    // 2. Ghost cleanup (wallet + org still present) -> 500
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
    assert.equal(gCleanJson.evidence.walletPresentAfterAttempt, true);
    assert.equal(gCleanJson.evidence.organizationPresentAfterAttempt, true);
    assert.equal(gCleanJson.evidence.fullyAbsent, false);

    // 3. Orphaned organization row (wallet deleted, organization left behind) -> 500!
    const orphanDb = createStatefulMockDb({orphanOrgCleanup: true});
    const orphanDeps = {env: PREVIEW_ENV, connectSql: () => orphanDb.sql, now: () => '2026-12-05T19:59:00.000Z'};
    const oEnable = await (await handleFixturePost(
      new Request(`${PREVIEW_ORIGIN}/api/synthetic-fixture`, {
        method: 'POST',
        headers: {authorization: `Bearer ${TOKEN}`},
        body: JSON.stringify({action: 'enable'})
      }),
      orphanDeps
    )).json();
    const oClean = await handleFixturePost(
      new Request(`${PREVIEW_ORIGIN}/api/synthetic-fixture`, {
        method: 'POST',
        headers: {authorization: `Bearer ${TOKEN}`},
        body: JSON.stringify({action: 'cleanup', fixtureId: oEnable.fixtureId, wallet: oEnable.wallet})
      }),
      orphanDeps
    );
    assert.equal(oClean.status, 500);
    const oCleanJson = await oClean.json();
    assert.equal(oCleanJson.cleanupFailed, true);
    assert.equal(oCleanJson.evidence.walletPresentAfterAttempt, false);
    assert.equal(oCleanJson.evidence.organizationPresentAfterAttempt, true);
    assert.equal(oCleanJson.evidence.fullyAbsent, false);

    // 4. Runner preserves failure evidence and rejects on cleanup failure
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
