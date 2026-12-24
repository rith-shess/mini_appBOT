import { validateTelegramInitData, applySecurityHeadersAndValidation, escapeHtml } from './_telegram.js';
import { getAlertChatIds } from './_settings.js';
import { saveOrder } from './_orders.js';

function formatPaymentMethodName(pm) {
  switch (pm) {
    case 'khqr_aba':
      return '1: ABA Mobile (KHQR)';
    case 'khqr_bakong':
      return '2: Bakong KHQR (Universal)';
    case 'kb_prasac':
      return '3: KB Mobile / KB PRASAC KHQR';
    case 'cod':
      return 'Cash on Delivery (COD)';
    default:
      return pm || 'Standard Transfer';
  }
}

export default async function handler(req, res) {
  const security = applySecurityHeadersAndValidation(req, res, 15 * 1024 * 1024); // max 15MB
  if (!security) return;
  const { botToken } = security;

  try {
    const { order, initData } = req.body || {};

    if (!order || typeof order !== 'object') {
      return res.status(400).json({ ok: false, error: 'Missing or invalid order payload' });
    }

    // Validate Telegram initData when present; allow standalone browser orders with rate-limit + server-locked recipients
    let verifiedTelegramUserId = order.telegramUserId || '';
    if (initData && typeof initData === 'string' && initData.trim()) {
      const auth = validateTelegramInitData(initData, botToken);
      if (!auth.valid) {
        return res.status(401).json({ ok: false, error: `Unauthorized Telegram Request: ${auth.error}` });
      }
      if (auth.user?.id) {
        verifiedTelegramUserId = String(auth.user.id);
      }
    }

    // Alert recipients are managed on the server (admin page > Settings). Never trust the client for this.
    const chatIds = await getAlertChatIds();

    // Save order to database for /admin Orders, Customers & Reports
    await saveOrder({ ...order, telegramUserId: verifiedTelegramUserId || order.telegramUserId });

    const items = Array.isArray(order.items) ? order.items : [];
    const itemsList = items
      .map((item) => {
        const opts = [item.selectedColor ? `Color: ${item.selectedColor}` : '', item.selectedSize ? `Size: ${item.selectedSize}` : ''].filter(Boolean).join(', ');
        const optText = opts ? ` [${escapeHtml(opts)}]` : '';
        return `• ${item.quantity}x ${escapeHtml(item.product?.name?.en || item.product?.name || 'Hardware Item')}${optText} ($${((item.product?.price || 0) * item.quantity).toFixed(2)})`;
      })
      .join('\n');

    const customerTelegram = order.customer?.telegramUsername ? ` (${order.customer.telegramUsername})` : '';
    const gpsInfo = order.customer?.googleMapsUrl
      ? `\n🗺️ <b>GPS Map:</b> <a href="${escapeHtml(order.customer.googleMapsUrl)}">Open Google Maps</a>`
      : '';
    const deliveryInfo = order.deliveryMethod
      ? `🚚 <b>Delivery:</b> ${escapeHtml(order.deliveryMethod)} (${(order.deliveryFee || 0) > 0 ? `$${Number(order.deliveryFee).toFixed(2)}` : 'Free'})\n`
      : '';

    const captionText =
      `🔔 <b>NEW HARDWARE ORDER RECEIVED!</b>\n` +
      `━━━━━━━━━━━━━━━━━━━━\n` +
      `🔖 <b>Order ID:</b> <code>${escapeHtml(order.orderNumber)}</code>\n` +
      `👤 <b>Customer:</b> ${escapeHtml(order.customer?.fullName || 'Customer')}${escapeHtml(customerTelegram)}\n` +
      `📱 <b>Phone:</b> <a href="tel:${escapeHtml(order.customer?.phoneNumber || '')}">${escapeHtml(order.customer?.phoneNumber || 'N/A')}</a>\n` +
      `${deliveryInfo}` +
      `📍 <b>Location:</b> ${escapeHtml(order.customer?.detailedAddress || 'Phnom Penh')}, ${escapeHtml(order.customer?.provinceOrCity || '')}${gpsInfo}\n` +
      `${order.customer?.orderNotes ? `📝 <b>Note:</b> ${escapeHtml(order.customer.orderNotes)}\n` : ''}` +
      `━━━━━━━━━━━━━━━━━━━━\n` +
      `🛒 <b>Hardware Items:</b>\n${itemsList}\n` +
      `━━━━━━━━━━━━━━━━━━━━\n` +
      `💵 <b>Subtotal:</b> $${Number(order.subtotal || 0).toFixed(2)}\n` +
      `🚚 <b>Delivery Fee:</b> ${(order.deliveryFee || 0) > 0 ? `$${Number(order.deliveryFee).toFixed(2)}` : 'Free'}\n` +
      `💰 <b>Total Amount:</b> <b>$${Number(order.totalAmount || 0).toFixed(2)} USD</b>\n` +
      `💳 <b>Payment:</b> ${formatPaymentMethodName(order.paymentMethod)}\n` +
      `⚡ <b>Status:</b> ⏳ <b>Pending Verification</b>`;

    const inlineKeyboard = [
      [
        {
          text: '✅ Approve & Verify Payment',
          callback_data: `verify:${order.orderNumber}:${verifiedTelegramUserId}`,
        },
        {
          text: '❌ Reject Payment',
          callback_data: `reject:${order.orderNumber}:${verifiedTelegramUserId}`,
        },
      ],
    ];
    if (order.customer?.googleMapsUrl) {
      inlineKeyboard.push([
        { text: '📍 Open Customer GPS in Google Maps', url: order.customer.googleMapsUrl },
      ]);
    }

    let anySuccess = false;
    let lastError = null;

    for (const chatId of chatIds) {
      try {
        // If payment proof photo is provided as data URL
        if (order.paymentProofUrl && typeof order.paymentProofUrl === 'string' && order.paymentProofUrl.startsWith('data:image/')) {
          const matches = order.paymentProofUrl.match(/^data:([A-Za-z-+\/]+);base64,(.+)$/);
          if (matches && matches.length === 3) {
            const mimeType = matches[1];
            const buffer = Buffer.from(matches[2], 'base64');
            const blob = new Blob([buffer], { type: mimeType });

            const captionFits = captionText.length <= 1000;
            const formData = new FormData();
            formData.append('chat_id', String(chatId));
            formData.append('caption', captionFits ? captionText : `🧾 Payment Receipt for Order #${escapeHtml(order.orderNumber)}`);
            formData.append('parse_mode', 'HTML');
            formData.append('photo', blob, 'receipt.jpg');
            if (captionFits) {
              formData.append('reply_markup', JSON.stringify({ inline_keyboard: inlineKeyboard }));
            }

            const tgRes = await fetch(`https://api.telegram.org/bot${botToken}/sendPhoto`, {
              method: 'POST',
              body: formData,
            });
            const json = await tgRes.json();
            if (json.ok) {
              if (captionFits) {
                anySuccess = true;
                continue;
              }
              // Caption was too long for sendPhoto -> also send full order details + buttons as text message
            } else {
              lastError = json.description;
            }
          }
        }

        // Text fallback
        const tgRes = await fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            chat_id: String(chatId),
            text: captionText,
            parse_mode: 'HTML',
            reply_markup: { inline_keyboard: inlineKeyboard },
          }),
        });
        const json = await tgRes.json();
        if (json.ok) {
          anySuccess = true;
        } else {
          lastError = json.description;
          console.error('sendMessage failed for chat', chatId, json.description);
        }
      } catch (err) {
        lastError = String(err);
      }
    }

    if (anySuccess) {
      return res.status(200).json({ ok: true, success: true });
    } else {
      return res.status(502).json({ ok: false, error: lastError || 'Failed to dispatch Telegram order message' });
    }
  } catch (err) {
    console.error('send-order handler error:', err);
    return res.status(500).json({ ok: false, error: 'Internal server error processing order alert' });
  }
}
