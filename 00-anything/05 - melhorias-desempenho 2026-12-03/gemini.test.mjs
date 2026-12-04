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
