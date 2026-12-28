import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { ROOT } from './lib.mjs';

const site = path.join(ROOT, 'site');
const port = +process.env.PORT || 4173;
const types = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.woff2': 'font/woff2',
  '.svg': 'image/svg+xml',
  '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.csv': 'text/csv; charset=utf-8',
  '.jpg': 'image/jpeg',
  '.avif': 'image/avif',
};
http
  .createServer((req, res) => {
    let file;
    try {
      file = path.join(site, decodeURIComponent(new URL(req.url, 'http://x').pathname));
      if (file.includes('\0')) throw new Error('not a path');
    } catch {
      res.writeHead(400).end();
      return;
    }
    if (file !== site && !file.startsWith(site + path.sep)) {
      res.writeHead(403).end();
      return;
    }
    if (file.endsWith(path.sep) || file === site) file = path.join(file, 'index.html');
    fs.readFile(file, (e, buf) => {
      if (e) {
        res.writeHead(404).end('Not found');
        return;
      }
      const head = {
        'content-type': types[path.extname(file)] ?? 'application/octet-stream',
        'cache-control': 'no-cache',
      };
      if (
        !/^(text|application\/json)/.test(head['content-type']) ||
        !/\bgzip\b/.test(req.headers['accept-encoding'] ?? '')
      ) {
        res.writeHead(200, head).end(buf);
        return;
      }
      zlib.gzip(buf, { level: 5 }, (_, z) =>
        res.writeHead(200, { ...head, 'content-encoding': 'gzip', vary: 'accept-encoding' }).end(z),
      );
    });
  })
  .listen(port, '127.0.0.1', () => console.log(`Терези миру: http://localhost:${port}`));
