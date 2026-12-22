// GET  /api/settings              -> public contact info (hotline, Facebook, Telegram, hours)
// GET  /api/settings?admin=1      -> same + alert recipients (admin session only)
// POST {settings, alertRecipients}-> save (admin session only)
// POST {action:'test-alert', chatId?} -> sends a test message to the sales account(s)
import { storeConfigured, redis } from './_store.js';
import { hasValidAdminSession } from './_admin.js';
import { readSettings, readSettingsStrict, writeSettings, getAlertChatIds, resolveRecipients, PUBLIC_FIELDS } from './_settings.js';

const TG_HANDLE = /^(@?[A-Za-z0-9_]{3,32}|https:\/\/t\.me\/[A-Za-z0-9_\/]{3,64})$/;
const RULES = {
  phoneNumber: (v) => /^[0-9+()\-\s\/.,]{3,80}$/.test(v),
  facebookUrl: (v) => v.length <= 200 && /^https?:\/\/[^\s]+$/i.test(v),
  telegramSupportUser: (v) => TG_HANDLE.test(v),
  salesTelegramAccount: (v) => TG_HANDLE.test(v),
  workingHours: (v) => v.length <= 150 && !/[<>\u0000-\u001f]/.test(v),
  showroomAddress: (v) => v.length <= 250 && !/[<>\u0000-\u001f]/.test(v),
  companyName: (v) => v.length <= 60 && !/[<>\u0000-\u001f]/.test(v),
  tagline: (v) => v.length <= 80 && !/[<>\u0000-\u001f]/.test(v),
  headerBadge: (v) => v.length <= 20 && !/[<>\u0000-\u001f]/.test(v),
  heroBadge: (v) => v.length <= 40 && !/[<>\u0000-\u001f]/.test(v),
  heroTitle: (v) => v.length <= 80 && !/[<>\u0000-\u001f]/.test(v),
  heroSubtitle: (v) => v.length <= 180 && !/[<>\u0000-\u001f]/.test(v),
  heroColor1: (v) => /^#[0-9a-fA-F]{6}$/.test(v),
  heroColor2: (v) => /^#[0-9a-fA-F]{6}$/.test(v),
  heroIcons: (v) => v.length <= 240 && /^[A-Za-z0-9,]{0,240}$/.test(v),
};
const LABELS = { phoneNumber: 'Hotline', facebookUrl: 'Facebook link (must start with https://)', telegramSupportUser: 'Telegram sales username', salesTelegramAccount: 'Telegram sales username', workingHours: 'Working hours', showroomAddress: 'Shop address (max 250 characters)', companyName: 'Shop name (max 60 characters)', tagline: 'Shop tagline (max 80 characters)', headerBadge: 'Header badge (max 20 characters)', heroBadge: 'Banner badge', heroTitle: 'Banner title', heroSubtitle: 'Banner subtitle', heroColor1: 'Banner color 1', heroColor2: 'Banner color 2', heroIcons: 'Banner icons' };

const DELIVERY_IDS = ['pickup', 'vet', 'jnt'];
const PAYMENT_IDS = ['aba', 'bakong', 'kb'];
const IMG_KEY = 'product-images:v1';   // same image store the product photos use; logos get their own keys
const LOGO_DATA_RE = /^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/;
const logoKey = (id) => `delivery-logo-${id}`;
const ownLogoRe = (id) => new RegExp(`^/api/image\\?id=delivery-logo-${id}&v=[a-z0-9]{1,12}$`);
const qrKey = (id) => `payment-qr-${id}`;
const ownQrRe = (id) => new RegExp(`^/api/image\\?id=payment-qr-${id}&v=[a-z0-9]{1,12}$`);
const SHOP_LOGO_KEY = 'shop-logo';
const ownShopLogoRe = /^\/api\/image\?id=shop-logo&v=[a-z0-9]{1,12}$/;

