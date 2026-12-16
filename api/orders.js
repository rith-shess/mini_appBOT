// Admin Orders, Customers & Reports API
//   GET  /api/orders                              -> returns { orders, customers } (admin session only)
//   POST /api/orders { action:'status', orderNumber, status } -> update status & alert customer
//   POST /api/orders { action:'delete', orderNumber }         -> delete order
import { storeConfigured } from './_store.js';
import { hasValidAdminSession } from './_admin.js';
import { listOrders, updateOrderStatus, deleteOrder, deriveCustomers } from './_orders.js';
import { escapeHtml } from './_telegram.js';
import { readSettings } from './_settings.js';

const VALID_STATUSES = new Set(['pending_verification', 'verified', 'rejected']);

async function notifyCustomerStatus(order, status) {
  const botToken = process.env.TELEGRAM_BOT_TOKEN;
  const chatId = order?.telegramUserId;
  if (!botToken || !chatId || status === 'pending_verification') return false;

  const p = (await readSettings()).public;
  const phone = escapeHtml(p.phoneNumber || '+855 (0) 23 999 888');
  const handle = (p.salesTelegramAccount || p.telegramSupportUser || '@Skybalsupport').trim();
  const tg = escapeHtml(handle.startsWith('http') || handle.startsWith('@') ? handle : `@${handle}`);
  const miniAppUrl = process.env.PUBLIC_APP_URL || 'https://mini-app-bot-eight.vercel.app/';

  const text =
    status === 'verified'
      ? `🎉 <b>PAYMENT CONFIRMED & APPROVED!</b>\n` +
        `━━━━━━━━━━━━━━━━━━━━\n` +
        `Dear <b>${escapeHtml(order.customer?.fullName || 'Customer')}</b>,\n\n` +
        `Your payment for Order <code>#${escapeHtml(order.orderNumber)}</code> ($${Number(order.totalAmount || 0).toFixed(2)} USD) has been <b>VERIFIED & APPROVED</b>! ✅\n\n` +
        `📦 Your order is being prepared for dispatch.\n` +
        `📞 Hotline: ${phone}\n💬 Telegram: ${tg}`
      : `⚠️ <b>PAYMENT VERIFICATION NOTICE</b>\n` +
        `━━━━━━━━━━━━━━━━━━━━\n` +
        `Dear <b>${escapeHtml(order.customer?.fullName || 'Customer')}</b>,\n\n` +
        `Our sales team reviewed Order <code>#${escapeHtml(order.orderNumber)}</code> but could <b>not verify</b> your payment receipt. ❌\n\n` +
        `Please contact our sales team:\n📞 Hotline: ${phone}\n💬 Telegram: ${tg}`;

  try {
    const r = await fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: String(chatId),
        text,
        parse_mode: 'HTML',
        reply_markup: { inline_keyboard: [[{ text: '🛒 Open Store', web_app: { url: miniAppUrl } }]] },
      }),
    });
    const j = await r.json();
    return Boolean(j?.ok);
  } catch {
    return false;
  }
}

export default async function handler(req, res) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'no-store');

  if (!storeConfigured()) {
    return res.status(503).json({ ok: false, error: 'store_not_configured' });
  }
  if (!(await hasValidAdminSession(req))) {
    return res.status(401).json({ ok: false, error: 'Not logged in. Please log in at /admin.' });
  }

  try {
    if (req.method === 'GET') {
      const orders = await listOrders();
      const customers = deriveCustomers(orders);
      return res.status(200).json({ ok: true, orders, customers });
    }

    if (req.method !== 'POST') {
      res.setHeader('Allow', 'GET, POST');
      return res.status(405).json({ ok: false, error: 'Method Not Allowed' });
    }

    const { action, orderNumber, status, notifyCustomer } = req.body || {};
    if (!orderNumber || typeof orderNumber !== 'string') {
      return res.status(400).json({ ok: false, error: 'Missing orderNumber' });
    }

    if (action === 'delete') {
      await deleteOrder(orderNumber);
      return res.status(200).json({ ok: true });
    }

    if (action === 'status') {
      if (!VALID_STATUSES.has(status)) {
        return res.status(400).json({ ok: false, error: 'Invalid status' });
      }
      const updated = await updateOrderStatus(orderNumber, status, 'Admin Dashboard');
      if (!updated) return res.status(404).json({ ok: false, error: 'Order not found' });
      let alerted = false;
      if (notifyCustomer !== false) {
        alerted = await notifyCustomerStatus(updated, status);
      }
      return res.status(200).json({ ok: true, order: updated, alerted });
    }

    return res.status(400).json({ ok: false, error: 'Unknown action' });
  } catch (err) {
    console.error('orders handler error:', err);
    return res.status(500).json({ ok: false, error: 'Internal server error' });
  }
}
