import assert from 'node:assert/strict';
import { test } from 'node:test';
import { generateWithGemini } from '../../supabase/functions/_shared/gemini.ts';

const schema = { safeParse: value => value?.valid ? {success:true,data:value} : {success:false} };
const ok = new Response(JSON.stringify({candidates:[{content:{parts:[{text:'{"valid":true}'}]}}]}));
const measure = (_phase, fn) => fn();
const invoke = fetcher => generateWithGemini({key:'mock', parts:[], schema, measure, fetcher});

test('fallback após 503 retorna JSON validado', async () => {
  let calls = 0;
  const result = await invoke(async () => ++calls === 1 ? new Response(null,{status:503}) : ok.clone());
  assert.deepEqual(result?.data, {valid:true});
  assert.equal(calls, 2);
});

test('erro definitivo não tenta outro modelo', async () => {
  let calls = 0;
  assert.equal(await invoke(async () => { calls++; return new Response(null,{status:401}); }), null);
  assert.equal(calls, 1);
});

test('limita o timeout da última tentativa ao orçamento total e aborta o transporte', async ({ mock }) => {
  let elapsed = 0;
  const attempts = [];
  mock.method(performance, 'now', () => elapsed);
  mock.method(AbortSignal, 'timeout', (timeout) => {
    const controller = new AbortController();
    attempts.push({ timeout, controller });
    return controller.signal;
  });

  const result = await generateWithGemini({
    key: 'mock', parts: [], schema, measure, totalMs: 100, attemptMs: 75,
    fetcher: (_url, { signal }) => new Promise((_, reject) => {
      const { timeout, controller } = attempts.at(-1);
      assert.equal(signal, controller.signal);
      signal.addEventListener('abort', () => reject(signal.reason), { once: true });
      elapsed += timeout;
      controller.abort(new DOMException('Tempo esgotado', 'TimeoutError'));
    }),
  });

  assert.equal(result, null);
  assert.deepEqual(attempts.map(({ timeout }) => timeout), [75, 25]);
  assert.ok(attempts.every(({ controller }) => controller.signal.aborted));
});

test('resposta fora do contrato não é entregue', async () => {
  let calls = 0;
  const result = await invoke(async () => {
    if (++calls === 2) return ok.clone();
    return new Response(JSON.stringify({candidates:[{content:{parts:[{text:'{"valid":false}'}]}}]}));
  });
  assert.equal(result?.data.valid, true);
  assert.equal(calls, 2);
});
