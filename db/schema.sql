-- PostgreSQL migration draft; not applied until a development database is provisioned.
BEGIN;
CREATE TABLE IF NOT EXISTS organizations (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 name text NOT NULL, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS monitored_wallets (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
 address text NOT NULL CHECK (address ~ '^[1-9A-HJ-NP-Za-km-z]{32,44}$'),
 policy jsonb NOT NULL CHECK (jsonb_typeof(policy)='object'),
 interval_seconds integer NOT NULL DEFAULT 300 CHECK (interval_seconds BETWEEN 60 AND 86400),
 next_scan_at timestamptz NOT NULL DEFAULT now(),
 enabled boolean NOT NULL DEFAULT true,
 UNIQUE (organization_id,address)
);
CREATE TABLE IF NOT EXISTS scans (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 wallet_id uuid NOT NULL REFERENCES monitored_wallets(id) ON DELETE CASCADE,
 observed_at timestamptz NOT NULL,
 report jsonb NOT NULL, liquidity jsonb NOT NULL,
 alerts jsonb NOT NULL, brief jsonb,
 UNIQUE(wallet_id,observed_at)
);
CREATE TABLE IF NOT EXISTS alert_events (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 scan_id uuid NOT NULL REFERENCES scans(id) ON DELETE CASCADE,
 alert_key text NOT NULL, event_type text NOT NULL CHECK(event_type IN ('opened','resolved','severity_changed')),
 observed_at timestamptz NOT NULL, alert jsonb NOT NULL,
 UNIQUE(scan_id,alert_key,event_type)
);
CREATE INDEX IF NOT EXISTS scans_wallet_time ON scans(wallet_id,observed_at DESC);
CREATE INDEX IF NOT EXISTS wallets_due ON monitored_wallets(next_scan_at) WHERE enabled;
-- No public data access. Production application roles and tenant isolation
-- policies must be configured and tested before introducing real customers.
ALTER TABLE organizations ENABLE ROW LEVEL SECURITY;
ALTER TABLE monitored_wallets ENABLE ROW LEVEL SECURITY;
ALTER TABLE scans ENABLE ROW LEVEL SECURITY;
ALTER TABLE alert_events ENABLE ROW LEVEL SECURITY;
-- Global count only; no question, wallet or user identity is persisted.
CREATE TABLE IF NOT EXISTS assistant_daily_budget(day date PRIMARY KEY, requests integer NOT NULL CHECK(requests >= 0));
COMMIT;
