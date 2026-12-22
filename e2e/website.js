// The public site is independent of the app. Serve it under a path so a
// root-relative link or asset fails here even when it works at a domain root.
import { test as base } from '@playwright/test';
import http from 'node:http';
import { readdirSync, readFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { extname } from 'node:path';

const root = new URL('../site/', import.meta.url);
export const sitePages = readdirSync(root).filter((file) => file.endsWith('.html') && file !== '404.html');

/** Stands in for the inbox. As for a real one, the security policy has to allow it. */
export const INBOX = 'https://inbox.example/plato';

// Send what Cloudflare will (site/_headers), so a policy that breaks a page fails here.
const [, rules] = readFileSync(new URL('_headers', root), 'utf8').match(/^\/\*\n((?: +\S.*\n)+)/m);
const headers = Object.fromEntries([...rules.matchAll(/^ +([\w-]+): (.+)$/gm)].map(([, name, value]) => [name, value]));
headers['Content-Security-Policy'] = headers['Content-Security-Policy'].replace("connect-src 'self'", `$& ${new URL(INBOX).origin}`);

const types = {
  '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2',
};

/** Serves the site under `at`. `missing` is the page for an address that doesn't exist. */
const serve = (at, missing) => async ({}, use) => {
  const server = http.createServer(async (req, res) => {
    const path = new URL(req.url, 'http://localhost').pathname;
    const notFound = async () => {
      const body = missing && await readFile(new URL(missing, root));
      res.writeHead(404, { ...headers, 'content-type': 'text/html' }).end(body);
    };
    if (!path.startsWith(at)) return notFound();
    const file = path.slice(at.length) || 'index.html';
    const type = types[extname(file)];
    if (!type || !/^[\w./-]+$/.test(file) || file.startsWith('/')) return notFound();
    try {
      const body = await readFile(new URL(file, root));
      res.writeHead(200, { ...headers, 'content-type': type }).end(body);
    } catch {
      notFound();
    }
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  try {
    await use(`http://127.0.0.1:${server.address().port}${at}`);
  } finally {
    server.close();
  }
};

export const test = base.extend({
  siteUrl: [serve('/about/'), { scope: 'worker' }],
  /** At a domain root, where Cloudflare shows 404.html for a missing page. */
  rootUrl: [serve('/', '404.html'), { scope: 'worker' }],
});
