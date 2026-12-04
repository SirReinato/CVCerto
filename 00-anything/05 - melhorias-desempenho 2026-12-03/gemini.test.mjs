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

test('ambas as tentativas respeitam o orçamento total e abortam o transporte', async () => {
  let calls = 0;
  const keepAlive = setTimeout(() => {}, 1000);
  try {
    const result = await generateWithGemini({
      key: 'mock', parts: [], schema, measure, totalMs: 80, attemptMs: 20,
      fetcher: async (_url, { signal }) => {
        calls++;
        return new Promise((_, reject) => signal.addEventListener('abort', () => reject(signal.reason), {once:true}));
      },
    });
    assert.equal(result, null);
    assert.equal(calls, 2);
  } finally {
    clearTimeout(keepAlive);
  }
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
