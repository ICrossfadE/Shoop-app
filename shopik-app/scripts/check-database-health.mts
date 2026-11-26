import { getSupabaseConfig } from '../lib/supabase/config.ts';

// Run outside Supabase so the probe still runs when nobody opens the application.
async function checkDatabaseHealth() {
  if (process.argv.includes('--local')) process.loadEnvFile('.env.local');
  const config = getSupabaseConfig();
  if (!config) throw new Error('Configure NEXT_PUBLIC_SUPABASE_URL and a public Supabase key.');
  const response = await fetch(new URL('/rest/v1/rpc/shopik_health', config.url), {
    method: 'POST',
    headers: { apikey: config.key, 'Content-Type': 'application/json' },
    body: '{}',
    redirect: 'error',
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) throw new Error(`Database probe failed (HTTP ${response.status}). Check project status and migration 018.`);
  if (await response.json() !== true) throw new Error('Database probe returned an unexpected result.');
  console.log('PASS: Supabase database is available; no application data was read or written.');
}

// Do not print request headers, URLs, API keys or remote error bodies in CI logs.
checkDatabaseHealth().catch((error: unknown) => {
  console.error(error instanceof Error && /^(Configure |Database probe )/.test(error.message)
    ? error.message : 'Database probe could not complete. Check network access and project status.');
  process.exitCode = 1;
});
