// Server-side admin session. The first password comes from ADMIN_PASSWORD (Vercel).
// Once changed in the admin page, a salted scrypt hash is kept in the database and takes over.
import crypto from 'crypto';
import { storeConfigured, redis } from './_store.js';

const COOKIE = 'admin_session';
const TTL_SEC = 12 * 60 * 60; // 12 hours
const AUTH_KEY = 'admin:auth';

export function adminConfigured() {
  const p = process.env.ADMIN_PASSWORD;
  return typeof p === 'string' && p.length >= 8;
}

function secret() {
  return `${process.env.ADMIN_SESSION_SECRET || process.env.ADMIN_PASSWORD || ''}|admin-session-v2`;
}
function sign(payload) {
  return crypto.createHmac('sha256', secret()).update(payload).digest('hex');
}

/** Constant-time string comparison (hashes first so lengths never leak). */
export function safeEqual(a, b) {
  const ha = crypto.createHash('sha256').update(String(a)).digest();
  const hb = crypto.createHash('sha256').update(String(b)).digest();
  return crypto.timingSafeEqual(ha, hb);
}

// null = no password stored yet (use ADMIN_PASSWORD). Throws if the database is unreachable.
async function readAuth() {
  if (!storeConfigured()) return null;
  const v = await redis(['GET', AUTH_KEY]);
  return v ? JSON.parse(v) : null;
}

export async function verifyPassword(password) {
  const a = await readAuth();
  if (a) {
    const h = crypto.scryptSync(String(password), Buffer.from(a.salt, 'hex'), 32);
    return crypto.timingSafeEqual(h, Buffer.from(a.hash, 'hex'));
  }
  return safeEqual(password, process.env.ADMIN_PASSWORD || '');
}

/** Stores a new password and bumps the epoch, which logs out every older session. */
export async function setPassword(newPassword) {
  const prev = await readAuth();
  const salt = crypto.randomBytes(16);
  const hash = crypto.scryptSync(String(newPassword), salt, 32);
  const epoch = (prev ? prev.epoch : 0) + 1;
  await redis(['SET', AUTH_KEY, JSON.stringify({ salt: salt.toString('hex'), hash: hash.toString('hex'), epoch })]);
  return epoch;
}

async function currentEpoch() {
  const a = await readAuth();
  return a ? String(a.epoch) : '0';
}

function isHttpsRequest(req) {
  const proto = String(req?.headers?.['x-forwarded-proto'] || '').split(',')[0].trim().toLowerCase();
  return proto === 'https' || Boolean(req?.socket?.encrypted);
}

export async function makeSessionCookie(req) {
  const payload = `${Date.now() + TTL_SEC * 1000}.${await currentEpoch()}`;
  const secure = isHttpsRequest(req) ? '; Secure' : '';
  return `${COOKIE}=${payload}.${sign(payload)}; HttpOnly${secure}; SameSite=Strict; Path=/; Max-Age=${TTL_SEC}`;
}

export function clearSessionCookie(req) {
  const secure = isHttpsRequest(req) ? '; Secure' : '';
  return `${COOKIE}=; HttpOnly${secure}; SameSite=Strict; Path=/; Max-Age=0`;
}

export async function hasValidAdminSession(req) {
  try {
    if (!adminConfigured()) return false;
    const header = req.headers?.cookie || '';
    const match = header.split(';').map((s) => s.trim()).find((s) => s.startsWith(`${COOKIE}=`));
    if (!match) return false;
    const [exp, epoch, sig] = match.slice(COOKIE.length + 1).split('.');
    if (!exp || !epoch || !sig) return false;
    if (!(parseInt(exp, 10) > Date.now())) return false;
    if (!safeEqual(sig, sign(`${exp}.${epoch}`))) return false;
    return epoch === (await currentEpoch());
  } catch {
    return false;
  }
}
