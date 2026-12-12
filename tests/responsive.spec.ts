import { test, expect } from '@playwright/test';
import { MUESTRA } from './sitio';

// Proyecto "celular" (Pixel 7) + 360 px: nada debe desbordar a lo ancho ni quedar fuera de pantalla.
for (const ancho of [360, 412]) {
  test.describe(`Celular ${ancho} px`, () => {
    test.use({ viewport: { width: ancho, height: 800 } });
    for (const ruta of MUESTRA) {
      test(`${ruta} sin scroll horizontal`, async ({ page }) => {
        await page.goto(ruta, { waitUntil: 'load' });
        const r = await page.evaluate(() => {
          const vw = document.documentElement.clientWidth;
          // Elementos visibles cuyo borde derecho se sale del viewport (ignora los que están dentro de un contenedor con scroll propio)
          const fuera = [...document.querySelectorAll<HTMLElement>('body *')].filter((el) => {
            const b = el.getBoundingClientRect();
            if (b.width === 0 || b.height === 0 || b.right <= vw + 1) return false;
            for (let p = el.parentElement; p; p = p.parentElement) {
              const s = getComputedStyle(p);
              if (/(auto|scroll|hidden|clip)/.test(s.overflowX) && p !== document.body && p !== document.documentElement) return false;
            }
            return getComputedStyle(el).position !== 'fixed';
          }).slice(0, 5).map((el) => `${el.tagName.toLowerCase()}${el.className ? '.' + String(el.className).trim().split(/\s+/).join('.') : ''} (${Math.round(el.getBoundingClientRect().right)} px)`);
          return { vw, sw: document.documentElement.scrollWidth, fuera };
        });
        expect(r.fuera, `elementos que se salen de ${r.vw} px`).toEqual([]);
        expect(r.sw, 'scroll horizontal').toBeLessThanOrEqual(r.vw + 1);
      });
    }
  });
}

test('el menú móvil abre y cierra con el botón', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 });
  await page.goto('/');
  const menu = page.locator('#mobileMenu');
  await expect(menu).not.toBeInViewport(); // fuera de pantalla (translateX 100%)
  await page.locator('#burger').click();
  await expect(menu).toHaveClass(/\bopen\b/);
  await expect(menu).toBeInViewport();
  await page.locator('#burger').click();
  await expect(menu).not.toHaveClass(/\bopen\b/);
});

test('el botón de tema cambia a navy y lo recuerda al recargar', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('html')).not.toHaveAttribute('data-tema', 'navy');
  await page.locator('footer .tema-tg').first().click();
  await expect(page.locator('html')).toHaveAttribute('data-tema', 'navy');
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-tema', 'navy');
});

test('sin errores de JavaScript en la muestra de páginas', async ({ page }) => {
  const errores: string[] = [];
  page.on('pageerror', (e) => errores.push(`${page.url()}: ${e.message}`));
  for (const ruta of MUESTRA) await page.goto(ruta, { waitUntil: 'load' });
  expect(errores).toEqual([]);
});
