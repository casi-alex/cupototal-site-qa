import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { rutasSitemap, PROD_ORIGIN } from './sitio';

test.describe('sitemap.xml', () => {
  test('es válido, sin duplicados, URLs absolutas de producción y sin .html', async ({ request }) => {
    const xml = await (await request.get('/sitemap.xml')).text();
    expect(xml).toMatch(/<urlset[^>]+sitemaps\.org\/schemas\/sitemap\/0\.9/);
    const locs = [...xml.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/g)].map((m) => m[1]);
    expect(locs.length, 'el sitemap no debe estar vacío').toBeGreaterThan(0);
    expect(new Set(locs).size, 'URLs duplicadas en el sitemap').toBe(locs.length);
    for (const loc of locs) {
      expect.soft(loc.startsWith(PROD_ORIGIN + '/'), `${loc} no usa ${PROD_ORIGIN}`).toBe(true);
      expect.soft(loc, 'el sitemap debe listar URLs limpias').not.toMatch(/\.html$/);
    }
  });

  test('robots.txt permite rastrear y declara el sitemap', async ({ request }) => {
    const txt = await (await request.get('/robots.txt')).text();
    expect(txt).toMatch(/^Sitemap:\s*https:\/\/cupototal\.com\/sitemap\.xml\s*$/im);
    // Bloque para todos los agentes sin "Disallow: /" (Cloudflare puede anteponer reglas para bots de IA).
    const todos = txt.split(/(?=^User-agent:)/im).find((b) => /^User-agent:\s*\*\s*$/im.test(b));
    expect(todos, 'falta bloque User-agent: *').toBeTruthy();
    expect(todos!).not.toMatch(/^Disallow:\s*\/\s*$/im);
  });

  test('cada URL del sitemap responde 200 con HTML y sin redirección', async ({ request }) => {
    const rutas = await rutasSitemap();
    const fallas: string[] = [];
    await Promise.all(rutas.map(async (r) => {
      const res = await request.get(r, { maxRedirects: 0 });
      const tipo = res.headers()['content-type'] ?? '';
      if (res.status() !== 200 || !tipo.includes('text/html')) fallas.push(`${r} → ${res.status()} ${tipo}`);
    }));
    expect(fallas, 'URLs del sitemap con problema').toEqual([]);
  });

  // Solo en modo carpeta local: detecta páginas huérfanas (existen pero no están en el sitemap).
  test('toda página .html de la carpeta está en el sitemap', async () => {
    const dir = process.env.SITE_DIR;
    test.skip(!dir, 'solo con SITE_DIR (carpeta local)');
    const ignorar = /^(_backup-|\.|herramientas|node_modules)/;
    // Excepciones justificadas: ruta → motivo.
    const EXCEPCIONES: Record<string, string> = {
      '/404': 'página de error, no se indexa',
      '/servicios/asistente-citas': 'URL antigua enlazada desde historias destacadas; no indexar',
    };
    const html: string[] = [];
    const walk = (d: string, rel = '') => {
      for (const e of fs.readdirSync(d, { withFileTypes: true })) {
        const r = path.posix.join(rel, e.name);
        if (!rel && ignorar.test(e.name)) continue;
        if (e.isDirectory()) walk(path.join(d, e.name), r);
        else if (e.name.endsWith('.html')) html.push('/' + r.replace(/(^|\/)index\.html$/, '$1').replace(/\.html$/, ''));
      }
    };
    walk(dir!);
    const enSitemap = new Set(await rutasSitemap());
    const huerfanas = html.filter((r) => !enSitemap.has(r) && !EXCEPCIONES[r]);
    expect(huerfanas, 'páginas fuera del sitemap (agrégalas o justifícalas en EXCEPCIONES)').toEqual([]);
  });
});