function cleanDelivery(input, current) {
  if (input === undefined || input === null) return { value: undefined };
  if (typeof input !== 'object') return { error: 'Invalid delivery settings' };
  const out = {}, uploads = [], clears = [];
  for (const id of DELIVERY_IDS) {
    const d = input[id];
    const cur = current?.[id]?.logoUrl;
    const curOwn = typeof cur === 'string' && ownLogoRe(id).test(cur) ? cur : '';
    if (!d) { if (curOwn) clears.push(id); continue; }   // method no longer saved -> drop its logo too
    const name = String(d.name ?? '').trim();
    const subtitle = String(d.subtitle ?? '').trim();
    const fee = Number(d.fee);
    const enabled = d.enabled !== false;
    if (!name || name.length > 40 || /[<>]/.test(name)) return { error: 'Delivery: please enter a name for each method (max 40 characters).' };
    if (subtitle.length > 80 || /[<>]/.test(subtitle)) return { error: `${name}: the description is too long (max 80 characters).` };
    if (!Number.isFinite(fee) || fee < 0 || fee > 1000) return { error: `${name}: the price must be a number between 0 and 1000.` };
    const entry = { name, subtitle, fee: Math.round(fee * 100) / 100, enabled };

    // Logo: not sent = keep the saved one · '' = back to the built-in logo · data URL = new upload
    const logo = d.logoUrl === undefined ? curOwn : d.logoUrl;
    if (typeof logo !== 'string') return { error: `${name}: invalid logo` };
    if (logo === '') { if (curOwn) clears.push(id); }
    else if (logo.startsWith('data:')) {
      if (!LOGO_DATA_RE.test(logo) || logo.length > 200 * 1024) return { error: `${name}: the logo must be a PNG, JPG or WebP image under about 150 KB.` };
      uploads.push({ id, dataUrl: logo });
      entry.logoUrl = `/api/image?id=${logoKey(id)}&v=${Date.now().toString(36)}`;
    } else if (ownLogoRe(id).test(logo)) entry.logoUrl = logo;
    else return { error: `${name}: invalid logo` };
    out[id] = entry;
  }
  if (Object.keys(out).length && !Object.values(out).some((x) => x.enabled)) {
    return { error: 'Delivery: keep at least one delivery method turned on.' };
  }
  return { value: out, uploads, clears };
}

function cleanPayment(input, current) {
  if (input === undefined || input === null) return { value: undefined };
  if (typeof input !== 'object') return { error: 'Invalid payment settings' };
  const out = {}, uploads = [], clears = [];
  for (const id of PAYMENT_IDS) {
    const p = input[id];
    const cur = current?.[id]?.qrImageUrl;
    const curOwn = typeof cur === 'string' && ownQrRe(id).test(cur) ? cur : '';
    if (!p) { if (curOwn) clears.push(id); continue; }
    const bankName = String(p.bankName ?? '').trim();
    const accountName = String(p.accountName ?? '').trim();
    const accountNumber = String(p.accountNumber ?? '').trim();
    const instructions = String(p.instructions ?? '').trim();
    const enabled = p.enabled !== false;
    if (!bankName || bankName.length > 60 || /[<>]/.test(bankName)) return { error: 'Payment: please enter a bank name (max 60 characters).' };
    if (accountName.length > 80 || /[<>]/.test(accountName)) return { error: `${bankName}: account name is too long (max 80 characters).` };
    if (accountNumber.length > 80 || /[<>]/.test(accountNumber)) return { error: `${bankName}: account number is too long (max 80 characters).` };
    if (instructions.length > 160 || /[<>]/.test(instructions)) return { error: `${bankName}: instructions are too long (max 160 characters).` };
    const entry = { enabled, bankName, accountName, accountNumber, instructions };

    const qr = p.qrImageUrl === undefined ? curOwn : p.qrImageUrl;
    if (typeof qr !== 'string') return { error: `${bankName}: invalid QR image` };
    if (qr === '') { entry.qrImageUrl = ''; if (curOwn) clears.push(id); }
    else if (qr.startsWith('data:')) {
      if (!LOGO_DATA_RE.test(qr) || qr.length > 500 * 1024) return { error: `${bankName}: QR image must be PNG, JPG or WebP under 350 KB.` };
      uploads.push({ id, dataUrl: qr });
      entry.qrImageUrl = `/api/image?id=${qrKey(id)}&v=${Date.now().toString(36)}`;
    } else if (ownQrRe(id).test(qr)) entry.qrImageUrl = qr;
    else return { error: `${bankName}: invalid QR image` };
    out[id] = entry;
  }
  if (Object.keys(out).length && !Object.values(out).some((x) => x.enabled)) {
    return { error: 'Payment: keep at least one payment method turned on.' };
  }
  return { value: out, uploads, clears };
}

