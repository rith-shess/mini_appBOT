// Shop settings kept in the database: public contact info + the private list of sales accounts that get order alerts.
import { storeConfigured, redis } from './_store.js';

const KEY = 'settings:v1';
export const PUBLIC_FIELDS = ['phoneNumber', 'facebookUrl', 'telegramSupportUser', 'salesTelegramAccount', 'workingHours'];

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

/** Chat IDs that receive order alerts: the list from the admin page, else the TELEGRAM_SALES_CHAT_ID default. */
export async function getAlertChatIds() {
  const s = await readSettings();
  const ids = s.alertRecipients.map((r) => String(r.chatId)).filter(Boolean);
  return ids.length ? ids : [process.env.TELEGRAM_SALES_CHAT_ID || '1256184682'];
}
