import { test, expect } from '@playwright/test';
import { rutasSitemap, BASE_URL } from './sitio';
import { leer, esInterno } from './html';

// Recorre todas las páginas del sitemap, junta enlaces y recursos internos y verifica que existan.
// Externos solo con EXTERNOS=1 (dependen de terceros y pueden bloquear robots).
test.describe('Enlaces y recursos', () => {
  test.describe.configure({ timeout: 180_000 });

  test('no hay enlaces internos rotos ni recursos faltantes', async ({ request }) => {
    const rutas = await rutasSitemap();
    const origen = new Map<string, string>(); // destino → primera página donde aparece
    const conHtml: string[] = [];
    for (const r of rutas) {
      const html = await (await request.get(r)).text();
      const base = new URL(r, BASE_URL).href;
      const m = leer(html);
      for (const href of m.enlaces) {
        if (!esInterno(href, base)) continue;
        const u = new URL(href, base);
        if (/\.html$/.test(u.pathname)) conHtml.push(`${r} → ${href}`);
        const destino = u.pathname;
        if (!origen.has(destino)) origen.set(destino, r);
      }
      for (const src of m.recursos) {
        if (!esInterno(src, base)) continue;
        const destino = new URL(src, base).pathname;
        if (!origen.has(destino)) origen.set(destino, r);
      }
    }
    const rotos: string[] = [];
    await Promise.all([...origen].map(async ([destino, desde]) => {
      const res = await request.get(destino); // sigue redirecciones
      if (res.status() >= 400) rotos.push(`${destino} (${res.status()}) en ${desde}`);
    }));
    expect(rotos.sort(), 'enlaces o recursos internos rotos').toEqual([]);
    expect(conHtml, 'enlaces internos con .html (deben ser URLs limpias)').toEqual([]);
  });

  test('enlaces externos responden (opcional)', async ({ request }) => {
    test.skip(!process.env.EXTERNOS, 'activar con EXTERNOS=1');
    const rutas = await rutasSitemap();
    const externos = new Map<string, string>();
    for (const r of rutas) {
      const base = new URL(r, BASE_URL).href;
      for (const href of leer(await (await request.get(r)).text()).enlaces) {
        if (!/^https?:/i.test(href) || esInterno(href, base)) continue;
        if (!externos.has(href)) externos.set(href, r);
      }
    }
    const rotos: string[] = [];
    await Promise.all([...externos].map(async ([url, desde]) => {
      try {
        const res = await request.get(url, { timeout: 15_000 });
        // 403/429: el sitio externo bloquea robots; no es un enlace roto.
        if (res.status() >= 400 && ![403, 429].includes(res.status())) rotos.push(`${url} (${res.status()}) en ${desde}`);
      } catch (e) {
        rotos.push(`${url} (${(e as Error).message.split('\n')[0]}) en ${desde}`);
      }
    }));
    expect(rotos.sort()).toEqual([]);
  });
});
