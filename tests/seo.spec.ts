import { test, expect } from '@playwright/test';
import { rutasSitemap, PROD_ORIGIN } from './sitio';
import { leer, type Meta } from './html';

// Reglas de SEO técnico del sitio (decididas en la auditoría del 11-dic):
// canonical absoluto = URL limpia de producción, Open Graph + Twitter completos, JSON-LD válido,
// títulos «… en México | Cupototal» en páginas comerciales, un solo <h1>, lang="es".
const TITULO_MAX = Number(process.env.TITULO_MAX || 70);   // aviso, no error: Google corta ~60-70 caracteres
const DESC_MIN = 70, DESC_MAX = 170;
const sinMexico = /^\/(aviso-privacidad|terminos-condiciones|casos-de-uso\/.*)$/; // excepción documentada

const paginas: Record<string, Meta> = {};

test.describe('SEO técnico', () => {
  test.beforeAll(async ({ request }) => {
    for (const r of await rutasSitemap()) paginas[r] = leer(await (await request.get(r)).text());
  });

  test('cada página tiene etiquetas obligatorias', async () => {
    const errores: string[] = [];
    const avisos: string[] = [];
    for (const [r, m] of Object.entries(paginas)) {
      const url = PROD_ORIGIN + r;
      const e = (cond: boolean, msg: string) => { if (!cond) errores.push(`${r}: ${msg}`); };
      e(m.lang === 'es' || m.lang === 'es-MX', `lang="${m.lang}"`);
      e(!!m.viewport, 'falta meta viewport');
      e(!!m.title, 'falta <title>');
      e(/Cupototal/.test(m.title ?? ''), `título sin marca: «${m.title}»`);
      if (!sinMexico.test(r)) e(/México/.test(m.title ?? ''), `título sin «México»: «${m.title}»`);
      if ((m.title ?? '').length > TITULO_MAX) avisos.push(`${r}: título de ${m.title!.length} caracteres`);
      e(!!m.description, 'falta meta description');
      const d = m.description?.length ?? 0;
      if (m.description && (d < DESC_MIN || d > DESC_MAX)) avisos.push(`${r}: description de ${d} caracteres`);
      e(m.canonical === url, `canonical «${m.canonical}» ≠ «${url}»`);
      e(!/noindex/i.test(m.robots ?? ''), 'tiene noindex');
      e(m.og.url === url, `og:url «${m.og.url}»`);
      for (const k of ['title', 'description', 'image', 'type', 'site_name', 'locale']) e(!!m.og[k], `falta og:${k}`);
      e(/^https:\/\//.test(m.og.image ?? ''), 'og:image debe ser absoluta');
      e(m.twitter.card === 'summary_large_image', `twitter:card «${m.twitter.card}»`);
      e(m.h1 === 1, `${m.h1} <h1> (debe haber 1)`);
      e(m.jsonld.length > 0, 'sin JSON-LD');
      for (const j of m.jsonld) {
        try { const o = JSON.parse(j); e(!!(o['@context'] && (o['@type'] || o['@graph'])), 'JSON-LD sin @context/@type'); }
        catch { errores.push(`${r}: JSON-LD inválido`); }
      }
    }
    if (avisos.length) test.info().annotations.push({ type: 'aviso', description: avisos.join('\n') });
    expect(errores).toEqual([]);
  });

  test('las imágenes og:image existen', async ({ request }) => {
    const imagenes = new Map<string, string>();
    for (const [r, m] of Object.entries(paginas)) if (m.og.image && !imagenes.has(m.og.image)) imagenes.set(m.og.image, r);
    const rotas: string[] = [];
    for (const [img, r] of imagenes) {
      // En modo local se prueba la misma ruta contra el servidor local, no contra producción.
      const res = await request.get(new URL(img).pathname);
      const tipo = res.headers()['content-type'] ?? '';
      if (!res.ok() || !tipo.startsWith('image/')) rotas.push(`${img} (${res.status()} ${tipo}) en ${r}`);
    }
    expect(rotas).toEqual([]);
  });

  test('títulos y descriptions no se repiten entre páginas', async () => {
    const dup = (campo: 'title' | 'description') => {
      const vistos = new Map<string, string[]>();
      for (const [r, m] of Object.entries(paginas)) {
        const v = m[campo]; if (!v) continue;
        vistos.set(v, [...(vistos.get(v) ?? []), r]);
      }
      return [...vistos].filter(([, rs]) => rs.length > 1).map(([v, rs]) => `«${v}»: ${rs.join(', ')}`);
    };
    expect.soft(dup('title'), 'títulos duplicados').toEqual([]);
    expect.soft(dup('description'), 'descriptions duplicadas').toEqual([]);
  });

  test('la portada declara la organización con su nombre alterno', async () => {
    const ld = paginas['/'].jsonld.map((j) => JSON.parse(j));
    const nodos = ld.flatMap((o) => o['@graph'] ?? [o]);
    const org = nodos.find((n) => /Organization|LocalBusiness/.test(String(n['@type'])));
    expect(org, 'falta Organization en JSON-LD').toBeTruthy();
    expect(org.name).toMatch(/Cupototal/i);
    expect(JSON.stringify(org.alternateName ?? '')).toMatch(/Cupo Total/);
    expect(org.url).toMatch(/^https:\/\/cupototal\.com\/?$/);
  });
});
