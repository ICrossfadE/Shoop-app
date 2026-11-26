import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { test } from 'node:test';

const execute = promisify(execFile);

// Exercise the actual dependency-free CI entrypoint without contacting hosted Supabase.
test('database health CLI uses the public RPC and fails safely for invalid responses', async () => {
  for (const scenario of ['ok', 'http', 'false', 'network', 'missing']) {
    const setup = `
      import assert from 'node:assert/strict';
      const scenario = ${JSON.stringify(scenario)};
      process.env.NEXT_PUBLIC_SUPABASE_URL = scenario === 'missing' ? '' : 'https://fixture.supabase.co';
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = 'private-fixture-marker';
      globalThis.fetch = async (url, options) => {
        assert.equal(String(url), 'https://fixture.supabase.co/rest/v1/rpc/shopik_health');
        assert.equal(options.method, 'POST');
        assert.equal(options.headers.apikey, 'private-fixture-marker');
        assert.equal(options.body, '{}');
        assert.equal(options.redirect, 'error');
        if (scenario === 'network') throw Error('private-fixture-marker');
        return new Response(JSON.stringify(scenario === 'ok'), { status: scenario === 'http' ? 503 : 200 });
      };
    `;
    const result = await execute(process.execPath, ['--import', `data:text/javascript,${encodeURIComponent(setup)}`, 'scripts/check-database-health.mts'], { timeout: 15000 })
      .then(result => ({ ...result, code: 0 }), (error: { stdout: string; stderr: string; code: number }) => error);
    assert.equal(result.code, scenario === 'ok' ? 0 : 1, scenario);
    assert.ok(!`${result.stdout}${result.stderr}`.includes('private-fixture-marker'), 'No secrets in logs');
    assert.match(`${result.stdout}${result.stderr}`, scenario === 'ok' ? /PASS/ : /Configure |Database probe /);
  }
});
