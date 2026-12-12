// Lectura de HTML "como lo ve un buscador": HTML crudo del servidor, sin ejecutar JavaScript.
export type Meta = {
  lang: string | null; title: string | null; description: string | null; canonical: string | null;
  robots: string | null; viewport: string | null; og: Record<string, string>; twitter: Record<string, string>;
  jsonld: string[]; h1: number; enlaces: string[]; recursos: string[];
};

const attr = (tag: string, name: string) => {
  const m = tag.match(new RegExp(`\\s${name}\\s*=\\s*("([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i'));
  return m ? decode(m[2] ?? m[3] ?? m[4] ?? '') : null;
};
const decode = (s: string) =>
  s.replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>');

export function leer(html: string): Meta {
  const sinComentarios = html.replace(/<!--[\s\S]*?-->/g, '');
  // Para buscar etiquetas se vacía el cuerpo de <script> (plantillas JS como '<img src="'+x+'">' no son enlaces reales).
  const sinScripts = sinComentarios.replace(/(<script\b[^>]*>)[\s\S]*?(<\/script>)/gi, '$1$2');
  const head = sinComentarios.split(/<\/head>/i)[0];
  const tags = (re: RegExp, src = sinComentarios) => [...src.matchAll(re)].map((m) => m[0]);
  const metas = tags(/<meta\b[^>]*>/gi, head);
  const meta = (key: string, val: string) => metas.find((t) => attr(t, key)?.toLowerCase() === val);
  const og: Record<string, string> = {}; const twitter: Record<string, string> = {};
  for (const t of metas) {
    const p = attr(t, 'property') ?? attr(t, 'name') ?? '';
    if (p.startsWith('og:')) og[p.slice(3)] = attr(t, 'content') ?? '';
    if (p.startsWith('twitter:')) twitter[p.slice(8)] = attr(t, 'content') ?? '';
  }
  const canon = tags(/<link\b[^>]*>/gi, head).find((t) => attr(t, 'rel')?.toLowerCase() === 'canonical');
  const htmlTag = sinComentarios.match(/<html\b[^>]*>/i)?.[0] ?? '';
  const title = head.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1];
  return {
    lang: attr(htmlTag, 'lang'),
    title: title != null ? decode(title.trim()) : null,
    description: meta('name', 'description') ? attr(meta('name', 'description')!, 'content') : null,
    canonical: canon ? attr(canon, 'href') : null,
    robots: meta('name', 'robots') ? attr(meta('name', 'robots')!, 'content') : null,
    viewport: meta('name', 'viewport') ? attr(meta('name', 'viewport')!, 'content') : null,
    og, twitter,
    jsonld: [...sinComentarios.matchAll(/<script[^>]*type\s*=\s*["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)].map((m) => m[1]),
    h1: tags(/<h1\b/gi, sinScripts).length,
    enlaces: tags(/<a\b[^>]*>/gi, sinScripts).map((t) => attr(t, 'href')).filter((h): h is string => !!h),
    recursos: [
      ...tags(/<(?:img|script|source|video|audio|iframe)\b[^>]*>/gi, sinScripts).flatMap((t) => [attr(t, 'src'), attr(t, 'poster')]),
      ...tags(/<link\b[^>]*>/gi).filter((t) => /stylesheet|icon|preload|manifest/i.test(attr(t, 'rel') ?? '')).map((t) => attr(t, 'href')),
    ].filter((h): h is string => !!h),
  };
}

/** true si el enlace apunta al propio sitio (relativo o al dominio de producción). */
export function esInterno(href: string, base: string) {
  if (/^(mailto:|tel:|javascript:|data:|#)/i.test(href)) return false;
  const u = new URL(href, base);
  return u.origin === new URL(base).origin || u.hostname === 'cupototal.com' || u.hostname === 'www.cupototal.com';
}
