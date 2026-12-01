// GET  /api/settings              -> public contact info (hotline, Facebook, Telegram, hours)
// GET  /api/settings?admin=1      -> same + alert recipients (admin session only)
// POST {settings, alertRecipients}-> save (admin session only)
// POST {action:'test-alert', chatId?} -> sends a test message to the sales account(s)
import { storeConfigured } from './_store.js';
import { hasValidAdminSession } from './_admin.js';
import { readSettings, writeSettings, getAlertChatIds, resolveRecipients, PUBLIC_FIELDS } from './_settings.js';

const TG_HANDLE = /^(@?[A-Za-z0-9_]{3,32}|https:\/\/t\.me\/[A-Za-z0-9_\/]{3,64})$/;
const RULES = {
  phoneNumber: (v) => /^[0-9+()\-\s\/.,]{3,80}$/.test(v),
  facebookUrl: (v) => v.length <= 200 && /^https?:\/\/[^\s]+$/i.test(v),
  telegramSupportUser: (v) => TG_HANDLE.test(v),
  salesTelegramAccount: (v) => TG_HANDLE.test(v),
  workingHours: (v) => v.length <= 150 && !/[<>\u0000-\u001f]/.test(v),
};
const LABELS = { phoneNumber: 'Hotline', facebookUrl: 'Facebook link (must start with https://)', telegramSupportUser: 'Telegram sales username', salesTelegramAccount: 'Telegram sales username', workingHours: 'Working hours' };

const DELIVERY_IDS = ['pickup', 'vet', 'jnt'];
function cleanDelivery(input) {
  if (input === undefined || input === null) return { value: undefined };
  if (typeof input !== 'object') return { error: 'Invalid delivery settings' };
  const out = {};
  for (const id of DELIVERY_IDS) {
    const d = input[id];
    if (!d) continue;
    const name = String(d.name ?? '').trim();
    const subtitle = String(d.subtitle ?? '').trim();
    const fee = Number(d.fee);
    if (!name || name.length > 40 || /[<>]/.test(name)) return { error: 'Delivery: please enter a name for each method (max 40 characters).' };
    if (subtitle.length > 80 || /[<>]/.test(subtitle)) return { error: `${name}: the description is too long (max 80 characters).` };
    if (!Number.isFinite(fee) || fee < 0 || fee > 1000) return { error: `${name}: the price must be a number between 0 and 1000.` };
    out[id] = { name, subtitle, fee: Math.round(fee * 100) / 100 };
  }
  return { value: out };
}

function cleanPublic(input) {
  const out = {};
  for (const k of PUBLIC_FIELDS) {
    const v = typeof input?.[k] === 'string' ? input[k].trim() : '';
    if (!v) continue; // empty = use the shop's built-in default
    if (!RULES[k](v)) return { error: `Please check: ${LABELS[k]}` };
    out[k] = v;
  }
  const dm = cleanDelivery(input?.deliveryMethods);
  if (dm.error) return dm;
  if (dm.value && Object.keys(dm.value).length) out.deliveryMethods = dm.value;
  return { value: out };
}

const UNAME = /^@?[A-Za-z][A-Za-z0-9_]{4,31}$/;
function cleanRecipients(list) {
  if (!Array.isArray(list) || list.length > 10) return { error: 'You can add up to 10 sales accounts.' };
  const seen = new Set(), out = [];
  for (const r of list) {
    const un = String(r?.username ?? '').trim();
    const cid = String(r?.chatId ?? '').trim();
    if (!un && !cid) return { error: 'Please enter a Telegram username.' };
    if (un && !UNAME.test(un)) return { error: `"${un}" is not a valid Telegram username (5-32 letters, numbers or _).` };
    if (cid && !/^-?\d{4,15}$/.test(cid)) return { error: 'Invalid Chat ID' };
    const key = un ? `u:${un.replace(/^@/, '').toLowerCase()}` : `c:${cid}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ ...(un ? { username: un.replace(/^@/, '') } : {}), ...(cid ? { chatId: cid } : {}) });
  }
  return { value: out };
}

async function sendTest(botToken, chatId) {
  try {
    const r = await fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: String(chatId), text: '✅ Test alert from your shop admin.\nYou will receive new order alerts here.' }),
    });
    const j = await r.json();
    return j.ok ? { chatId, ok: true } : { chatId, ok: false, error: j.description || 'Telegram refused the message' };
  } catch (e) {
    return { chatId, ok: false, error: String(e) };
  }
}

export default async function handler(req, res) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'no-store');
  try {
    if (req.method === 'GET') {
      const s = await readSettings();
      const pub = {};
      for (const k of PUBLIC_FIELDS) if (typeof s.public[k] === 'string' && s.public[k]) pub[k] = s.public[k];
      if (s.public.deliveryMethods && typeof s.public.deliveryMethods === 'object') pub.deliveryMethods = s.public.deliveryMethods;
      const out = { ok: true, settings: pub };
      if (new URL(req.url || '/', 'http://x').searchParams.get('admin') === '1' && (await hasValidAdminSession(req))) {
        out.alertRecipients = (await resolveRecipients(s.alertRecipients)).map((r) => ({ username: r.username, chatId: r.chatId, connected: !!r.resolvedChatId }));
      }
      return res.status(200).json(out);
    }
    if (req.method !== 'POST') { res.setHeader('Allow', 'GET, POST'); return res.status(405).json({ ok: false, error: 'Method Not Allowed' }); }
    if (!(await hasValidAdminSession(req))) return res.status(401).json({ ok: false, error: 'Not logged in. Please log in at /admin.' });
    if (!storeConfigured()) return res.status(503).json({ ok: false, error: 'store_not_configured' });

    const body = req.body || {};
    if (body.action === 'test-alert') {
      const botToken = process.env.TELEGRAM_BOT_TOKEN;
      if (!botToken) return res.status(500).json({ ok: false, error: 'TELEGRAM_BOT_TOKEN is missing on the server' });
      let ids;
      if (body.username) {
        const [r] = await resolveRecipients([{ username: String(body.username) }]);
        if (!r.resolvedChatId) return res.status(200).json({ ok: true, results: [{ ok: false, error: 'not_started' }] });
        ids = [String(r.resolvedChatId)];
      } else {
        ids = body.chatId ? [String(body.chatId).trim()] : await getAlertChatIds();
      }
      if (ids.some((id) => !/^-?\d{4,15}$/.test(id))) return res.status(400).json({ ok: false, error: 'Invalid Chat ID' });
      return res.status(200).json({ ok: true, results: await Promise.all(ids.map((id) => sendTest(botToken, id))) });
    }

    const pub = cleanPublic(body.settings);
    if (pub.error) return res.status(400).json({ ok: false, error: pub.error });
    const rec = cleanRecipients(body.alertRecipients ?? []);
    if (rec.error) return res.status(400).json({ ok: false, error: rec.error });
    await writeSettings({ public: pub.value, alertRecipients: rec.value });
    return res.status(200).json({ ok: true, settings: pub.value, alertRecipients: rec.value });
  } catch (err) {
    console.error('settings handler error:', err);
    return res.status(500).json({ ok: false, error: 'Internal server error' });
  }
}
