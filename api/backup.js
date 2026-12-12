// GET /api/backup -> downloads a full JSON backup of products, images, categories, settings, and tgusers (admin session only)
import { storeConfigured, redis } from './_store.js';
import { hasValidAdminSession } from './_admin.js';

function pairsToObject(flat) {
  const out = {};
  if (!Array.isArray(flat)) return out;
  for (let i = 0; i < flat.length; i += 2) {
    out[flat[i]] = flat[i + 1];
  }
  return out;
}

export default async function handler(req, res) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'no-store');

  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ ok: false, error: 'Method Not Allowed' });
  }
  if (!(await hasValidAdminSession(req))) {
    return res.status(401).json({ ok: false, error: 'Not logged in. Please log in at /admin.' });
  }
  if (!storeConfigured()) {
    return res.status(503).json({ ok: false, error: 'store_not_configured' });
  }

  try {
    const [prodFlat, imgFlat, catFlat, settingsRaw, tgFlat, ordersFlat] = await Promise.all([
      redis(['HGETALL', 'products:v1']),
      redis(['HGETALL', 'product-images:v1']),
      redis(['HGETALL', 'categories:v1']),
      redis(['GET', 'settings:v1']),
      redis(['HGETALL', 'tgusers:v1']),
      redis(['HGETALL', 'orders:v1']),
    ]);

    const products = {};
    for (const [k, v] of Object.entries(pairsToObject(prodFlat))) {
      try { products[k] = JSON.parse(v); } catch { products[k] = v; }
    }

    const categories = {};
    for (const [k, v] of Object.entries(pairsToObject(catFlat))) {
      try { categories[k] = JSON.parse(v); } catch { categories[k] = v; }
    }

    let settings = {};
    try { settings = settingsRaw ? JSON.parse(settingsRaw) : {}; } catch {}

    const orders = {};
    for (const [k, v] of Object.entries(pairsToObject(ordersFlat))) {
      try { orders[k] = JSON.parse(v); } catch { orders[k] = v; }
    }

    const backup = {
      exportedAt: new Date().toISOString(),
      version: 1,
      products,
      images: pairsToObject(imgFlat),
      categories,
      settings,
      orders,
      telegramUsers: pairsToObject(tgFlat),
    };

    const dateStr = new Date().toISOString().slice(0, 10);
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="shop-backup-${dateStr}.json"`);
    return res.status(200).send(JSON.stringify(backup, null, 2));
  } catch (err) {
    console.error('backup handler error:', err);
    return res.status(500).json({ ok: false, error: 'Internal server error' });
  }
}
