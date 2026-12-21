// Vercel Serverless Function — handles Telegram Bot Webhook
// URL: https://mini-app-bot-eight.vercel.app/api/webhook

import { escapeHtml } from './_telegram.js';
import { readSettings, getAlertChatIds, rememberTelegramUser } from './_settings.js';
import { updateOrderStatus } from './_orders.js';

const BOT_TOKEN = process.env.TELEGRAM_BOT_TOKEN;
const WEBHOOK_SECRET = process.env.TELEGRAM_WEBHOOK_SECRET;

function getMiniAppUrl(req) {
  if (process.env.PUBLIC_APP_URL) return process.env.PUBLIC_APP_URL;
  const host = String(req?.headers?.['x-forwarded-host'] || req?.headers?.host || '').split(',')[0].trim();
  if (host) return `https://${host}/`;
  return 'https://mini-app-bot-eight.vercel.app/';
}

const TG_API = `https://api.telegram.org/bot${BOT_TOKEN}`;

async function sendMessage(chatId, text, extra = {}) {
  try {
    const body = {
      chat_id: String(chatId),
      text,
      parse_mode: 'HTML',
      disable_web_page_preview: false,
      ...extra,
    };
    const res = await fetch(`${TG_API}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    return await res.json();
  } catch (err) {
    console.error(`sendMessage error to ${chatId}:`, err);
    return { ok: false, error: String(err) };
  }
}

/** Contact lines for customer messages, taken from admin > Settings (with safe defaults). */
async function contactBlock() {
  const p = (await readSettings()).public;
  const handle = (p.salesTelegramAccount || p.telegramSupportUser || '@Skybalsupport').trim();
  const tg = handle.startsWith('http') || handle.startsWith('@') ? handle : `@${handle}`;
  let out = `📞 Hotline: ${escapeHtml(p.phoneNumber || '+855 (0) 23 999 888')}\n💬 Telegram: ${escapeHtml(tg)}`;
  if (p.workingHours) out += `\n🕒 ${escapeHtml(p.workingHours)}`;
  if (p.facebookUrl) out += `\n📘 ${escapeHtml(p.facebookUrl)}`;
  return out;
}

async function warnSales(chatId, orderNum) {
  if (!chatId) return;
  await sendMessage(chatId, `⚠️ Could not message the customer automatically for order <code>#${escapeHtml(orderNum)}</code> (they may not have pressed Start in the bot). Please contact them by phone.`);
}

async function setMenuButton(chatId, miniAppUrl) {
  try {
    await fetch(`${TG_API}/setChatMenuButton`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: String(chatId),
        menu_button: {
          type: 'web_app',
          text: 'Shop',
          web_app: { url: miniAppUrl }
        }
      })
    });
  } catch (err) {
    console.error(`setChatMenuButton error to ${chatId}:`, err);
  }
}

async function answerCallback(callbackQueryId, text) {
  try {
    await fetch(`${TG_API}/answerCallbackQuery`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ callback_query_id: callbackQueryId, text, show_alert: false }),
    });
  } catch (err) {
    console.error('answerCallbackQuery error:', err);
  }
}