function cleanPublic(input, currentPublic) {
  const currentDm = currentPublic?.deliveryMethods;
  const currentPm = currentPublic?.paymentMethods;
  const out = {};
  for (const k of PUBLIC_FIELDS) {
    if (k === 'logoUrl') continue;
    const raw = input?.[k];
    if (k === 'headerBadge' && raw === '') { out.headerBadge = ''; continue; }
    const v = typeof raw === 'string' ? raw.trim() : '';
    if (!v) continue; // empty = use the shop's built-in default
    if (!RULES[k](v)) return { error: `Please check: ${LABELS[k]}` };
    out[k] = v;
  }

  const uploads = [], clears = [];
  const curShopLogo = typeof currentPublic?.logoUrl === 'string' && ownShopLogoRe.test(currentPublic.logoUrl) ? currentPublic.logoUrl : '';
  const shopLogo = input?.logoUrl === undefined ? curShopLogo : input.logoUrl;
  if (typeof shopLogo !== 'string') return { error: 'Shop logo: invalid logo' };
  if (shopLogo === '') { if (curShopLogo) clears.push(SHOP_LOGO_KEY); }
  else if (shopLogo.startsWith('data:')) {
    if (!LOGO_DATA_RE.test(shopLogo) || shopLogo.length > 200 * 1024) return { error: 'Shop logo: the logo must be a PNG, JPG or WebP image under about 150 KB.' };
    uploads.push({ key: SHOP_LOGO_KEY, dataUrl: shopLogo });
    out.logoUrl = `/api/image?id=${SHOP_LOGO_KEY}&v=${Date.now().toString(36)}`;
  } else if (ownShopLogoRe.test(shopLogo)) out.logoUrl = shopLogo;
  else return { error: 'Shop logo: invalid logo' };

  const dm = cleanDelivery(input?.deliveryMethods, currentDm);
  if (dm.error) return dm;
  if (dm.value && Object.keys(dm.value).length) out.deliveryMethods = dm.value;
  for (const u of (dm.uploads || [])) uploads.push({ key: logoKey(u.id), dataUrl: u.dataUrl });
  for (const id of (dm.clears || [])) clears.push(logoKey(id));

  const pm = cleanPayment(input?.paymentMethods, currentPm);
  if (pm.error) return pm;
  if (pm.value && Object.keys(pm.value).length) out.paymentMethods = pm.value;
  for (const u of (pm.uploads || [])) uploads.push({ key: qrKey(u.id), dataUrl: u.dataUrl });
  for (const id of (pm.clears || [])) clears.push(qrKey(id));
  return { value: out, uploads, clears };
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

let botNameCache = { at: 0, name: '' };
async function getBotUsername(botToken) {
  if (!botToken) return '';
  if (botNameCache.name && Date.now() - botNameCache.at < 3600000) return botNameCache.name;
  try {
    const j = await (await fetch(`https://api.telegram.org/bot${botToken}/getMe`)).json();
    if (j.ok && j.result?.username) botNameCache = { at: Date.now(), name: j.result.username };
  } catch { /* optional */ }
  return botNameCache.name;
}

const statusList = async (list) => (await resolveRecipients(list)).map((r) => ({ username: r.username, chatId: r.chatId, connected: !!r.resolvedChatId }));

export default async function handler(req, res) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'no-store');
  try {
    if (req.method === 'GET') {
      const s = await readSettings();
      const pub = {};
      for (const k of PUBLIC_FIELDS) if (typeof s.public[k] === 'string' && (s.public[k] || k === 'headerBadge')) pub[k] = s.public[k];
      if (s.public.deliveryMethods && typeof s.public.deliveryMethods === 'object') pub.deliveryMethods = s.public.deliveryMethods;
      if (s.public.paymentMethods && typeof s.public.paymentMethods === 'object') pub.paymentMethods = s.public.paymentMethods;
      const out = { ok: true, settings: pub };
      if (new URL(req.url || '/', 'http://x').searchParams.get('admin') === '1' && (await hasValidAdminSession(req))) {
        out.alertRecipients = await statusList(s.alertRecipients);
        out.usingDefault = !out.alertRecipients.some((r) => r.connected);   // true = alerts still go to the default account
        out.botUsername = await getBotUsername(process.env.TELEGRAM_BOT_TOKEN);
      }
      return res.status(200).json(out);
    }
    if (req.method !== 'POST') { res.setHeader('Allow', 'GET, POST'); return res.status(405).json({ ok: false, error: 'Method Not Allowed' }); }
    if (!(await hasValidAdminSession(req))) return res.status(401).json({ ok: false, error: 'Not logged in. Please log in at /admin.' });
    if (!storeConfigured()) return res.status(503).json({ ok: false, error: 'store_not_configured' });

    const body = req.body || {};
    if (body.action === 'set-recipients') {
      // Saves ONLY the sales accounts. Contact info, delivery prices and everything else stay exactly as saved.
      const rec = cleanRecipients(body.alertRecipients ?? []);
      if (rec.error) return res.status(400).json({ ok: false, error: rec.error });
      const current = await readSettingsStrict();
      await writeSettings({ ...current, alertRecipients: rec.value });
      const list = await statusList(rec.value);
      return res.status(200).json({ ok: true, alertRecipients: list, usingDefault: !list.some((r) => r.connected), botUsername: await getBotUsername(process.env.TELEGRAM_BOT_TOKEN) });
    }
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

    const current = await readSettingsStrict();   // throws (-> 500) instead of risking an overwrite
    const pub = cleanPublic(body.settings, current.public);
    if (pub.error) return res.status(400).json({ ok: false, error: pub.error });
    const rec = cleanRecipients(body.alertRecipients ?? []);
    if (rec.error) return res.status(400).json({ ok: false, error: rec.error });
    for (const u of pub.uploads) await redis(['HSET', IMG_KEY, u.key, u.dataUrl]);   // logo first, then the link to it
    await writeSettings({ public: pub.value, alertRecipients: rec.value });
    for (const key of pub.clears) await redis(['HDEL', IMG_KEY, key]);
    return res.status(200).json({ ok: true, settings: pub.value, alertRecipients: rec.value });
  } catch (err) {
    console.error('settings handler error:', err);
    return res.status(500).json({ ok: false, error: 'Internal server error' });
  }
}
