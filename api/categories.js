// Shared categories.  GET /api/categories (public) · POST (admin password session only)
//   POST {category|categories}  -> create/update      POST {action:'delete', id}
import { storeConfigured, redis } from './_store.js';
import { hasValidAdminSession } from './_admin.js';

const KEY = 'categories:v1';
const ID_RE = /^[a-z0-9-]{1,40}$/;
const ICON_RE = /^[A-Za-z0-9]{2,40}$/;

function clean(c) {
  if (!c || typeof c !== 'object' || !ID_RE.test(String(c.id || ''))) return null;
  const en = String(c.name?.en || '').trim().slice(0, 60);
  if (!en) return null;
  const km = String(c.name?.km || '').trim().slice(0, 60) || en;
  const d = (v) => String(v || '').trim().slice(0, 200);
  const rawIconUrl = typeof c.iconUrl === 'string' ? c.iconUrl.trim() : '';
  const iconUrl = (rawIconUrl.startsWith('data:image/') || rawIconUrl.startsWith('https://')) && rawIconUrl.length <= 120000
    ? rawIconUrl
    : undefined;
  return {
    id: c.id,
    name: { en, km },
    description: { en: d(c.description?.en) || en, km: d(c.description?.km) || km },
    iconName: ICON_RE.test(String(c.iconName || '')) ? c.iconName : 'Monitor',
    ...(iconUrl ? { iconUrl } : {}),
    order: Number.isFinite(c.order) ? c.order : 0,
  };
}

export default async function handler(req, res) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'no-store');
  if (!storeConfigured()) return res.status(503).json({ ok: false, error: 'store_not_configured' });
  try {
    if (req.method === 'GET') {
      const flat = (await redis(['HGETALL', KEY])) || [];
      const categories = [];
      for (let i = 1; i < flat.length; i += 2) { try { categories.push(JSON.parse(flat[i])); } catch {} }
      categories.sort((a, b) => (a.order || 0) - (b.order || 0));
      return res.status(200).json({ ok: true, categories });
    }
    if (req.method !== 'POST') { res.setHeader('Allow', 'GET, POST'); return res.status(405).json({ ok: false, error: 'Method Not Allowed' }); }
    if (!(await hasValidAdminSession(req))) return res.status(401).json({ ok: false, error: 'Not logged in. Please log in at /admin.' });

    const { action, id, category, categories } = req.body || {};
    if (action === 'delete') {
      if (!ID_RE.test(String(id || ''))) return res.status(400).json({ ok: false, error: 'Invalid id' });
      const flat = (await redis(['HGETALL', 'products:v1'])) || [];
      let used = 0;
      for (let i = 1; i < flat.length; i += 2) { try { if (JSON.parse(flat[i]).categoryId === id) used++; } catch {} }
      if (used > 0) return res.status(409).json({ ok: false, error: `This category still has ${used} product(s). Move or delete them first.` });
      await redis(['HDEL', KEY, id]);
      return res.status(200).json({ ok: true });
    }
    const list = Array.isArray(categories) ? categories : category ? [category] : [];
    if (list.length === 0 || list.length > 100) return res.status(400).json({ ok: false, error: 'Send category or categories (max 100)' });
    const args = ['HSET', KEY];
    for (const c of list) {
      const v = clean(c);
      if (!v) return res.status(400).json({ ok: false, error: 'Invalid category (name is required)' });
      args.push(v.id, JSON.stringify(v));
    }
    await redis(args);
    return res.status(200).json({ ok: true, saved: list.length });
  } catch (err) {
    console.error('categories handler error:', err);
    return res.status(500).json({ ok: false, error: 'Internal server error' });
  }
}