export default async function handler(req, res) {
  // Disallow permissive CORS
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');

  // Allow GET for simple health check (returns active status without secrets)
  if (req.method === 'GET') {
    return res.status(200).json({ ok: true, status: 'INFO POS Telegram Bot Webhook Active' });
  }

  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ ok: false, error: 'Method not allowed' });
  }

  // 1. Verify server environment configuration
  if (!BOT_TOKEN || typeof BOT_TOKEN !== 'string' || !BOT_TOKEN.trim()) {
    console.error('SERVER ERROR: TELEGRAM_BOT_TOKEN environment variable is missing.');
    return res.status(500).json({ ok: false, error: 'Server misconfiguration: TELEGRAM_BOT_TOKEN is missing' });
  }

  // 2. Task 5: Verify X-Telegram-Bot-Api-Secret-Token against TELEGRAM_WEBHOOK_SECRET
  if (WEBHOOK_SECRET && typeof WEBHOOK_SECRET === 'string' && WEBHOOK_SECRET.trim()) {
    const receivedSecret = req.headers['x-telegram-bot-api-secret-token'];
    if (!receivedSecret || receivedSecret !== WEBHOOK_SECRET.trim()) {
      return res.status(401).json({ ok: false, error: 'Unauthorized webhook request: secret token mismatch' });
    }
  }

  try {
    const miniAppUrl = getMiniAppUrl(req);
    let update = req.body;
    if (typeof update === 'string') {
      try {
        update = JSON.parse(update);
      } catch (e) {
        // Ignored
      }
    }

    if (!update) {
      return res.status(200).json({ ok: true, msg: 'Empty update received' });
    }

    // ────────────────────────────────────────────────────────────────────────
    // 1. /start command — Welcomes user with personalized greeting & [🛒 Shop Now]
    // ────────────────────────────────────────────────────────────────────────
    if (update.message) {
      const msg = update.message;
      const chatId = msg.chat?.id;
      const text = msg.text || '';

      // Remember which chat belongs to which @username, so the admin can pick sales accounts by username only.
      if (chatId && msg.chat?.type === 'private' && msg.from?.username) {
        await rememberTelegramUser(msg.from.username, chatId);
      }

      if (chatId && (text.startsWith('/groupid') || ((msg.chat?.type === 'group' || msg.chat?.type === 'supergroup') && text.startsWith('/start')))) {
        const title = escapeHtml(msg.chat?.title || 'This Group');
        await sendMessage(
          chatId,
          `📌 <b>${title}</b>\nGroup Chat ID: <code>${escapeHtml(chatId)}</code>\n\nCopy this ID and paste it into <b>/admin → Settings → Who receives order alerts</b> to send order alerts to this group!`
        );
        return res.status(200).json({ ok: true });
      }

      if (chatId && text.startsWith('/start')) {
        // Automatically enforce bottom-left menu button to "Shop" -> miniAppUrl
        setMenuButton(chatId, miniAppUrl).catch(() => {});
        const username = msg.from?.username ? `@${msg.from.username}` : (msg.from?.first_name || 'Customer');
        const pub = (await readSettings()).public;
        const shopName = escapeHtml(pub.companyName || pub.headerName || process.env.SHOP_NAME || 'Our Store');

        const welcomeMessage =
          `👋 Hello <b>${username}</b>!\n\n` +
          `Welcome to <b>${shopName}</b>. Here is our mini shop! 🛒\n\n` +
          `Browse our latest products with fast delivery and easy checkout.\n\n` +
          `Tap below to explore our products!`;

        await sendMessage(chatId, welcomeMessage, {
          reply_markup: {
            inline_keyboard: [
              [
                {
                  text: '🛒 Shop Now',
                  web_app: { url: miniAppUrl },
                },
              ],
            ],
          },
        });

        return res.status(200).json({ ok: true });
      }
    }

    // ────────────────────────────────────────────────────────────────────────
    // 2. Callback Queries (Sales Approve / Reject Buttons)
    // ────────────────────────────────────────────────────────────────────────
    if (update.callback_query) {
      const cb = update.callback_query;
      const data = cb.data || '';
      const salesChatId = cb.message?.chat?.id;
      const messageId = cb.message?.message_id;
      const adminName = cb.from?.username ? `@${cb.from.username}` : (cb.from?.first_name || 'Sales Staff');

      if (data === 'noop') {
        await answerCallback(cb.id, '');
        return res.status(200).json({ ok: true });
      }
      const allowedChats = await getAlertChatIds();
      if (!salesChatId || !allowedChats.includes(String(salesChatId))) {
        await answerCallback(cb.id, '⛔ This chat is not allowed to confirm orders');
        return res.status(200).json({ ok: true });
      }

      if (data.startsWith('verify:')) {
        const payload = data.replace('verify:', '');
        const parts = payload.split(':');
        const orderNum = parts[0] || 'Order';
        const customerChatId = parts[1] || '';

        await answerCallback(cb.id, '✅ Payment Verified & Customer Alerted!');
        await updateOrderStatus(orderNum, 'verified', adminName);

        // Update inline buttons on the sales card
        if (salesChatId && messageId) {
          await fetch(`${TG_API}/editMessageReplyMarkup`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              chat_id: salesChatId,
              message_id: messageId,
              reply_markup: {
                inline_keyboard: [
                  [{ text: `✅ VERIFIED & APPROVED by ${adminName} (Customer Alerted)`, callback_data: 'noop' }],
                ],
              },
            }),
          });
        }

        // 🔔 Alert the customer directly in Telegram!
        if (customerChatId && customerChatId !== 'undefined' && customerChatId.trim()) {
          const pub = (await readSettings()).public;
          const shopName = escapeHtml(pub.companyName || pub.headerName || process.env.SHOP_NAME || 'Our Store');
          const customerMsg =
            `🎉 <b>PAYMENT CONFIRMED & APPROVED!</b>\n` +
            `━━━━━━━━━━━━━━━━━━━━\n` +
            `Dear Customer,\n\n` +
            `Your payment for Order <code>#${orderNum}</code> has been <b>VERIFIED & APPROVED</b> by ${shopName}! ✅\n\n` +
            `📦 Your order is being packed and prepared for immediate dispatch.\n\n` +
            `${await contactBlock()}\n\n` +
            `Thank you for shopping with ${shopName}!`;

          const sent = await sendMessage(customerChatId, customerMsg, {
            reply_markup: {
              inline_keyboard: [
                [
                  {
                    text: '🛒 Open Store',
                    web_app: { url: miniAppUrl },
                  },
                ],
              ],
            },
          });
          if (!sent?.ok) await warnSales(salesChatId, orderNum);
        } else {
          await warnSales(salesChatId, orderNum);
        }
      } else if (data.startsWith('reject:')) {
        const payload = data.replace('reject:', '');
        const parts = payload.split(':');
        const orderNum = parts[0] || 'Order';
        const customerChatId = parts[1] || '';

        await answerCallback(cb.id, '❌ Order Payment Rejected');
        await updateOrderStatus(orderNum, 'rejected', adminName);

        if (salesChatId && messageId) {
          await fetch(`${TG_API}/editMessageReplyMarkup`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              chat_id: salesChatId,
              message_id: messageId,
              reply_markup: {
                inline_keyboard: [
                  [{ text: `❌ REJECTED by ${adminName} (Customer Alerted)`, callback_data: 'noop' }],
                ],
              },
            }),
          });
        }

        // 🔔 Alert the customer of payment issue
        if (customerChatId && customerChatId !== 'undefined' && customerChatId.trim()) {
          const customerMsg =
            `⚠️ <b>PAYMENT VERIFICATION NOTICE</b>\n` +
            `━━━━━━━━━━━━━━━━━━━━\n` +
            `Dear Customer,\n\n` +
            `Our sales desk reviewed Order <code>#${orderNum}</code>, but could <b>not verify</b> your payment transfer receipt. ❌\n\n` +
            `Please check your bank transfer details or contact our sales team:\n${await contactBlock()}`;

          const sent = await sendMessage(customerChatId, customerMsg);
          if (!sent?.ok) await warnSales(salesChatId, orderNum);
        } else {
          await warnSales(salesChatId, orderNum);
        }
      }

      return res.status(200).json({ ok: true });
    }

    return res.status(200).json({ ok: true });
  } catch (err) {
    console.error('Webhook execution error:', err);
    return res.status(200).json({ ok: false, error: 'Webhook processing error' });
  }
}
