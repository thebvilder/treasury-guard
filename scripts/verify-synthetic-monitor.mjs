// DISABLED: Legacy shared-org synthetic monitor script.
// This script previously targeted /api/monitor and /api/tick on the shared development
// organization without isolated database verification.
// Use the isolated preview fixture verifier instead:
//   TG_SYNTHETIC_FIXTURE_TOKEN=... node scripts/verify-synthetic-fixture.mjs https://<isolated-preview-origin>

console.error(
  'REFUSED: scripts/verify-synthetic-monitor.mjs is disabled because it targeted the shared development organization via generic /api/monitor and /api/tick endpoints.\n' +
  'Use the isolated preview fixture verifier instead:\n' +
  '  TG_SYNTHETIC_FIXTURE_TOKEN=... node scripts/verify-synthetic-fixture.mjs https://<exact-preview-origin>'
);
process.exit(1);
