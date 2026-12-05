import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createGlitchWorksApi } from './core.mjs';
import { openGlitchWorksDb } from './db.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..');

const PORT = Number(process.env.PORT || process.env.GW_API_PORT || 8787);
const HOST = process.env.GW_API_HOST || '0.0.0.0';
const DB_PATH = process.env.GW_DB_PATH || path.join(repoRoot, 'data', 'glitchworks.db');

export function startGlitchWorksServer(options = {}) {
  const dbPath = options.dbPath ?? DB_PATH;
  const host = options.host ?? HOST;
  const port = options.port ?? PORT;
  const db = openGlitchWorksDb(dbPath);
  const api = createGlitchWorksApi(db, options);

  const server = http.createServer((req, res) => {
    const chunks = [];
    let totalBytes = 0;
    const limit = 512 * 1024 + 1024;
    let aborted = false;

    req.on('data', (chunk) => {
      totalBytes += chunk.length;
      if (totalBytes > limit) {
        aborted = true;
        res.writeHead(413, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ error: 'Request payload too large.' }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });

    req.on('end', async () => {
      if (aborted) return;
      try {
        const rawBody = chunks.length > 0 ? Buffer.concat(chunks).toString('utf8') : '';
        const result = await api.handle({
          method: req.method,
          url: req.url,
          headers: req.headers,
          rawBody,
          ip: req.socket?.remoteAddress || '127.0.0.1',
          secure: Boolean(req.socket && 'encrypted' in req.socket && req.socket.encrypted),
        });
        res.writeHead(result.status, result.headers);
        res.end(result.body);
      } catch (err) {
        console.error('[GlitchWorks API] unhandled error:', err);
        if (!res.headersSent) {
          res.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify({ error: 'Internal server error.' }));
        }
      }
    });
  });

  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, host, () => {
      const addr = server.address();
      const boundPort = typeof addr === 'object' && addr ? addr.port : port;
      resolve({
        server,
        db,
        port: boundPort,
        close: () =>
          new Promise((done) => {
            server.close(() => {
              try {
                db.close();
              } catch {
                // ignore
              }
              done();
            });
          }),
      });
    });
  });
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  startGlitchWorksServer()
    .then(({ port, close }) => {
      console.log(`[GlitchWorks API] listening on http://${HOST}:${port} (db: ${DB_PATH})`);
      const shutdown = () => {
        close().finally(() => process.exit(0));
      };
      process.on('SIGTERM', shutdown);
      process.on('SIGINT', shutdown);
    })
    .catch((err) => {
      console.error('[GlitchWorks API] failed to start:', err);
      process.exit(1);
    });
}
