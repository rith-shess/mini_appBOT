// Shared order storage & reporting helpers (stored in Redis / local store hash 'orders:v1').
import { storeConfigured, redis } from './_store.js';

const ORDERS_KEY = 'orders:v1';

export function sanitizeOrderRecord(order) {
  if (!order || typeof order !== 'object') return null;
  const orderNumber = String(order.orderNumber || order.id || '').trim().slice(0, 60);
  if (!orderNumber) return null;

  const items = Array.isArray(order.items)
    ? order.items.slice(0, 50).map((item) => ({
        quantity: Math.max(1, Number(item?.quantity) || 1),
        price: Number(item?.product?.price ?? item?.price ?? 0) || 0,
        productId: String(item?.product?.id || item?.productId || ''),
        sku: String(item?.product?.sku || item?.sku || ''),
        name: String(item?.product?.name?.en || item?.product?.name || item?.name || 'Hardware Item').slice(0, 120),
        ...(item?.selectedColor ? { selectedColor: String(item.selectedColor).slice(0, 40) } : {}),
        ...(item?.selectedSize ? { selectedSize: String(item.selectedSize).slice(0, 40) } : {}),
      }))
    : [];

  return {
    id: String(order.id || orderNumber),
    orderNumber,
    createdAt: order.createdAt || new Date().toISOString(),
    updatedAt: order.updatedAt || order.createdAt || new Date().toISOString(),
    paymentVerificationStatus: order.paymentVerificationStatus || 'pending_verification',
    verifiedBy: order.verifiedBy || undefined,
    telegramUserId: order.telegramUserId ? String(order.telegramUserId) : undefined,
    paymentMethod: String(order.paymentMethod || 'aba'),
    deliveryMethod: String(order.deliveryMethod || 'Pick Up'),
    deliveryFee: Number(order.deliveryFee) || 0,
    subtotal: Number(order.subtotal) || 0,
    totalAmount: Number(order.totalAmount) || 0,
    hasPaymentProof: Boolean(order.paymentProofUrl || order.hasPaymentProof),
    customer: {
      fullName: String(order.customer?.fullName || 'Customer').slice(0, 120),
      phoneNumber: String(order.customer?.phoneNumber || '').slice(0, 60),
      provinceOrCity: String(order.customer?.provinceOrCity || 'Phnom Penh').slice(0, 80),
      detailedAddress: String(order.customer?.detailedAddress || '').slice(0, 250),
      telegramUsername: order.customer?.telegramUsername ? String(order.customer.telegramUsername).slice(0, 64) : undefined,
      googleMapsUrl: order.customer?.googleMapsUrl ? String(order.customer.googleMapsUrl).slice(0, 300) : undefined,
      orderNotes: order.customer?.orderNotes ? String(order.customer.orderNotes).slice(0, 300) : undefined,
    },
    items,
  };
}

export async function saveOrder(order) {
  if (!storeConfigured()) return null;
  const clean = sanitizeOrderRecord(order);
  if (!clean) return null;
  try {
    await redis(['HSET', ORDERS_KEY, clean.orderNumber, JSON.stringify(clean)]);
    return clean;
  } catch (err) {
    console.error('saveOrder error:', err);
    return null;
  }
}

export async function listOrders() {
  if (!storeConfigured()) return [];
  try {
    const flat = (await redis(['HGETALL', ORDERS_KEY])) || [];
    const orders = [];
    for (let i = 1; i < flat.length; i += 2) {
      try {
        orders.push(JSON.parse(flat[i]));
      } catch {
        /* skip malformed */
      }
    }
    orders.sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime());
    return orders;
  } catch (err) {
    console.error('listOrders error:', err);
    return [];
  }
}

export async function updateOrderStatus(orderNumber, status, adminName) {
  if (!storeConfigured() || !orderNumber) return null;
  try {
    const raw = await redis(['HGET', ORDERS_KEY, String(orderNumber)]);
    if (!raw) return null;
    const order = JSON.parse(raw);
    order.paymentVerificationStatus = status;
    order.updatedAt = new Date().toISOString();
    if (adminName) order.verifiedBy = String(adminName);
    await redis(['HSET', ORDERS_KEY, String(orderNumber), JSON.stringify(order)]);
    return order;
  } catch (err) {
    console.error('updateOrderStatus error:', err);
    return null;
  }
}

export async function deleteOrder(orderNumber) {
  if (!storeConfigured() || !orderNumber) return false;
  await redis(['HDEL', ORDERS_KEY, String(orderNumber)]);
  return true;
}

export function deriveCustomers(orders) {
  const map = new Map();
  for (const o of orders) {
    const phone = String(o.customer?.phoneNumber || '').replace(/\s+/g, '').trim();
    const tgId = o.telegramUserId ? String(o.telegramUserId) : '';
    const key = tgId ? `tg:${tgId}` : phone ? `ph:${phone}` : `nm:${(o.customer?.fullName || 'Customer').toLowerCase()}`;
    const existing = map.get(key) || {
      key,
      fullName: o.customer?.fullName || 'Customer',
      phoneNumber: o.customer?.phoneNumber || '',
      telegramUsername: o.customer?.telegramUsername || '',
      telegramUserId: tgId || '',
      provinceOrCity: o.customer?.provinceOrCity || '',
      detailedAddress: o.customer?.detailedAddress || '',
      ordersCount: 0,
      verifiedCount: 0,
      totalSpent: 0,
      lastOrderAt: o.createdAt || '',
    };
    existing.ordersCount += 1;
    if (o.paymentVerificationStatus === 'verified') {
      existing.verifiedCount += 1;
      existing.totalSpent += Number(o.totalAmount) || 0;
    }
    if (o.customer?.fullName && existing.fullName === 'Customer') existing.fullName = o.customer.fullName;
    if (o.customer?.phoneNumber && !existing.phoneNumber) existing.phoneNumber = o.customer.phoneNumber;
    if (o.customer?.telegramUsername && !existing.telegramUsername) existing.telegramUsername = o.customer.telegramUsername;
    if (o.createdAt && (!existing.lastOrderAt || new Date(o.createdAt) > new Date(existing.lastOrderAt))) {
      existing.lastOrderAt = o.createdAt;
      if (o.customer?.provinceOrCity) existing.provinceOrCity = o.customer.provinceOrCity;
    }
    map.set(key, existing);
  }
  return Array.from(map.values()).sort((a, b) => new Date(b.lastOrderAt || 0).getTime() - new Date(a.lastOrderAt || 0).getTime());
}
