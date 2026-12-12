import { test, expect, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import fs from 'node:fs';
import path from 'node:path';
import { MUESTRA } from './sitio';

// axe-core (WCAG 2.1 A/AA) sobre una muestra por tipo de página, en los dos temas del sitio.
// - Falla con impacto "serious"/"critical" que NO esté en a11y-conocidos.json (regresión nueva).
// - Lo conocido queda como aviso en el reporte; si ya se corrigió, también se avisa para quitarlo de la base.
// - "moderate"/"minor" siempre son aviso.
// Regenerar la base: ACTUALIZAR_A11Y=1 npx playwright test accesibilidad && node scripts/a11y-base.mjs
const TEMAS = ['claro', 'navy'] as const;
type Base = Record<string, { motivo: string; rutas: string[] }>;
const BASE: Base = JSON.parse(fs.readFileSync(path.resolve('a11y-conocidos.json'), 'utf8'));
const conocido = (regla: string, ruta: string) => BASE[regla]?.rutas.includes(ruta) ?? false;

async function abrir(page: Page, ruta: string, tema: (typeof TEMAS)[number]) {
  await page.addInitScript((t) => { try { if (t === 'navy') localStorage.setItem('ct-tema', 'navy'); } catch {} }, tema);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(ruta, { waitUntil: 'load' });
  // AOS oculta elementos hasta que entran en pantalla: forzarlos visibles para auditar el estado final.
  await page.addStyleTag({ content: '[data-aos]{opacity:1!important;transform:none!important;transition:none!important}' });
}

for (const tema of TEMAS) {
  test.describe(`Accesibilidad (tema ${tema})`, () => {
    for (const ruta of MUESTRA) {
      test(`${ruta}`, async ({ page }, info) => {
        await abrir(page, ruta, tema);
        const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
        type V = (typeof r.violations)[number];
        const fmt = (v: V) =>
          `[${v.impact}] ${v.id}: ${v.help} (${v.nodes.length}) → ${v.nodes.slice(0, 3).map((n) => n.target.join(' ')).join(' | ')}`;
        const graves = r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
        const nuevas = graves.filter((v) => !conocido(v.id, ruta));
        const avisos = [
          ...graves.filter((v) => conocido(v.id, ruta)).map((v) => `CONOCIDO ${fmt(v)}`),
          ...r.violations.filter((v) => !graves.includes(v)).map(fmt),
          ...Object.entries(BASE).filter(([id, b]) => b.rutas.includes(ruta) && !graves.some((v) => v.id === id))
            .map(([id]) => `CORREGIDO (quitar de a11y-conocidos.json si pasa en ambos temas): ${id}`),
        ];
        if (avisos.length) info.annotations.push({ type: 'aviso', description: avisos.join('\n') });
        await info.attach('axe.json', { body: JSON.stringify(r.violations, null, 2), contentType: 'application/json' });
        if (process.env.ACTUALIZAR_A11Y) {
          const dir = path.resolve('test-results', 'a11y');
          fs.mkdirSync(dir, { recursive: true });
          fs.writeFileSync(path.join(dir, `${tema}${ruta.replace(/\//g, '_')}.json`),
            JSON.stringify({ ruta, reglas: graves.map((v) => v.id) }));
          return;
        }
        expect(nuevas.map(fmt), 'violaciones graves nuevas (no están en a11y-conocidos.json)').toEqual([]);
      });
    }
  });
}
