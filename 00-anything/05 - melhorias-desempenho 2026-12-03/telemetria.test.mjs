import assert from 'node:assert/strict';
import { test } from 'node:test';
import { aiTimings } from '../../supabase/functions/_shared/aiTimings.ts';

test('registra duração, tentativa, status e correlação sem copiar entrada', async () => {
  const lines = [];
  const old = console.info;
  console.info = line => lines.push(JSON.parse(line));
  try {
    const id = 'befe3999-d7df-4a99-baee-ff7f0ff11a79';
    const timing = aiTimings(new Request('http://test', {headers:{'x-request-id':id}}), 'analyze-job');
    await timing.measure('auth', async () => 1);
    await timing.measure('gemini', async () => 2);
    timing.finish(200);
    assert.equal(lines[0].id, id);
    assert.equal(lines[0].attempts, 1);
    assert.equal(lines[0].status, 200);
    assert.ok(lines[0].phases.auth[0] >= 0);
    assert.ok(lines[0].phases.gemini[0] >= 0);
    assert.equal(lines[0].flow, 'analyze-job');
  } finally {
    console.info = old;
  }
});
