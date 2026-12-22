// Shop settings kept in the database: public contact info + the private list of sales accounts that get order alerts.
import { storeConfigured, redis } from './_store.js';

const KEY = 'settings:v1';
export const PUBLIC_FIELDS = ['phoneNumber', 'facebookUrl', 'telegramSupportUser', 'salesTelegramAccount', 'workingHours', 'showroomAddress', 'companyName', 'tagline', 'headerBadge', 'logoUrl', 'heroBadge', 'heroTitle', 'heroSubtitle', 'heroColor1', 'heroColor2', 'heroIcons'];

/** Like readSettings, but throws if the database can't be read, so a save never overwrites real data with an empty object. */
export async function readSettingsStrict() {
  const v = await redis(['GET', KEY]);
  const j = v ? JSON.parse(v) : {};
  return { ...j, public: j.public || {}, alertRecipients: Array.isArray(j.alertRecipients) ? j.alertRecipients : [] };
}

export async function readSettings() {
  const empty = { public: {}, alertRecipients: [] };
  if (!storeConfigured()) return empty;
  try {
    const v = await redis(['GET', KEY]);
    const j = v ? JSON.parse(v) : {};
    return { public: j.public || {}, alertRecipients: Array.isArray(j.alertRecipients) ? j.alertRecipients : [] };
  } catch {
    return empty;
  }
}

export async function writeSettings(obj) {
  await redis(['SET', KEY, JSON.stringify(obj)]);
}

const USERS_KEY = 'tgusers:v1';
export const usernameKey = (u) => String(u || '').trim().replace(/^@/, '').toLowerCase();

/** Called by the webhook whenever someone messages the bot, so a username can be matched to a chat later. */
export async function rememberTelegramUser(username, chatId) {
  if (!storeConfigured() || !username || !chatId) return;
  try { await redis(['HSET', USERS_KEY, usernameKey(username), String(chatId)]); } catch { /* best effort */ }
}

async function userMap() {
  if (!storeConfigured()) return {};
  try {
    const flat = (await redis(['HGETALL', USERS_KEY])) || [];
    const m = {};
    for (let i = 0; i < flat.length; i += 2) m[flat[i]] = flat[i + 1];
    return m;
  } catch { return {}; }
}

/** Adds resolvedChatId to each recipient: a stored chatId, or the one learned when that username pressed Start. */
export async function resolveRecipients(recipients) {
  const m = await userMap();
  return recipients.map((r) => ({ ...r, resolvedChatId: r.chatId || m[usernameKey(r.username)] || null }));
}

/** Chat IDs that receive order alerts: the accounts from the admin page, else the TELEGRAM_SALES_CHAT_ID default. */
export async function getAlertChatIds() {
  const s = await readSettings();
  const ids = (await resolveRecipients(s.alertRecipients)).map((r) => r.resolvedChatId).filter(Boolean).map(String);
  return ids.length ? [...new Set(ids)] : [process.env.TELEGRAM_SALES_CHAT_ID || '1256184682'];
}
