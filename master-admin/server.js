/**
 * Administrator Shop Website (Master Control Panel)
 * Manages multiple Telegram Mini App client shops on AWS Lightsail.
 * Zero external dependencies — uses only Node.js built-in modules.
 */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';

const execFileAsync = promisify(execFile);
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Load master-admin/.env
const ENV_PATH = path.join(__dirname, '.env');
if (fs.existsSync(ENV_PATH)) {
  for (const line of fs.readFileSync(ENV_PATH, 'utf8').split(/\r?\n/)) {
    const t = line.trim();
    if (!t || t.startsWith('#')) continue;
    const eq = t.indexOf('=');
    if (eq === -1) continue;
    const k = t.slice(0, eq).trim();
    let v = t.slice(eq + 1).trim();
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1);
    if (k && !(k in process.env)) process.env[k] = v;
  }
}

const PORT = Number(process.env.MASTER_PORT) || 4000;
const MASTER_USER = process.env.MASTER_ADMIN_USER || 'admin';
const MASTER_PASS = process.env.MASTER_ADMIN_PASSWORD || '';
const TEMPLATE_DIR = process.env.TEMPLATE_DIR || '/var/www/shop1';
const SHOPS_ROOT = process.env.SHOPS_ROOT || '/var/www/shops';
const DATA_DIR = path.join(__dirname, 'data');
const SHOPS_FILE = path.join(DATA_DIR, 'shops.json');
const CONFIG_FILE = path.join(DATA_DIR, 'config.json');
const PUBLIC_DIR = path.join(__dirname, 'public');

const COOKIE_NAME = 'master_admin_session';
const TTL_SEC = 12 * 60 * 60;
const attempts = new Map();

function ensureDir(dir) {
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
}

function safeEqual(a, b) {
  const ha = crypto.createHash('sha256').update(String(a)).digest();
  const hb = crypto.createHash('sha256').update(String(b)).digest();
  return crypto.timingSafeEqual(ha, hb);
}

function sessionSecret() {
  return `${process.env.MASTER_SESSION_SECRET || MASTER_PASS || 'fallback'}|master-admin-v1`;
}

function sign(payload) {
  return crypto.createHmac('sha256', sessionSecret()).update(payload).digest('hex');
}

function isHttps(req) {
  const proto = String(req?.headers?.['x-forwarded-proto'] || '').split(',')[0].trim().toLowerCase();
  return proto === 'https' || Boolean(req?.socket?.encrypted);
}

function makeCookie(req, user) {
  const exp = Date.now() + TTL_SEC * 1000;
  const payload = `${exp}.${Buffer.from(user, 'utf8').toString('hex')}`;
  const sec = isHttps(req) ? '; Secure' : '';
  return `${COOKIE_NAME}=${payload}.${sign(payload)}; HttpOnly${sec}; SameSite=Strict; Path=/; Max-Age=${TTL_SEC}`;
}

function clearCookie(req) {
  const sec = isHttps(req) ? '; Secure' : '';
  return `${COOKIE_NAME}=; HttpOnly${sec}; SameSite=Strict; Path=/; Max-Age=0`;
}

function verifySession(req) {
  if (!MASTER_PASS || MASTER_PASS.length < 8) return null;
  const hdr = req.headers?.cookie || '';
  const m = hdr.split(';').map((s) => s.trim()).find((s) => s.startsWith(`${COOKIE_NAME}=`));
  if (!m) return null;
  const parts = m.slice(COOKIE_NAME.length + 1).split('.');
  if (parts.length !== 3) return null;
  const [exp, userHex, sig] = parts;
  if (!(parseInt(exp, 10) > Date.now())) return null;
  if (!safeEqual(sig, sign(`${exp}.${userHex}`))) return null;
  try {
    return Buffer.from(userHex, 'hex').toString('utf8');
  } catch {
    return null;
  }
}

