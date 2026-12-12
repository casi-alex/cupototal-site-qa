// Lighthouse CI: rendimiento, accesibilidad, buenas prácticas y SEO con umbrales.
// Producción por defecto; con SITE_DIR levanta el servidor local que imita Cloudflare.
const SITE_DIR = process.env.SITE_DIR;
const PORT = process.env.PORT || 4175;
const BASE = SITE_DIR ? `http://localhost:${PORT}` : (process.env.BASE_URL || 'https://cupototal.com').replace(/\/$/, '');
const RUTAS = ['/', '/servicios', '/para/spa', '/asistente-ia', '/equipo'];

module.exports = {
  ci: {
    collect: {
      url: RUTAS.map((r) => BASE + r),
      numberOfRuns: 3, // mediana de 3 corridas: el rendimiento varía entre ejecuciones
      ...(SITE_DIR ? { startServerCommand: `node scripts/serve.mjs "${SITE_DIR}" ${PORT}`, startServerReadyPattern: 'Sirviendo' } : {}),
      ...(process.env.CHROME_PATH ? { chromePath: process.env.CHROME_PATH } : {}),
      settings: { chromeFlags: '--no-sandbox --headless=new' }, // perfil móvil (predeterminado de Lighthouse)
      // Accesibilidad en 0.85 = línea base 12-dic (portada 0.88, asistente-ia 0.86). Subir a 0.9 al corregir a11y-conocidos.json.
    },
    assert: {
      assertions: {
        'categories:performance': ['error', { minScore: 0.8, aggregationMethod: 'median-run' }],
        'categories:accessibility': ['error', { minScore: 0.85, aggregationMethod: 'median-run' }],
        'categories:best-practices': ['error', { minScore: 0.9, aggregationMethod: 'median-run' }],
        'categories:seo': ['error', { minScore: 0.95, aggregationMethod: 'median-run' }],
        'largest-contentful-paint': ['warn', { maxNumericValue: 3000, aggregationMethod: 'median-run' }],
        'cumulative-layout-shift': ['error', { maxNumericValue: 0.1, aggregationMethod: 'median-run' }],
      },
    },
    upload: { target: 'filesystem', outputDir: './lhci-reportes' },
  },
};
