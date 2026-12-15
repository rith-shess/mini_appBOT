// GET /api/backup -> downloads a full ZIP backup containing the JSON database + images/ folder (admin session only)
import { storeConfigured, redis } from './_store.js';
import { hasValidAdminSession } from './_admin.js';
import { buildZip } from './_zip.js';

function pairsToObject(flat) {
  const out = {};
  if (!Array.isArray(flat)) return out;
  for (let i = 0; i < flat.length; i += 2) {
    out[flat[i]] = flat[i + 1];
  }
  return out;
}

function decodeImageDataUrl(dataUrl) {
  if (typeof dataUrl !== 'string') return null;
  const m = dataUrl.match(/^data:image\/([a-zA-Z0-9+.-]+);base64,(.+)$/);
  if (!m) return null;
  let ext = m[1].toLowerCase();
  if (ext === 'jpeg') ext = 'jpg';
  if (ext === 'svg+xml') ext = 'svg';
  return { ext, buf: Buffer.from(m[2], 'base64') };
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

    const images = pairsToObject(imgFlat);
    const backup = {
      exportedAt: new Date().toISOString(),
      version: 1,
      products,
      images,
      categories,
      settings,
      orders,
      telegramUsers: pairsToObject(tgFlat),
    };

    const dateStr = new Date().toISOString().slice(0, 10);
    const jsonText = JSON.stringify(backup, null, 2);

    const url = new URL(req.url || '/api/backup', 'http://localhost');
    if (url.searchParams.get('format') === 'json') {
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="shop-backup-${dateStr}.json"`);
      return res.status(200).send(jsonText);
    }

    const entries = [
      { name: `shop-backup-${dateStr}.json`, data: jsonText, compress: true },
    ];

    for (const [id, dataUrl] of Object.entries(images)) {
      const decoded = decodeImageDataUrl(dataUrl);
      if (decoded) {
        const safeId = id.replace(/[^a-zA-Z0-9_-]/g, '_');
        entries.push({ name: `images/products/${safeId}.${decoded.ext}`, data: decoded.buf, compress: false });
      }
    }

    const headerLogo = decodeImageDataUrl(settings.headerLogo);
    if (headerLogo) {
      entries.push({ name: `images/settings/header-logo.${headerLogo.ext}`, data: headerLogo.buf, compress: false });
    }
    if (settings.deliveryMethods && typeof settings.deliveryMethods === 'object') {
      for (const [id, dm] of Object.entries(settings.deliveryMethods)) {
        const decoded = dm && decodeImageDataUrl(dm.logoUrl);
        if (decoded) {
          entries.push({ name: `images/settings/delivery-${id}.${decoded.ext}`, data: decoded.buf, compress: false });
        }
      }
    }
    if (settings.paymentMethods && typeof settings.paymentMethods === 'object') {
      for (const [id, pm] of Object.entries(settings.paymentMethods)) {
        const decoded = pm && decodeImageDataUrl(pm.qrImageUrl);
        if (decoded) {
          entries.push({ name: `images/settings/payment-qr-${id}.${decoded.ext}`, data: decoded.buf, compress: false });
        }
      }
    }

    const zipBuf = buildZip(entries);
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', `attachment; filename="shop-backup-${dateStr}.zip"`);
    res.setHeader('Content-Length', String(zipBuf.length));
    return res.status(200).send(zipBuf);
  } catch (err) {
    console.error('backup handler error:', err);
    return res.status(500).json({ ok: false, error: 'Internal server error' });
  }
}
