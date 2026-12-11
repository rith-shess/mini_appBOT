#!/usr/bin/env node
/**
 * Restore a backup into the local Lightsail database (data/store.json).
 * Usage:
 *   node scripts/restore-backup.mjs path/to/shop-backup-YYYY-MM-DD.json
 *   node scripts/restore-backup.mjs path/to/shop-data-backup-YYYY-MM-DD/
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

const inputPath = process.argv[2];
if (!inputPath) {
  console.error('Usage: node scripts/restore-backup.mjs <backup.json | backup-folder>');
  process.exit(1);
}

const resolvedInput = path.resolve(inputPath);
const dbFile = path.resolve(process.env.LOCAL_DB_PATH || path.join(ROOT, 'data', 'store.json'));

let db = { kv: {}, hashes: {} };
if (fs.existsSync(dbFile)) {
  try {
    db = JSON.parse(fs.readFileSync(dbFile, 'utf8'));
  } catch {}
}
if (!db.kv) db.kv = {};
if (!db.hashes) db.hashes = {};

const stat = fs.statSync(resolvedInput);

if (stat.isFile()) {
  // Format from /api/backup (shop-backup-YYYY-MM-DD.json)
  const backup = JSON.parse(fs.readFileSync(resolvedInput, 'utf8'));
  if (backup.products && typeof backup.products === 'object') {
    db.hashes['products:v1'] = {};
    for (const [id, prod] of Object.entries(backup.products)) {
      db.hashes['products:v1'][id] = typeof prod === 'string' ? prod : JSON.stringify(prod);
    }
  }
  if (backup.images && typeof backup.images === 'object') {
    db.hashes['product-images:v1'] = { ...backup.images };
  }
  if (backup.categories && typeof backup.categories === 'object') {
    db.hashes['categories:v1'] = {};
    for (const [id, cat] of Object.entries(backup.categories)) {
      db.hashes['categories:v1'][id] = typeof cat === 'string' ? cat : JSON.stringify(cat);
    }
  }
  if (backup.settings && typeof backup.settings === 'object') {
    db.kv['settings:v1'] = JSON.stringify(backup.settings);
  }
  if (backup.telegramUsers && typeof backup.telegramUsers === 'object') {
    db.hashes['tgusers:v1'] = { ...backup.telegramUsers };
  }
} else if (stat.isDirectory()) {
  // Format from downloaded backup folder (products.json, categories.json, settings.json, images/)
  const readJson = (f) => {
    const p = path.join(resolvedInput, f);
    return fs.existsSync(p) ? JSON.parse(fs.readFileSync(p, 'utf8')) : null;
  };
  const prodRes = readJson('products.json');
  const catRes = readJson('categories.json');
  const setRes = readJson('settings.json');

  if (prodRes?.products) {
    db.hashes['products:v1'] = {};
    for (const p of prodRes.products) {
      db.hashes['products:v1'][p.id] = JSON.stringify(p);
    }
  }
  if (catRes?.categories) {
    db.hashes['categories:v1'] = {};
    for (const c of catRes.categories) {
      db.hashes['categories:v1'][c.id] = JSON.stringify(c);
    }
  }
  if (setRes?.settings) {
    const prev = db.kv['settings:v1'] ? JSON.parse(db.kv['settings:v1']) : {};
    db.kv['settings:v1'] = JSON.stringify({
      public: setRes.settings,
      alertRecipients: prev.alertRecipients || [],
    });
  }

  const imgDir = path.join(resolvedInput, 'images');
  if (fs.existsSync(imgDir)) {
    db.hashes['product-images:v1'] = {};
    for (const file of fs.readdirSync(imgDir)) {
      const ext = path.extname(file).toLowerCase();
      const id = path.basename(file, ext);
      const mime = ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : ext === '.gif' ? 'image/gif' : 'image/jpeg';
      const b64 = fs.readFileSync(path.join(imgDir, file)).toString('base64');
      db.hashes['product-images:v1'][id] = `data:${mime};base64,${b64}`;
    }
  }
}

fs.mkdirSync(path.dirname(dbFile), { recursive: true });
fs.writeFileSync(dbFile, JSON.stringify(db), 'utf8');

console.log(
  `Restored backup to ${dbFile}:`,
  Object.keys(db.hashes['products:v1'] || {}).length, 'products,',
  Object.keys(db.hashes['categories:v1'] || {}).length, 'categories,',
  Object.keys(db.hashes['product-images:v1'] || {}).length, 'images.'
);
