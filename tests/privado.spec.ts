import { test, expect } from '@playwright/test';

// Rutas que NUNCA deben servirse en producción (respaldos, configuración, herramientas internas).
// Los nombres de respaldo siguen el patrón _backup-<fecha>-<tema>; se prueban ejemplos reales y genéricos.
const PRIVADAS = [
  '/_backup-7dic/index.html',
  '/_backup-18nov/index.html',
  '/_backup-12dic-seo/index.html',
  '/_backup-prueba/index.html',
  '/wrangler.jsonc',
  '/.assetsignore',
  '/.gitignore',
  '/.git/HEAD',
  '/.git/config',
  '/.wrangler/',
  '/herramientas/LEEME.md',
  '/herramientas/menu.py',
];

test.describe('Rutas privadas', () => {
  for (const ruta of PRIVADAS) {
    test(`${ruta} responde 404`, async ({ request }) => {
      const res = await request.get(ruta, { maxRedirects: 0 });
      expect(res.status()).toBe(404);
    });
  }
});

test.describe('404 y URLs limpias', () => {
  test('una ruta inexistente devuelve 404 con la página propia', async ({ page }) => {
    const res = await page.goto('/esta-pagina-no-existe-qa');
    expect(res?.status()).toBe(404);
    await expect(page).toHaveTitle(/no encontrada/i);
    // La 404 debe ofrecer un camino de regreso.
    await expect(page.locator('a[href="/"], a[href="./"], a[href="https://cupototal.com/"]').first()).toBeVisible();
  });

  for (const [sucia, limpia] of [['/servicios.html', '/servicios'], ['/para/spa.html', '/para/spa'], ['/index.html', '/']]) {
    test(`${sucia} redirige a ${limpia}`, async ({ request }) => {
      const res = await request.get(sucia, { maxRedirects: 0 });
      expect([301, 307, 308]).toContain(res.status());
      expect(new URL(res.headers()['location'], 'https://x').pathname).toBe(limpia);
    });
  }
});
