// GET  /api/admin-login                                   -> { loggedIn, configured }
// POST {password}                                         -> sets a 12h session cookie
// POST {action:'logout'}
// POST {action:'change-password', current, next}          -> needs a session; logs out all other sessions
import { adminConfigured, makeSessionCookie, clearSessionCookie, hasValidAdminSession, verifyPassword, setPassword } from './_admin.js';
import { storeConfigured } from './_store.js';

const attempts = new Map(); // ip -> [timestamps]  (best effort, per server instance)
const WINDOW_MS = 10 * 60 * 1000;
const MAX_ATTEMPTS = 8;

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');

  if (req.method === 'GET') {
    return res.status(200).json({ ok: true, configured: adminConfigured(), loggedIn: await hasValidAdminSession(req) });
  }
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'GET, POST');
    return res.status(405).json({ ok: false, error: 'Method Not Allowed' });
  }

  const body = req.body || {};
  if (body.action === 'logout') {
    res.setHeader('Set-Cookie', clearSessionCookie(req));
    return res.status(200).json({ ok: true });
  }
  if (!adminConfigured()) return res.status(503).json({ ok: false, error: 'admin_not_configured' });

  const ip = (req.headers['x-forwarded-for'] || req.socket?.remoteAddress || 'unknown').toString().split(',')[0].trim();
  const now = Date.now();
  const recent = (attempts.get(ip) || []).filter((t) => now - t < WINDOW_MS);
  if (recent.length >= MAX_ATTEMPTS) {
    return res.status(429).json({ ok: false, error: 'Too many attempts. Please wait 10 minutes.' });
  }
  const fail = async (status, error) => {
    recent.push(now);
    attempts.set(ip, recent);
    await new Promise((r) => setTimeout(r, 500)); // slow down guessing
    return res.status(status).json({ ok: false, error });
  };

  try {
    if (body.action === 'change-password') {
      if (!(await hasValidAdminSession(req))) return res.status(401).json({ ok: false, error: 'Please log in again.' });
      if (!storeConfigured()) return res.status(503).json({ ok: false, error: 'The database is not connected, so the password cannot be changed here.' });
      const { current, next } = body;
      if (typeof current !== 'string' || typeof next !== 'string') return res.status(400).json({ ok: false, error: 'Missing password' });
      if (next.length < 8 || next.length > 100) return res.status(400).json({ ok: false, error: 'The new password must be at least 8 characters.' });
      if (!(await verifyPassword(current))) return fail(401, 'Your current password is wrong.');
      await setPassword(next);
      res.setHeader('Set-Cookie', await makeSessionCookie(req)); // keep THIS browser logged in
      attempts.delete(ip);
      return res.status(200).json({ ok: true });
    }

    const password = typeof body.password === 'string' ? body.password : '';
    if (!password || !(await verifyPassword(password))) return fail(401, 'Wrong password');
    attempts.delete(ip);
    res.setHeader('Set-Cookie', await makeSessionCookie(req));
    return res.status(200).json({ ok: true });
  } catch (err) {
    console.error('admin-login error:', err);
    return res.status(500).json({ ok: false, error: 'Server error. Please try again.' });
  }
}