function readJson(file, fallback) {
  try {
    if (fs.existsSync(file)) return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {}
  return fallback;
}

function writeJson(file, data) {
  ensureDir(path.dirname(file));
  const tmp = `${file}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2), 'utf8');
  fs.renameSync(tmp, file);
}

function getConfig() {
  const cfg = readJson(CONFIG_FILE, {});
  return {
    baseDomain: cfg.baseDomain || process.env.BASE_DOMAIN || 'khmermini.duckdns.org',
  };
}

function parseEnvFile(envPath) {
  const out = {};
  if (!fs.existsSync(envPath)) return out;
  for (const line of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
    const t = line.trim();
    if (!t || t.startsWith('#')) continue;
    const eq = t.indexOf('=');
    if (eq === -1) continue;
    out[t.slice(0, eq).trim()] = t.slice(eq + 1).trim();
  }
  return out;
}

function writeEnvFile(envPath, obj) {
  const lines = Object.entries(obj).map(([k, v]) => `${k}=${v}`);
  fs.writeFileSync(envPath, lines.join('\n') + '\n', 'utf8');
}

function listRegisteredShops() {
  const reg = readJson(SHOPS_FILE, { shops: [] });
  const shops = Array.isArray(reg.shops) ? [...reg.shops] : [];

  // Auto-include primary shop1 if present
  if (fs.existsSync(TEMPLATE_DIR) && !shops.some((s) => s.slug === 'shop1')) {
    const env = parseEnvFile(path.join(TEMPLATE_DIR, '.env'));
    const domain = readNginxDomain('/etc/nginx/sites-available/shop1') || 'infopos-shop.duckdns.org';
    shops.unshift({
      slug: 'shop1',
      shopName: 'INFO POS (Main)',
      domain,
      port: Number(env.PORT) || 3001,
      dir: TEMPLATE_DIR,
      pm2Name: 'shop1',
      isPrimary: true,
      createdAt: null,
    });
  }
  return shops;
}

function readNginxDomain(confPath) {
  try {
    if (!fs.existsSync(confPath)) return '';
    const txt = fs.readFileSync(confPath, 'utf8');
    const m = txt.match(/server_name\s+([^;\s]+)\s*;/);
    return m && m[1] !== '_' ? m[1] : '';
  } catch {
    return '';
  }
}

async function getPm2Map() {
  try {
    const { stdout } = await execFileAsync('pm2', ['jlist'], { timeout: 5000 });
    const list = JSON.parse(stdout);
    const map = {};
    for (const p of list) {
      map[p.name] = {
        status: p.pm2_env?.status || 'unknown',
        memMb: Math.round((p.monit?.memory || 0) / (1024 * 1024)),
        cpu: p.monit?.cpu || 0,
        uptimeMs: p.pm2_env?.pm_uptime ? Date.now() - p.pm2_env.pm_uptime : 0,
        restarts: p.pm2_env?.restart_time || 0,
      };
    }
    return map;
  } catch {
    return {};
  }
}

function getStoreStats(shopDir) {
  const storePath = path.join(shopDir, 'data', 'store.json');
  const db = readJson(storePath, null);
  if (!db) return { products: 0, orders: 0, categories: 0, companyName: '', dbExists: false };
  const products = Object.keys(db.hashes?.['products:v1'] || {}).length;
  const orders = Object.keys(db.hashes?.['orders:v1'] || {}).length;
  const categories = Object.keys(db.hashes?.['categories:v1'] || {}).length;
  let companyName = '';
  try {
    const s = JSON.parse(db.kv?.['settings:v1'] || '{}');
    companyName = s?.public?.companyName || s?.public?.headerName || '';
  } catch {}
  return { products, orders, categories, companyName, dbExists: true };
}

function copyTemplateFiles(srcDir, destDir) {
  ensureDir(destDir);
  for (const item of ['dist', 'api', 'public', 'server.js', 'package.json']) {
    const s = path.join(srcDir, item);
    const d = path.join(destDir, item);
    if (!fs.existsSync(s)) continue;
    fs.cpSync(s, d, { recursive: true, force: true });
  }
  const srcModules = path.join(srcDir, 'node_modules');
  const destModules = path.join(destDir, 'node_modules');
  if (fs.existsSync(srcModules) && !fs.existsSync(destModules)) {
    fs.symlinkSync(srcModules, destModules, 'junction');
  }
}

async function setupNginxAndSsl(slug, domain, port) {
  const siteName = slug === 'shop1' ? 'shop1' : `shop-${slug}`;
  const avail = `/etc/nginx/sites-available/${siteName}`;
  const enabled = `/etc/nginx/sites-enabled/${siteName}`;
  const conf = `server {
    listen 80;
    server_name ${domain};
    client_max_body_size 16M;

    location / {
        proxy_pass http://127.0.0.1:${port};
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
`;
  const tmpConf = `/tmp/${siteName}.nginx.conf`;
  fs.writeFileSync(tmpConf, conf, 'utf8');
  try {
    await execFileAsync('sudo', ['cp', tmpConf, avail]);
  } finally {
    try { fs.unlinkSync(tmpConf); } catch {}
  }
  await execFileAsync('sudo', ['ln', '-sf', avail, enabled]);
  await execFileAsync('sudo', ['nginx', '-t']);
  await execFileAsync('sudo', ['systemctl', 'reload', 'nginx']);

  let sslOk = false;
  let sslError = '';
  try {
    await execFileAsync('sudo', [
      'certbot', '--nginx', '-d', domain,
      '--non-interactive', '--agree-tos', '--register-unsafely-without-email', '--redirect',
    ], { timeout: 60000 });
    sslOk = true;
  } catch (err) {
    sslError = err?.stderr || err?.message || 'Certbot SSL failed (check DNS)';
  }
  return { sslOk, sslError };
}

async function configureTelegram(botToken, domain, webhookSecret) {
  const out = { botUsername: '', webhookOk: false, menuOk: false, error: '' };
  try {
    const meRes = await fetch(`https://api.telegram.org/bot${botToken}/getMe`);
    const me = await meRes.json();
    if (!me.ok) {
      out.error = me.description || 'Invalid Telegram Bot Token';
      return out;
    }
    out.botUsername = me.result?.username || '';

    const whRes = await fetch(`https://api.telegram.org/bot${botToken}/setWebhook`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        url: `https://${domain}/api/webhook`,
        secret_token: webhookSecret,
      }),
    });
    const wh = await whRes.json();
    out.webhookOk = Boolean(wh.ok);

    const mbRes = await fetch(`https://api.telegram.org/bot${botToken}/setChatMenuButton`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        menu_button: { type: 'web_app', text: 'Shop', web_app: { url: `https://${domain}/` } },
      }),
    });
    const mb = await mbRes.json();
    out.menuOk = Boolean(mb.ok);
  } catch (err) {
    out.error = err.message;
  }
  return out;
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (c) => {
      size += c.length;
      if (size > 8 * 1024 * 1024) {
        reject(new Error('Payload too large'));
        req.destroy();
        return;
      }
      chunks.push(c);
    });
    req.on('end', () => {
      if (!chunks.length) return resolve({});
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));
      } catch {
        resolve({});
      }
    });
    req.on('error', reject);
  });
}

