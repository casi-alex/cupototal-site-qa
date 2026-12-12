// Servidor estático que imita el comportamiento de Cloudflare Workers Static Assets
// (html_handling "auto-trailing-slash" + not_found_handling "404-page" + .assetsignore).
// Sirve para probar una carpeta local ANTES de desplegar, con las mismas reglas que producción.
// Uso: node scripts/serve.mjs <carpeta-del-sitio> [puerto]
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(process.argv[2] || process.env.SITE_DIR || '.');
const port = Number(process.argv[3] || process.env.PORT || 4173);

if (!fs.existsSync(path.join(root, 'index.html'))) {
  console.error(`No encuentro index.html en ${root}`);
  process.exit(2);
}

// .assetsignore: un patrón por línea, '*' como comodín (igual que en Cloudflare, simplificado).
const ignore = (() => {
  const f = path.join(root, '.assetsignore');
  if (!fs.existsSync(f)) return [];
  return fs.readFileSync(f, 'utf8').replace(/^﻿/, '').split(/\r?\n/)
    .map((l) => l.trim()).filter((l) => l && !l.startsWith('#'))
    .map((p) => new RegExp('^' + p.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '[^/]*') + '(/|$)'));
})();
const ignored = (rel) => ignore.some((re) => re.test(rel));

const TYPES = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript',
  '.json': 'application/json', '.xml': 'application/xml', '.txt': 'text/plain; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
  '.webp': 'image/webp', '.ico': 'image/x-icon', '.mp4': 'video/mp4', '.woff2': 'font/woff2',
};

// Devuelve la ruta real del archivo si existe y no está ignorado.
function file(rel) {
  if (ignored(rel)) return null;
  const abs = path.join(root, rel);
  if (!abs.startsWith(root)) return null; // path traversal
  try { return fs.statSync(abs).isFile() ? abs : null; } catch { return null; }
}

function send(res, status, abs, head = false) {
  res.writeHead(status, { 'content-type': TYPES[path.extname(abs).toLowerCase()] || 'application/octet-stream' });
  if (head) return res.end();
  fs.createReadStream(abs).pipe(res);
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://x');
  let p;
  try { p = decodeURIComponent(url.pathname); } catch { res.writeHead(400); return res.end(); }
  const rel = p.replace(/^\/+/, '');
  const head = req.method === 'HEAD';
  const redirect = (to) => { res.writeHead(307, { location: to + url.search }); res.end(); };

  // /x.html -> /x  y  /dir/index.html -> /dir/
  if (rel.endsWith('.html') && file(rel)) {
    if (rel === 'index.html' || rel.endsWith('/index.html')) return redirect('/' + rel.slice(0, -'index.html'.length));
    return redirect('/' + rel.slice(0, -5));
  }
  if (rel === '' || rel.endsWith('/')) {
    const idx = file(rel + 'index.html');
    if (idx) return send(res, 200, idx, head);
    if (rel && file(rel.slice(0, -1) + '.html')) return redirect('/' + rel.slice(0, -1));
  } else {
    const exact = file(rel);
    if (exact) return send(res, 200, exact, head);
    const html = file(rel + '.html');
    if (html) return send(res, 200, html, head);
    if (file(rel + '/index.html')) return redirect('/' + rel + '/');
  }
  // 404-page: la 404.html más cercana hacia arriba
  let dir = path.posix.dirname('/' + rel);
  while (true) {
    const nf = file(path.posix.join(dir, '404.html').replace(/^\//, ''));
    if (nf) return send(res, 404, nf, head);
    if (dir === '/') break;
    dir = path.posix.dirname(dir);
  }
  res.writeHead(404, { 'content-type': 'text/plain' });
  res.end('404');
});

server.listen(port, () => console.log(`Sirviendo ${root} en http://localhost:${port}`));
