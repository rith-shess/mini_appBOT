// POST /api/restore -> restores products, images, categories, settings, orders, and tgusers from a backup JSON (admin session only)
import { storeConfigured, redis } from './_store.js';
import { hasValidAdminSession } from './_admin.js';

async function hsetBatched(key, entries, chunkSize = 15) {
  for (let i = 0; i < entries.length; i += chunkSize) {
    const args = ['HSET', key];
    for (const [f, v] of entries.slice(i, i + chunkSize)) {
      args.push(String(f), typeof v === 'string' ? v : JSON.stringify(v));
    }
    if (args.length > 2) await redis(args);
  }
}

export default async function handler(req, res) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'no-store');

  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ ok: false, error: 'Method Not Allowed' });
  }
  if (!(await hasValidAdminSession(req))) {
    return res.status(401).json({ ok: false, error: 'Not logged in. Please log in at /admin.' });
  }
  if (!storeConfigured()) {
    return res.setHeader('Content-Type', 'application/json') || res.status(503).json({ ok: false, error: 'store_not_configured' });
  }

  try {
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const counts = { products: 0, images: 0, categories: 0, orders: 0, telegramUsers: 0, settings: false };

    if (body.products && typeof body.products === 'object') {
      const entries = Object.entries(body.products);
      await hsetBatched('products:v1', entries, 20);
      counts.products = entries.length;
    }

    if (body.images && typeof body.images === 'object') {
      const entries = Object.entries(body.images);
      await hsetBatched('product-images:v1', entries, 10);
      counts.images = entries.length;
    }

    if (body.categories && typeof body.categories === 'object') {
      const entries = Object.entries(body.categories);
      await hsetBatched('categories:v1', entries, 20);
      counts.categories = entries.length;
    }

    if (body.settings && typeof body.settings === 'object' && Object.keys(body.settings).length > 0) {
      await redis(['SET', 'settings:v1', JSON.stringify(body.settings)]);
      counts.settings = true;
    }

    if (body.orders && typeof body.orders === 'object') {
      const entries = Object.entries(body.orders);
      await hsetBatched('orders:v1', entries, 20);
      counts.orders = entries.length;
    }

    if (body.telegramUsers && typeof body.telegramUsers === 'object') {
      const entries = Object.entries(body.telegramUsers);
      await hsetBatched('tgusers:v1', entries, 20);
      counts.telegramUsers = entries.length;
    }

    return res.status(200).json({ ok: true, counts });
  } catch (err) {
    console.error('restore handler error:', err);
    return res.status(500).json({ ok: false, error: 'Failed to restore backup' });
  }
}
