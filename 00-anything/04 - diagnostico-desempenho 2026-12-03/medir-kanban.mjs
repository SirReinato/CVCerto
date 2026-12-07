// Executar na raiz após npm run build, com configuração pública de teste.
import { preview } from 'vite';
import { chromium } from 'playwright';
import { performance } from 'node:perf_hooks';

const server = await preview({ preview: { host: '127.0.0.1', port: 0 } });
const origin = 'http://127.0.0.1:' + server.httpServer.address().port;
let browser;
try {
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM_EXECUTABLE || undefined });
  for (const count of [1, 20, 1, 20, 1, 20]) {
    const page = await browser.newPage({ serviceWorkers: 'block' });
    const user = { id: '00000000-0000-4000-8000-000000000004', aud: 'authenticated', role: 'authenticated', email: 'teste@example.invalid', app_metadata: {}, user_metadata: {} };
    await page.addInitScript(user => localStorage.setItem('sb-placeholder-auth-token', JSON.stringify({
      user, access_token: 'mock-token', refresh_token: 'mock-refresh', expires_at: Math.floor(Date.now()/1000)+3600, token_type: 'bearer'
    })), user);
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
      if (table === 'job_applications') json = Array.from({length: count}, (_, i) => ({ id: String(i+1), status: 'rascunho', created_at: '2026-12-03', jobs: {title: 'Vaga ' + i} }));
      await route.fulfill({json});
    });
    await page.goto(origin);
    const tab = page.getByText('CRM Candidaturas', {exact: true});
    await tab.waitFor();
    await page.waitForFunction(() => document.querySelector('a[href^="blob:"]'));
    await page.waitForFunction(n => [...document.querySelectorAll('.count-badge')].some(el => el.textContent === String(n)), count);
    const start = performance.now();
    await tab.click();
    await page.getByRole('heading', {name: 'Vaga ' + (count-1), exact:true}).waitFor();
    const cardsMs = Math.round(performance.now()-start);
    await page.waitForFunction(n => document.querySelectorAll('a[href^="blob:"]').length >= n+1, count, { timeout: 90000 });
    console.log(JSON.stringify({count, cardsMs, allPdfMs: Math.round(performance.now()-start), blobLinks: await page.locator('a[href^="blob:"]').count()}));
    await page.close();
  }
} finally {
  await browser?.close();
  await server.close();
}
