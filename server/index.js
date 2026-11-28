// Servidor HTTP (archivos estáticos) + WebSocket (tiempo real) en un solo proceso.
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execSync } from 'node:child_process';
import { WebSocketServer } from 'ws';
import { RoomManager } from './rooms.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const PUBLIC = path.join(ROOT, 'public');
const SHARED = path.join(ROOT, 'shared');
const PORT = Number(process.env.PORT) || 3000;

// Versión de la build: número del package.json + commit (Render lo da en RENDER_GIT_COMMIT) + fecha
const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
const git = (cmd) => { try { return execSync(cmd, { cwd: ROOT, stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim(); } catch { return ''; } };
const BUILD = {
  version: pkg.version,
  commit: (process.env.RENDER_GIT_COMMIT || git('git rev-parse HEAD')).slice(0, 7),
  date: git('git log -1 --format=%cI') || new Date().toISOString(),
  env: process.env.RENDER ? 'producción' : 'local',
};

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.webmanifest': 'application/manifest+json',
};

const server = http.createServer((req, res) => {
  let pathname;
  try { pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname); } catch { res.writeHead(400); return res.end(); }
  if (pathname === '/health') { res.writeHead(200, { 'content-type': 'text/plain' }); return res.end('ok'); }
  if (pathname === '/status') {
    res.writeHead(200, { 'content-type': MIME['.json'], 'cache-control': 'no-cache' });
    return res.end(JSON.stringify(rooms.status()));
  }
  if (pathname === '/version') {
    res.writeHead(200, { 'content-type': MIME['.json'], 'cache-control': 'no-cache' });
    return res.end(JSON.stringify(BUILD));
  }

  let base = PUBLIC;
  if (pathname.startsWith('/shared/')) { base = SHARED; pathname = pathname.slice('/shared'.length); }
  if (pathname === '/') pathname = '/index.html';
  const file = path.join(base, path.normalize(pathname));
  if (!file.startsWith(base + path.sep)) { res.writeHead(403); return res.end(); }

  fs.readFile(file, (err, data) => {
    if (err) {
      if (!path.extname(pathname)) {
        return fs.readFile(path.join(PUBLIC, 'index.html'), (e2, html) => {
          if (e2) { res.writeHead(500); return res.end(); }
          res.writeHead(200, { 'content-type': MIME['.html'], 'cache-control': 'no-cache' });
          res.end(html);
        });
      }
      res.writeHead(404); return res.end('No encontrado');
    }
    res.writeHead(200, { 'content-type': MIME[path.extname(file)] || 'application/octet-stream', 'cache-control': 'no-cache' });
    res.end(data);
  });
});

const wss = new WebSocketServer({ server, maxPayload: 8 * 1024 });
const rooms = new RoomManager();
// IP real del jugador (Render la pasa en x-forwarded-for)
const clientIp = (req) => String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim();
wss.on('connection', (ws, req) => rooms.onConnection(ws, clientIp(req)));
setInterval(() => rooms.heartbeat(wss), 20000);

server.listen(PORT, () => {
  console.log(`\n💣 BOMBAZO! v${BUILD.version} (${BUILD.commit || 'sin commit'}) escuchando en http://localhost:${PORT}`);
  for (const list of Object.values(os.networkInterfaces())) {
    for (const a of list || []) {
      if (a.family === 'IPv4' && !a.internal) console.log(`   En tu red local: http://${a.address}:${PORT}`);
    }
  }
  console.log('');
});
