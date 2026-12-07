// Executar na raiz após npm run build, com configuração pública de teste.
import assert from 'node:assert/strict';
import { preview } from 'vite';
import { chromium } from 'playwright';
import { performance } from 'node:perf_hooks';

const server = await preview({ preview: { host: '127.0.0.1', port: 0 } });
const origin = 'http://127.0.0.1:' + server.httpServer.address().port;
let browser;
try {
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM_EXECUTABLE || undefined });
  for (const count of [1, 20, 1, 20, 1, 20, 50, 101]) {
    const page = await browser.newPage({ serviceWorkers: 'block' });
    const user = { id: '00000000-0000-4000-8000-000000000004', aud: 'authenticated', role: 'authenticated', email: 'teste@example.invalid', app_metadata: {}, user_metadata: {} };
    await page.addInitScript(user => localStorage.setItem('sb-placeholder-auth-token', JSON.stringify({
      user, access_token: 'mock-token', refresh_token: 'mock-refresh', expires_at: Math.floor(Date.now()/1000)+3600, token_type: 'bearer'
    })), user);
    let summaryReads = 0;
    let resumeReads = 0;
    await page.route('**/*', async route => {
      const url = new URL(route.request().url());
      if (url.origin === origin) return route.continue();
      if (url.hostname !== 'placeholder.supabase.co') return route.abort();
      const table = url.pathname.split('/').pop();
      const row = table === 'profiles' ? { is_active: true, daily_ai_quota: 10 } : { used_count: 0 };
      let json = [];
      if (['profiles','ai_daily_usage'].includes(table)) json = route.request().headers().accept?.includes('object') ? row : [row];
      if (table === 'user_roles') json = [{ role: 'user' }];
      if (table === 'user') json = user;
      if (table === 'resume_versions') {
        resumeReads++;
        assert.equal(url.searchParams.get('application_id'), 'eq.1');
      }
      if (table === 'job_applications') {
        const id = url.searchParams.get('id');
        if (id) {
          json = { jobs: { title: 'Vaga 0', raw_description: 'Descrição da vaga' } };
        } else {
          const select = url.searchParams.get('select');
          assert.ok(!select.includes('raw_description') && !select.includes('analysis'));
          summaryReads++;
          const offset = Number(url.searchParams.get('offset'));
          const limit = Number(url.searchParams.get('limit'));
          json = Array.from({length: Math.min(count - offset, limit)}, (_, i) => ({
            id: String(offset+i+1), status: 'rascunho', created_at: '2026-12-03',
            jobs: {title: 'Vaga ' + (offset+i)}
          }));
        }
      }
      await route.fulfill({json});
    });
    await page.addInitScript(() => {
      window.pdfCreations = 0;
      const create = URL.createObjectURL.bind(URL);
      URL.createObjectURL = blob => {
        if (blob.type === "application/pdf") window.pdfCreations++;
        return create(blob);
      };
    });
    const pdfRequests = [];
    page.on('request', request => {
      if (/\/(?:pdf|react-pdf\.browser)-[^/]+\.js$/.test(request.url())) pdfRequests.push(request.url());
    });
    await page.goto(origin);
    const tab = page.getByText('CRM Candidaturas', {exact: true});
    await tab.waitFor();
    await page.waitForFunction(n => [...document.querySelectorAll('.count-badge')].some(el => el.textContent === String(n)), count);
    const start = performance.now();
    await tab.click();
    await page.getByRole('heading', {name: 'Vaga ' + (count-1), exact:true}).waitFor();
    const cardsMs = Math.round(performance.now()-start);
    assert.equal(await page.evaluate(() => window.pdfCreations), 0);
    assert.equal(pdfRequests.length, 0);
    assert.equal(resumeReads, 0);
    assert.equal(summaryReads, count > 100 ? 2 : 1);
    if (count === 50) {
      const waiting = page.waitForEvent('download');
      await page.getByRole('button', {name:'Baixar CV da Vaga'}).first().click();
      const pdf = await waiting;
      assert.equal(pdf.suggestedFilename(), 'cv-curriculo-1.pdf');
      assert.equal(await page.evaluate(() => window.pdfCreations), 1);
      assert.equal(await pdf.failure(), null);
      assert.equal(resumeReads, 1);
      for (const template of ['Clássico Geométrico Oficial', 'Modern Tech Blue ATS', 'Minimalista']) {
        await page.getByText('Visualizar Currículo', {exact:true}).click();
        await page.getByRole('button', {name: new RegExp(template, 'i')}).first().click();
        const exportEvent = page.waitForEvent('download');
        await page.getByRole('button', {name:'Baixar PDF Oficial'}).click();
        const exported = await exportEvent;
        assert.equal(exported.suggestedFilename(), 'cv-curriculo.pdf');
        assert.equal(await exported.failure(), null);
      }
    }
    console.log(JSON.stringify({count, cardsMs, pdfCreations: await page.evaluate(() => window.pdfCreations)}));
    await page.close();
  }
} finally {
  await browser?.close();
  await server.close();
}
