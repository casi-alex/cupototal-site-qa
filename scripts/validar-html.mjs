// Valida el HTML de todas las páginas del sitemap con html-validate.
// Usa BASE_URL (producción por defecto) o SITE_DIR (levanta el servidor local que imita Cloudflare).
// Sale con 1 si hay errores; los "warn" solo se listan.
import { HtmlValidate, StaticConfigLoader, formatterFactory } from 'html-validate';
import fs from 'node:fs';
import { spawn } from 'node:child_process';

const SITE_DIR = process.env.SITE_DIR;
const PORT = Number(process.env.PORT || 4174);
const BASE = SITE_DIR ? `http://localhost:${PORT}` : (process.env.BASE_URL || 'https://cupototal.com').replace(/\/$/, '');

let servidor;
if (SITE_DIR) {
  servidor = spawn(process.execPath, ['scripts/serve.mjs', SITE_DIR, String(PORT)], { stdio: 'ignore' });
  for (let i = 0; i < 50; i++) {
    try { await fetch(BASE + '/'); break; } catch { await new Promise((r) => setTimeout(r, 100)); }
  }
}

try {
  const res = await fetch(BASE + '/sitemap.xml');
  if (!res.ok) throw new Error(`sitemap.xml respondió ${res.status}`);
  const rutas = [...(await res.text()).matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/g)].map((m) => new URL(m[1]).pathname);
  rutas.push('/esta-pagina-no-existe-qa'); // valida también la 404

  // Config explícita: las rutas web no son archivos, así que no se busca .htmlvalidate.json por carpeta.
  const config = JSON.parse(fs.readFileSync('.htmlvalidate.json', 'utf8'));
  const hv = new HtmlValidate(new StaticConfigLoader(config));
  const informes = [];
  for (const r of rutas) {
    const html = await (await fetch(BASE + r)).text();
    informes.push(await hv.validateString(html, r));
  }
  const resultados = informes.flatMap((i) => i.results);
  const errores = resultados.reduce((n, r) => n + r.errorCount, 0);
  const avisos = resultados.reduce((n, r) => n + r.warningCount, 0);
  if (resultados.length) console.log(formatterFactory('stylish')(resultados));
  console.log(`html-validate: ${rutas.length} páginas, ${errores} errores, ${avisos} avisos (${BASE})`);
  process.exitCode = errores > 0 ? 1 : 0;
} catch (e) {
  console.error('No se pudo validar:', e.message);
  process.exitCode = 2;
} finally {
  servidor?.kill();
}
