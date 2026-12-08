// Serveur statique minimal pour prévisualiser l'export (out/) et exécuter les tests E2E.
// Il applique les en-têtes de out/_headers (même syntaxe que Cloudflare Pages / Netlify),
// afin que les tests tournent sous la vraie politique de sécurité (CSP) de production.
// Usage : node scripts/serve-out.mjs [--port 3000]
import { createReadStream } from 'node:fs';
import { readFile, stat } from 'node:fs/promises';
import { createServer } from 'node:http';
import path from 'node:path';
import { createGzip } from 'node:zlib';

const root = path.resolve('out');
const portArgIndex = process.argv.indexOf('--port');
const port = Number(portArgIndex > -1 ? process.argv[portArgIndex + 1] : process.env.PORT || 3000);

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.wasm': 'application/wasm',
  '.bcmap': 'application/octet-stream',
  '.icc': 'application/vnd.iccprofile',
  '.webmanifest': 'application/manifest+json',
};

/** Parse le format `_headers` : un motif de chemin, puis des lignes indentées `Nom: valeur`. */
async function loadHeaderRules() {
  let source = '';
  try {
    source = await readFile(path.join(root, '_headers'), 'utf8');
  } catch {
    return [];
  }
  const rules = [];
  let current = null;
  for (const line of source.split('\n')) {
    if (!line.trim() || line.trim().startsWith('#')) continue;
    if (!/^\s/.test(line)) {
      const pattern = line.trim();
      const regex = new RegExp(
        `^${pattern.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*')}$`,
      );
      current = { regex, headers: [] };
      rules.push(current);
    } else if (current) {
      const separator = line.indexOf(':');
      current.headers.push([line.slice(0, separator).trim(), line.slice(separator + 1).trim()]);
    }
  }
  return rules;
}

async function resolveFile(urlPath) {
  const decoded = decodeURIComponent(urlPath);
  const safePath = path.normalize(decoded).replace(/^(\.\.[/\\])+/, '');
  const candidates = [
    path.join(root, safePath),
    path.join(root, `${safePath}.html`),
    path.join(root, safePath, 'index.html'),
  ];
  for (const candidate of candidates) {
    if (!candidate.startsWith(root)) continue;
    try {
      const info = await stat(candidate);
      if (info.isFile()) return candidate;
    } catch {
      // candidat suivant
    }
  }
  return null;
}

const headerRules = await loadHeaderRules();

const server = createServer(async (request, response) => {
  const url = new URL(request.url ?? '/', `http://localhost:${port}`);
  for (const rule of headerRules) {
    if (rule.regex.test(url.pathname)) {
      for (const [name, value] of rule.headers) response.setHeader(name, value);
    }
  }

  let filePath = await resolveFile(url.pathname);
  let status = 200;
  if (!filePath) {
    filePath = path.join(root, '404.html');
    status = 404;
  }

  // Un type défini dans _headers (fichier sans extension, comme l'image Open Graph) prime.
  const extension = path.extname(filePath);
  if (!response.hasHeader('Content-Type') || status === 404) {
    response.setHeader('Content-Type', MIME_TYPES[extension] ?? 'application/octet-stream');
  }
  // Compression des ressources textuelles, comme le fait l'hébergeur en production.
  const compressible = /\.(html|js|mjs|css|json|txt|xml|svg)$/.test(extension);
  const gzip = compressible && /\bgzip\b/.test(request.headers['accept-encoding'] ?? '');
  if (gzip) {
    response.setHeader('Content-Encoding', 'gzip');
    response.setHeader('Vary', 'Accept-Encoding');
  }
  response.writeHead(status);
  const stream = createReadStream(filePath).on('error', () => response.end());
  if (gzip) stream.pipe(createGzip()).pipe(response);
  else stream.pipe(response);
});

server.listen(port, () => {
  console.log(`PDFCheck (export statique) : http://localhost:${port}`);
});
