# cupototal-site-qa

[![QA del sitio](https://github.com/casi-alex/cupototal-site-qa/actions/workflows/qa.yml/badge.svg)](https://github.com/casi-alex/cupototal-site-qa/actions/workflows/qa.yml)

QA automatizado sobre un sitio **en producción**: [cupototal.com](https://cupototal.com), sitio estático (≈ 95 páginas) servido con Cloudflare Workers Static Assets.

El repo contiene **solo las pruebas**. Corren contra producción en cada push, a diario y a demanda, y también contra una carpeta local **antes de desplegar**.

## Qué se prueba

| Área | Herramienta | Qué valida | Archivo |
|---|---|---|---|
| Sitemap y robots | Playwright (API) | sitemap válido, sin duplicados ni `.html`; cada URL responde 200 sin redirección; robots.txt declara el sitemap; páginas huérfanas (modo local) | `tests/sitemap.spec.ts` |
| Rutas privadas | Playwright (API) | respaldos `/_backup-*`, `.git`, `wrangler.jsonc`, herramientas internas → **404** | `tests/privado.spec.ts` |
| 404 y URLs limpias | Playwright | 404 propia con camino de regreso; `/x.html` redirige a `/x` | `tests/privado.spec.ts` |
| Enlaces | Playwright (API) | enlaces y recursos internos de **todas** las páginas sin 4xx/5xx; enlaces internos sin `.html`; externos opcionales | `tests/enlaces.spec.ts` |
| SEO técnico | Playwright (HTML crudo) | `lang`, título con marca y «México», description, canonical = URL limpia de producción, Open Graph + Twitter, `og:image` existe, JSON-LD válido, un solo `<h1>`, sin `noindex`, títulos/descriptions únicos | `tests/seo.spec.ts` |
| Accesibilidad | axe-core | WCAG 2.1 A/AA en 12 páginas tipo × 2 temas (claro y navy) | `tests/accesibilidad.spec.ts` |
| Celular | Playwright | sin scroll horizontal a 360 y 412 px; menú móvil; tema se recuerda; sin errores de JavaScript | `tests/responsive.spec.ts` |
| HTML válido | html-validate | todas las páginas del sitemap + la 404 | `scripts/validar-html.mjs` |
| Rendimiento | Lighthouse CI | perfil móvil, mediana de 3 corridas, umbrales por categoría y CLS | `lighthouserc.cjs` |

## Cómo correrlo

```bash
npm ci
npx playwright install --with-deps chromium

# Contra producción (por defecto)
npx playwright test
npm run html
npx lhci autorun

# Contra una carpeta local, antes de desplegar (mismas reglas que Cloudflare)
SITE_DIR=/ruta/al/sitio npx playwright test
SITE_DIR=/ruta/al/sitio npm run html
SITE_DIR=/ruta/al/sitio npx lhci autorun

# Opcionales
EXTERNOS=1 npx playwright test enlaces     # revisa también enlaces externos
npx playwright show-report                 # reporte HTML con trazas de fallas
```

PowerShell: `$env:SITE_DIR="C:\ruta\al\sitio"; npx playwright test`

## Decisiones de diseño

- **El sitemap es la fuente de verdad.** Las pruebas recorren lo que el sitemap publica; una página que no está ahí es un hallazgo (prueba de huérfanas).
- **SEO sobre HTML crudo**, sin ejecutar JavaScript: es lo que ven los buscadores.
- **Servidor local que imita a Cloudflare** (`scripts/serve.mjs`): URLs limpias (`auto-trailing-slash`), 404 propia (`404-page`) y `.assetsignore`. Así el modo local detecta antes de desplegar lo mismo que producción, incluido que un respaldo quede expuesto.
- **Línea base de accesibilidad** (`a11y-conocidos.json`): los problemas graves ya conocidos quedan documentados con su motivo y salen como aviso; **cualquier problema grave nuevo rompe el build**. Si uno se corrige, el reporte avisa para quitarlo de la base.
- **Avisos vs errores**: description fuera de rango y problemas moderados de axe son aviso (anotación en el reporte); lo que rompe indexación, enlaces, títulos o accesibilidad grave es error.
- **Reintento único en CI** para fallas de red puntuales contra producción; local sin reintentos.

## Evidencia: ¿las pruebas detectan fallas reales?

Prueba de mutación hecha a mano sobre una copia del sitio (12-dic-2026):

| Falla inyectada | Prueba que la detectó |
|---|---|
| Se borra el canonical de una página | `seo` → `canonical «null» ≠ …` |
| Enlace interno con `.html` | `enlaces` → `enlaces internos con .html` |
| `og:image` apunta a un archivo inexistente | `seo` → `las imágenes og:image existen` |
| Se quita `_backup-*` de `.assetsignore` | `privado` → `/_backup-prueba/index.html responde 404` |

## Hallazgos encontrados y corregidos (12-dic-2026)

La primera corrida encontró problemas reales en producción. Se corrigieron en el sitio y la línea base de accesibilidad quedó **vacía**: hoy cualquier problema grave rompe el build.

| Hallazgo | Fuente | Antes | Después |
|---|---|---|---|
| Problemas graves de accesibilidad (93 páginas × 2 temas) | axe-core | 221 nodos distintos | **0** |
| Contraste del azul de acento sobre navy (etiquetas, cifras) | axe `color-contrast` | 3.1:1 | ≥ 4.5:1 |
| Hora de las burbujas de chat | axe `color-contrast` | 2.8:1 | ≥ 4.5:1 |
| Botón de tema: texto visible distinto a su `aria-label` | axe `label-content-name-mismatch` | 93 páginas | 0 |
| Campos de la calculadora sin `<label>` | axe `label` | 2 | 0 |
| Chats de ejemplo con scroll sin acceso por teclado | axe `scrollable-region-focusable` | 58 páginas | 0 |
| Enlaces en párrafo distinguibles solo por color | axe `link-in-text-block` | 12 | 0 |
| Errores de HTML (`<button>` sin `type`, `aria-label` en `<div>` sin rol, `<tr>` sin `<tbody>`) | html-validate | 168 errores | **0** |
| Títulos de más de 70 caracteres | SEO | 15 | 0 |
| Lighthouse accesibilidad (portada / asistente IA) | Lighthouse | 0.88 / 0.86 | 0.97 / 0.96 |

Con la corrección se endurecieron los umbrales: título > 70 caracteres pasa de aviso a error, html-validate sin excepciones para esas reglas y Lighthouse accesibilidad ≥ 0.9.

Un falso positivo también se corrigió en la prueba: las animaciones de entrada (AOS) desplazan elementos 100 px antes de animar; la revisión de celular ahora mide primero el scroll real y luego el diseño final.

## Estructura

```
tests/            pruebas Playwright (+ utilidades html.ts, sitio.ts)
scripts/          serve.mjs (servidor tipo Cloudflare), validar-html.mjs, a11y-base.mjs
a11y-conocidos.json   línea base de accesibilidad
lighthouserc.cjs      umbrales de Lighthouse
.github/workflows/qa.yml   CI: push, PR, diario y manual
```

## Licencia

MIT