function sendJson(res, status, data) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
  });
  res.end(JSON.stringify(data));
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url || '/', 'http://localhost');
    const p = url.pathname;

    // Serve UI
    if (req.method === 'GET' && (p === '/' || p === '/index.html')) {
      const html = fs.readFileSync(path.join(PUBLIC_DIR, 'index.html'), 'utf8');
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-cache' });
      return res.end(html);
    }

    // Auth endpoints
    if (p === '/api/me' && req.method === 'GET') {
      const user = verifySession(req);
      return sendJson(res, 200, {
        ok: true,
        authenticated: Boolean(user),
        configured: Boolean(MASTER_PASS && MASTER_PASS.length >= 8),
        user: user || null,
        config: user ? getConfig() : null,
      });
    }

    if (p === '/api/login' && req.method === 'POST') {
      if (!MASTER_PASS || MASTER_PASS.length < 8) {
        return sendJson(res, 503, { ok: false, error: 'MASTER_ADMIN_PASSWORD not configured in .env' });
      }
      const ip = String(req.headers['x-forwarded-for'] || req.socket?.remoteAddress || 'unknown').split(',')[0].trim();
      const now = Date.now();
      const recent = (attempts.get(ip) || []).filter((t) => now - t < 10 * 60 * 1000);
      if (recent.length >= 10) {
        return sendJson(res, 429, { ok: false, error: 'Too many login attempts. Wait 10 minutes.' });
      }
      const body = await readBody(req);
      const uOk = safeEqual(String(body.username || '').trim(), MASTER_USER);
      const pOk = safeEqual(String(body.password || ''), MASTER_PASS);
      if (!uOk || !pOk) {
        recent.push(now);
        attempts.set(ip, recent);
        await new Promise((r) => setTimeout(r, 400));
        return sendJson(res, 401, { ok: false, error: 'Invalid admin username or password' });
      }
      attempts.delete(ip);
      res.setHeader('Set-Cookie', makeCookie(req, MASTER_USER));
      return sendJson(res, 200, { ok: true, user: MASTER_USER, config: getConfig() });
    }

    if (p === '/api/logout' && req.method === 'POST') {
      res.setHeader('Set-Cookie', clearCookie(req));
      return sendJson(res, 200, { ok: true });
    }

    // Require master auth for all other /api/* routes
    const user = verifySession(req);
    if (!user) return sendJson(res, 401, { ok: false, error: 'Unauthorized' });

    if (p === '/api/config' && req.method === 'POST') {
      const body = await readBody(req);
      const baseDomain = String(body.baseDomain || '').trim().toLowerCase().replace(/^https?:\/\//, '').replace(/\/.*$/, '');
      if (!/^[a-z0-9.-]+\.[a-z]{2,}$/.test(baseDomain)) {
        return sendJson(res, 400, { ok: false, error: 'Invalid base domain' });
      }
      writeJson(CONFIG_FILE, { baseDomain });
      return sendJson(res, 200, { ok: true, config: getConfig() });
    }

    if (p === '/api/shops' && req.method === 'GET') {
      const pm2 = await getPm2Map();
      const shops = listRegisteredShops().map((s) => {
        const stats = getStoreStats(s.dir);
        const proc = pm2[s.pm2Name] || { status: 'stopped', memMb: 0, cpu: 0, uptimeMs: 0, restarts: 0 };
        const env = parseEnvFile(path.join(s.dir, '.env'));
        return {
          ...s,
          shopName: stats.companyName || s.shopName,
          status: proc.status,
          memMb: proc.memMb,
          uptimeMs: proc.uptimeMs,
          products: stats.products,
          orders: stats.orders,
          categories: stats.categories,
          botUsername: s.botUsername || '',
          hasToken: Boolean(env.TELEGRAM_BOT_TOKEN),
        };
      });
      return sendJson(res, 200, { ok: true, shops, config: getConfig() });
    }

    if (p === '/api/shops' && req.method === 'POST') {
      const body = await readBody(req);
      const shopName = String(body.shopName || '').trim();
      const slug = String(body.slug || shopName).toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 32);
      const domain = String(body.domain || '').trim().toLowerCase().replace(/^https?:\/\//, '').replace(/\/.*$/, '');
      const botToken = String(body.botToken || '').trim();
      const adminPassword = String(body.adminPassword || '').trim();
      const salesUsername = String(body.salesUsername || '').trim().replace(/^@/, '');
      const salesChatId = String(body.salesChatId || '').trim();

      if (!shopName) return sendJson(res, 400, { ok: false, error: 'Shop Name is required' });
      if (!/^[a-z0-9-]{2,32}$/.test(slug) || slug === 'shop1') {
        return sendJson(res, 400, { ok: false, error: 'Invalid shop slug (use 2-32 letters/numbers/hyphens, not "shop1")' });
      }
      if (!/^[a-z0-9.-]+\.[a-z]{2,}$/.test(domain)) {
        return sendJson(res, 400, { ok: false, error: 'Invalid domain name' });
      }
      if (!/^[0-9]{8,10}:[A-Za-z0-9_-]{35}$/.test(botToken)) {
        return sendJson(res, 400, { ok: false, error: 'Invalid Telegram Bot Token format' });
      }
      if (adminPassword.length < 8) {
        return sendJson(res, 400, { ok: false, error: 'Client Admin Password must be at least 8 characters' });
      }

      const existing = listRegisteredShops();
      if (existing.some((s) => s.slug === slug)) return sendJson(res, 409, { ok: false, error: `Shop "${slug}" already exists` });
      if (existing.some((s) => s.domain === domain)) return sendJson(res, 409, { ok: false, error: `Domain "${domain}" is already used` });

      const usedPorts = new Set(existing.map((s) => Number(s.port)));
      let port = 3002;
      while (usedPorts.has(port)) port++;

      const shopDir = path.join(SHOPS_ROOT, slug);
      const pm2Name = `shop-${slug}`;
      const webhookSecret = crypto.randomBytes(20).toString('hex');

      // 1. Copy clean built template files & symlink node_modules
      copyTemplateFiles(TEMPLATE_DIR, shopDir);

      // 2. Initialize clean empty store.json with the new shop's name
      const initSettings = {
        public: {
          companyName: shopName,
          headerName: shopName,
          headerBadge: 'SHOP',
          headerSubtitle: '',
          salesTelegramAccount: salesUsername ? `@${salesUsername}` : '',
        },
        alertRecipients: salesUsername ? [{ username: salesUsername }] : [],
      };
      writeJson(path.join(shopDir, 'data', 'store.json'), {
        kv: { 'settings:v1': JSON.stringify(initSettings) },
        hashes: {},
      });

      // 3. Write .env
      writeEnvFile(path.join(shopDir, '.env'), {
        PORT: port,
        SHOP_NAME: shopName,
        PUBLIC_APP_URL: `https://${domain}/`,
        TELEGRAM_BOT_TOKEN: botToken,
        TELEGRAM_SALES_CHAT_ID: salesChatId || '',
        TELEGRAM_WEBHOOK_SECRET: webhookSecret,
        ADMIN_PASSWORD: adminPassword,
      });

      // 4. Start PM2 process
      await execFileAsync('pm2', ['start', path.join(shopDir, 'server.js'), '--name', pm2Name]);
      await execFileAsync('pm2', ['save']);

      // 5. Configure Nginx + Certbot SSL
      const { sslOk, sslError } = await setupNginxAndSsl(slug, domain, port);

      // 6. Configure Telegram Webhook & Menu Button
      const tg = await configureTelegram(botToken, domain, webhookSecret);

      // 7. Save to shops registry
      const reg = readJson(SHOPS_FILE, { shops: [] });
      const entry = {
        slug,
        shopName,
        domain,
        port,
        dir: shopDir,
        pm2Name,
        botUsername: tg.botUsername,
        createdAt: new Date().toISOString(),
      };
      reg.shops.push(entry);
      writeJson(SHOPS_FILE, reg);

      return sendJson(res, 200, { ok: true, shop: entry, sslOk, sslError, tg });
    }

    // Shop-specific routes: /api/shops/:slug/...
    const m = p.match(/^\/api\/shops\/([a-z0-9-]+)\/(action|clear-orders|db|backup|items)$/);
    if (m) {
      const slug = m[1];
      const sub = m[2];
      const shop = listRegisteredShops().find((s) => s.slug === slug);
      if (!shop) return sendJson(res, 404, { ok: false, error: 'Shop not found' });

      if (sub === 'backup' && req.method === 'GET') {
        const storePath = path.join(shop.dir, 'data', 'store.json');
        const raw = fs.existsSync(storePath) ? fs.readFileSync(storePath) : Buffer.from('{"kv":{},"hashes":{}}');
        res.writeHead(200, {
          'Content-Type': 'application/json; charset=utf-8',
          'Content-Disposition': `attachment; filename="${slug}-store-${new Date().toISOString().slice(0, 10)}.json"`,
        });
        return res.end(raw);
      }

      if (sub === 'clear-orders' && req.method === 'POST') {
        const storePath = path.join(shop.dir, 'data', 'store.json');
        const db = readJson(storePath, { kv: {}, hashes: {} });
        if (!db.hashes) db.hashes = {};
        const prev = Object.keys(db.hashes['orders:v1'] || {}).length;
        db.hashes['orders:v1'] = {};
        writeJson(storePath, db);
        await execFileAsync('pm2', ['restart', shop.pm2Name]).catch(() => {});
        return sendJson(res, 200, { ok: true, cleared: prev });
      }

      if (sub === 'db' && req.method === 'GET') {
        const storePath = path.join(shop.dir, 'data', 'store.json');
        const db = readJson(storePath, { kv: {}, hashes: {} });
        const hashes = { ...(db.hashes || {}) };
        if (hashes['product-images:v1']) {
          const imgs = {};
          for (const [k, v] of Object.entries(hashes['product-images:v1'])) {
            const s = String(v || '');
            imgs[k] = s.length > 200
              ? `[Image · ${Math.round(s.length / 1024)} KB] ${s.slice(0, 80)}...`
              : s;
          }
          hashes['product-images:v1'] = imgs;
        }
        return sendJson(res, 200, { ok: true, db: { kv: db.kv || {}, hashes } });
      }

      if (sub === 'items' && req.method === 'GET') {
        const storePath = path.join(shop.dir, 'data', 'store.json');
        const db = readJson(storePath, { kv: {}, hashes: {} });
        const hashes = db.hashes || {};
        const parseHash = (hashObj) => {
          const out = [];
          for (const raw of Object.values(hashObj || {})) {
            try { out.push(JSON.parse(raw)); } catch {}
          }
          return out;
        };
        const categories = {};
        for (const c of parseHash(hashes['categories:v1'])) {
          if (c && c.id) categories[c.id] = c.name?.en || c.name?.km || c.name || c.id;
        }
        const products = parseHash(hashes['products:v1']).map((prod) => ({
          ...prod,
          categoryName: categories[prod.category] || prod.category || '',
          thumbUrl: typeof prod.imageUrl === 'string' && prod.imageUrl.startsWith('/api/image')
            ? `https://${shop.domain}${prod.imageUrl}`
            : (prod.imageUrl || ''),
        }));
        const orders = parseHash(hashes['orders:v1']).sort(
          (a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime()
        );
        return sendJson(res, 200, {
          ok: true,
          shop: { slug: shop.slug, shopName: shop.shopName, domain: shop.domain },
          products,
          orders,
        });
      }

      if (sub === 'db' && req.method === 'POST') {
        const body = await readBody(req);
        const storePath = path.join(shop.dir, 'data', 'store.json');
        const db = readJson(storePath, { kv: {}, hashes: {} });
        if (!db.kv) db.kv = {};
        if (!db.hashes) db.hashes = {};

        const { type, key, field, op, value } = body;
        if (type === 'hash' && key) {
          if (!db.hashes[key]) db.hashes[key] = {};
          if (op === 'delete' && field) delete db.hashes[key][field];
          else if (op === 'set' && field) db.hashes[key][field] = String(value ?? '');
          else if (op === 'clear') db.hashes[key] = {};
        } else if (type === 'kv' && key) {
          if (op === 'delete') delete db.kv[key];
          else if (op === 'set') db.kv[key] = String(value ?? '');
        }
        writeJson(storePath, db);
        await execFileAsync('pm2', ['restart', shop.pm2Name]).catch(() => {});
        return sendJson(res, 200, { ok: true });
      }

      if (sub === 'action' && req.method === 'POST') {
        const body = await readBody(req);
        const act = body.action;

        if (act === 'start' || act === 'stop' || act === 'restart') {
          await execFileAsync('pm2', [act, shop.pm2Name]);
          await execFileAsync('pm2', ['save']).catch(() => {});
          return sendJson(res, 200, { ok: true });
        }

        if (act === 'ssl') {
          const r = await setupNginxAndSsl(shop.slug, shop.domain, shop.port);
          return sendJson(res, 200, { ok: true, ...r });
        }

        if (act === 'webhook') {
          const env = parseEnvFile(path.join(shop.dir, '.env'));
          if (!env.TELEGRAM_BOT_TOKEN) return sendJson(res, 400, { ok: false, error: 'Bot token missing in .env' });
          const tg = await configureTelegram(env.TELEGRAM_BOT_TOKEN, shop.domain, env.TELEGRAM_WEBHOOK_SECRET || '');
          return sendJson(res, 200, { ok: true, tg });
        }

        if (act === 'sync-code') {
          if (shop.isPrimary) return sendJson(res, 400, { ok: false, error: 'Primary shop1 is already the template' });
          copyTemplateFiles(TEMPLATE_DIR, shop.dir);
          await execFileAsync('pm2', ['restart', shop.pm2Name]);
          return sendJson(res, 200, { ok: true });
        }

        if (act === 'update-env') {
          const envPath = path.join(shop.dir, '.env');
          const env = parseEnvFile(envPath);
          if (body.botToken) {
            if (!/^[0-9]{8,10}:[A-Za-z0-9_-]{35}$/.test(String(body.botToken).trim())) {
              return sendJson(res, 400, { ok: false, error: 'Invalid Telegram Bot Token format' });
            }
            env.TELEGRAM_BOT_TOKEN = String(body.botToken).trim();
          }
          if (body.adminPassword) {
            if (String(body.adminPassword).trim().length < 8) {
              return sendJson(res, 400, { ok: false, error: 'Admin password must be at least 8 characters' });
            }
            env.ADMIN_PASSWORD = String(body.adminPassword).trim();
            // Also clear any overridden admin:auth hash so the new ADMIN_PASSWORD takes effect immediately
            const storePath = path.join(shop.dir, 'data', 'store.json');
            const db = readJson(storePath, { kv: {}, hashes: {} });
            if (db.kv && db.kv['admin:auth']) {
              delete db.kv['admin:auth'];
              writeJson(storePath, db);
            }
          }
          writeEnvFile(envPath, env);
          await execFileAsync('pm2', ['delete', shop.pm2Name]).catch(() => {});
          await execFileAsync('pm2', ['start', path.join(shop.dir, 'server.js'), '--name', shop.pm2Name]);
          await execFileAsync('pm2', ['save']).catch(() => {});
          let tg = null;
          if (body.botToken) {
            tg = await configureTelegram(env.TELEGRAM_BOT_TOKEN, shop.domain, env.TELEGRAM_WEBHOOK_SECRET || '');
          }
          return sendJson(res, 200, { ok: true, tg });
        }

        if (act === 'delete') {
          if (shop.isPrimary) return sendJson(res, 400, { ok: false, error: 'Cannot delete primary shop1 from control panel' });
          await execFileAsync('pm2', ['delete', shop.pm2Name]).catch(() => {});
          await execFileAsync('pm2', ['save']).catch(() => {});
          const siteName = `shop-${shop.slug}`;
          await execFileAsync('sudo', ['rm', '-f', `/etc/nginx/sites-enabled/${siteName}`, `/etc/nginx/sites-available/${siteName}`]).catch(() => {});
          await execFileAsync('sudo', ['nginx', '-t']).then(() => execFileAsync('sudo', ['systemctl', 'reload', 'nginx'])).catch(() => {});
          fs.rmSync(shop.dir, { recursive: true, force: true });
          const reg = readJson(SHOPS_FILE, { shops: [] });
          reg.shops = (reg.shops || []).filter((s) => s.slug !== shop.slug);
          writeJson(SHOPS_FILE, reg);
          return sendJson(res, 200, { ok: true });
        }
      }
    }

    return sendJson(res, 404, { ok: false, error: 'Not found' });
  } catch (err) {
    console.error('Master Admin error:', err);
    return sendJson(res, 500, { ok: false, error: err?.message || 'Internal server error' });
  }
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`Administrator Shop Website listening on http://0.0.0.0:${PORT}`);
});
