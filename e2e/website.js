// The public site is independent of the app. Serve it under a path so a
// root-relative link or asset fails here even when it works at a domain root.
import { test as base } from '@playwright/test';
import http from 'node:http';
import { readdirSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { extname } from 'node:path';

const root = new URL('../site/', import.meta.url);
export const sitePages = readdirSync(root).filter((file) => file.endsWith('.html'));
const types = {
  '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2',
};

export const test = base.extend({
  siteUrl: [async ({}, use) => {
    const server = http.createServer(async (req, res) => {
      const path = new URL(req.url, 'http://localhost').pathname;
      if (!path.startsWith('/about/')) return res.writeHead(404).end();
      const file = path.slice('/about/'.length) || 'index.html';
      const type = types[extname(file)];
      if (!type || !/^[\w./-]+$/.test(file) || file.startsWith('/')) return res.writeHead(404).end();
      try {
        const body = await readFile(new URL(file, root));
        res.writeHead(200, { 'content-type': type }).end(body);
      } catch {
        res.writeHead(404).end();
      }
    });
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    try {
      await use(`http://127.0.0.1:${server.address().port}/about/`);
    } finally {
      server.close();
    }
  }, { scope: 'worker' }],
});
