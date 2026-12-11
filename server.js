/**
 * Production Node.js Server for AWS Lightsail / VPS
 * Serves the built Vite frontend (dist/), /admin, and all /api/* endpoints.
 */
import http from 'http';
import fs from 'fs';
import path from 'path';
import { fileURLToPath, pathToFileURL } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Load .env file if present (does not overwrite existing environment variables)
const envPath = path.join(__dirname, '.env');
if (fs.existsSync(envPath)) {
  const lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eqIdx = trimmed.indexOf('=');
    if (eqIdx === -1) continue;
    const key = trimmed.slice(0, eqIdx).trim();
    let val = trimmed.slice(eqIdx + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    if (key && !(key in process.env)) {
      process.env[key] = val;
    }
  }
}

// Default to local file database on Lightsail unless Upstash Redis is configured
if (!process.env.UPSTASH_REDIS_REST_URL && !process.env.KV_REST_API_URL && !process.env.LOCAL_DB_PATH) {
  process.env.LOCAL_DB_PATH = path.join(__dirname, 'data', 'store.json');
}

const PORT = Number(process.env.PORT) || 3000;
const DIST_DIR = path.join(__dirname, 'dist');
const API_DIR = path.join(__dirname, 'api');
const MAX_BODY_BYTES = 16 * 1024 * 1024; // 16 MB

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
};

const apiHandlers = new Map();

async function getApiHandler(name) {
  if (!/^[a-zA-Z0-9_-]+$/.test(name) || name.startsWith('_')) return null;
  if (apiHandlers.has(name)) return apiHandlers.get(name);
  const filePath = path.join(API_DIR, `${name}.js`);
  if (!fs.existsSync(filePath)) return null;
  const mod = await import(pathToFileURL(filePath).href);
  const handler = mod.default;
  if (typeof handler === 'function') {
    apiHandlers.set(name, handler);
    return handler;
  }
  return null;
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        reject(Object.assign(new Error('Payload Too Large'), { statusCode: 413 }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (chunks.length === 0) return resolve(undefined);
      const raw = Buffer.concat(chunks).toString('utf8');
      const ct = String(req.headers['content-type'] || '').toLowerCase();
      if (ct.includes('application/json') || raw.trim().startsWith('{') || raw.trim().startsWith('[')) {
        try {
          return resolve(JSON.parse(raw));
        } catch {
          return resolve(raw);
        }
      }
      resolve(raw);
    });
    req.on('error', reject);
  });
}

function wrapResponse(res) {
  res.status = (code) => {
    res.statusCode = code;
    return res;
  };
  res.json = (data) => {
    if (!res.headersSent) res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(JSON.stringify(data));
    return res;
  };
  res.send = (data) => {
    if (Buffer.isBuffer(data) || typeof data === 'string') {
      res.end(data);
    } else {
      if (!res.headersSent) res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.end(JSON.stringify(data));
    }
    return res;
  };
  return res;
}

function serveStaticFile(res, filePath) {
  const ext = path.extname(filePath).toLowerCase();
  res.setHeader('Content-Type', MIME_TYPES[ext] || 'application/octet-stream');
  if (filePath.includes(`${path.sep}assets${path.sep}`)) {
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
  } else {
    res.setHeader('Cache-Control', 'no-cache');
  }
  fs.createReadStream(filePath).pipe(res);
}

const server = http.createServer(async (req, res) => {
  wrapResponse(res);

  try {
    const parsedUrl = new URL(req.url || '/', 'http://localhost');
    const pathname = decodeURIComponent(parsedUrl.pathname);

    // 1. Serverless-compatible /api/* routes
    if (pathname.startsWith('/api/')) {
      const routeName = pathname.slice('/api/'.length).replace(/\/+$/, '');
      const handler = await getApiHandler(routeName);
      if (!handler) {
        return res.status(404).json({ ok: false, error: 'API endpoint not found' });
      }
      if (req.method === 'POST' || req.method === 'PUT' || req.method === 'PATCH') {
        req.body = await readJsonBody(req);
      }
      await handler(req, res);
      return;
    }

    // 2. /admin shortcut
    if (pathname === '/admin' || pathname === '/admin/') {
      const adminFile = path.join(DIST_DIR, 'admin.html');
      if (fs.existsSync(adminFile)) return serveStaticFile(res, adminFile);
    }

    // 3. Static files in dist/
    const safePath = path.normalize(pathname).replace(/^(\.\.(\/|\\|$))+/, '');
    const candidate = path.join(DIST_DIR, safePath);
    if (candidate.startsWith(DIST_DIR) && fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
      return serveStaticFile(res, candidate);
    }

    // 4. SPA fallback -> dist/index.html
    const indexFile = path.join(DIST_DIR, 'index.html');
    if (fs.existsSync(indexFile)) {
      return serveStaticFile(res, indexFile);
    }

    res.status(404).send('Build output not found. Run "npm run build" first.');
  } catch (err) {
    if (err?.statusCode === 413) {
      if (!res.headersSent) return res.status(413).json({ ok: false, error: 'Payload Too Large' });
      return;
    }
    console.error('Server error:', err);
    if (!res.headersSent) res.status(500).json({ ok: false, error: 'Internal server error' });
  }
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`INFO POS server listening on http://0.0.0.0:${PORT}`);
  if (process.env.LOCAL_DB_PATH) {
    console.log(`Database mode: Local JSON (${process.env.LOCAL_DB_PATH})`);
  } else {
    console.log('Database mode: Upstash Redis');
  }
});
