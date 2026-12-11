// Storage client: uses Upstash Redis on Vercel, or local JSON file store (LOCAL_DB_PATH) on AWS Lightsail / VPS.
import fs from 'fs';
import path from 'path';

const URL_ENV = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL;
const TOKEN_ENV = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN;

function localDbPath() {
  return process.env.LOCAL_DB_PATH || '';
}

export function storeConfigured() {
  return Boolean((URL_ENV && TOKEN_ENV) || localDbPath());
}

// ---------- Local file-backed Redis-compatible store (for AWS Lightsail / VPS) ----------
let localCache = null;

function loadLocalDb(filePath) {
  if (localCache) return localCache;
  try {
    if (fs.existsSync(filePath)) {
      const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8'));
      if (parsed && typeof parsed === 'object') {
        localCache = parsed;
        return localCache;
      }
    }
  } catch (err) {
    console.error('Failed reading local DB:', err);
  }
  localCache = { kv: {}, hashes: {} };
  return localCache;
}

function saveLocalDb(filePath, db) {
  const dir = path.dirname(filePath);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  const tmp = `${filePath}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(db), 'utf8');
  fs.renameSync(tmp, filePath);
}

function runLocalCommand(command) {
  const filePath = localDbPath();
  const db = loadLocalDb(filePath);
  if (!db.kv) db.kv = {};
  if (!db.hashes) db.hashes = {};

  const [rawCmd, ...args] = command;
  const cmd = String(rawCmd || '').toUpperCase();

  if (cmd === 'GET') {
    const key = String(args[0]);
    return Object.prototype.hasOwnProperty.call(db.kv, key) ? db.kv[key] : null;
  }

  if (cmd === 'SET') {
    const key = String(args[0]);
    db.kv[key] = String(args[1]);
    saveLocalDb(filePath, db);
    return 'OK';
  }

  if (cmd === 'HGETALL') {
    const key = String(args[0]);
    const h = db.hashes[key];
    if (!h || typeof h !== 'object') return [];
    const flat = [];
    for (const [f, v] of Object.entries(h)) {
      flat.push(f, v);
    }
    return flat;
  }

  if (cmd === 'HGET') {
    const key = String(args[0]);
    const field = String(args[1]);
    const h = db.hashes[key];
    if (!h || !Object.prototype.hasOwnProperty.call(h, field)) return null;
    return h[field];
  }

  if (cmd === 'HSET') {
    const key = String(args[0]);
    if (!db.hashes[key] || typeof db.hashes[key] !== 'object') db.hashes[key] = {};
    let added = 0;
    for (let i = 1; i + 1 < args.length; i += 2) {
      const field = String(args[i]);
      const val = String(args[i + 1]);
      if (!Object.prototype.hasOwnProperty.call(db.hashes[key], field)) added++;
      db.hashes[key][field] = val;
    }
    saveLocalDb(filePath, db);
    return added;
  }

  if (cmd === 'HDEL') {
    const key = String(args[0]);
    const field = String(args[1]);
    const h = db.hashes[key];
    if (!h || !Object.prototype.hasOwnProperty.call(h, field)) return 0;
    delete h[field];
    saveLocalDb(filePath, db);
    return 1;
  }

  throw new Error(`Unsupported local Redis command: ${cmd}`);
}

export async function redis(command) {
  if (URL_ENV && TOKEN_ENV) {
    const res = await fetch(URL_ENV, {
      method: 'POST',
      headers: { Authorization: `Bearer ${TOKEN_ENV}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(command),
    });
    const json = await res.json();
    if (json.error) throw new Error(json.error);
    return json.result;
  }

  if (localDbPath()) {
    return runLocalCommand(command);
  }

  throw new Error('No database configured');
}
