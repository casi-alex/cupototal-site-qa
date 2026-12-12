// Utilidades compartidas: lista de páginas (desde sitemap.xml) y descarga de HTML.
import { request } from '@playwright/test';

export const PROD_ORIGIN = 'https://cupototal.com';
export const BASE_URL = (process.env.BASE_URL || PROD_ORIGIN).replace(/\/$/, '');

/** Ruta relativa ("/para/spa") a partir de una URL absoluta de producción. */
export const ruta = (loc: string) => new URL(loc).pathname;

let cache: string[] | null = null;
/** Rutas del sitemap. Fuente única de verdad: si una página no está aquí, no se prueba (y eso ya es un hallazgo). */
export async function rutasSitemap(): Promise<string[]> {
  if (cache) return cache;
  const ctx = await request.newContext({ baseURL: BASE_URL });
  const res = await ctx.get('/sitemap.xml');
  if (!res.ok()) throw new Error(`sitemap.xml respondió ${res.status()}`);
  const xml = await res.text();
  await ctx.dispose();
  const locs = [...xml.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/g)].map((m) => m[1]);
  if (locs.length === 0) throw new Error('sitemap.xml sin <loc>');
  cache = locs.map(ruta);
  return cache;
}

/** Muestra representativa para pruebas caras (axe, Lighthouse): una por tipo de página. */
export const MUESTRA = [
  '/', '/servicios', '/servicios/asistente-chat', '/asistente-ia', '/para/spa', '/para/salud',
  '/casos-de-uso/', '/casos-de-uso/clinica', '/acerca-de', '/equipo', '/terminos-condiciones', '/aviso-privacidad',
];
