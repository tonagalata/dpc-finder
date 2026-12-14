import 'server-only';
import { cache } from 'react';
import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { cookies, headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { db } from './db';

/*
 * Admin sign-in.
 *  - ADMIN_PASSWORD (required) and, optionally, ADMIN_TOTP_SECRET for a 6-digit code from an authenticator app
 *    (create one with `node scripts/admin-2fa.mjs`).
 *  - Each sign-in gets its own random session token. Only its SHA-256 hash is stored (admin_sessions), so a database
 *    leak doesn't hand out working cookies. Sessions end after 12 idle hours or 7 days, and can be revoked.
 *  - Failed attempts are throttled per IP and site-wide, and every sign-in and admin change is logged (admin_log).
 */

const PROD = process.env.NODE_ENV === 'production';
/** `__Host-` cookies are only sent over HTTPS, to this exact host, for every path; browsers refuse them otherwise. */
export const ADMIN_COOKIE = PROD ? '__Host-dpc_admin' : 'dpc_admin';
const SESSION_DAYS = 7;
const IDLE_HOURS = 12;
const WINDOW_MIN = 15;
const MAX_FAILS_PER_IP = 5;
const MAX_FAILS_TOTAL = 30;

const sha = (s: string) => createHash('sha256').update(s).digest('hex');
const sqlTime = (d: Date) => d.toISOString().replace('T', ' ').slice(0, 19);
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));

/** Compares two secrets in constant time, without leaking their lengths. */
export function safeEqual(a: string, b: string) {
  const k = randomBytes(32);
  return timingSafeEqual(createHmac('sha256', k).update(a).digest(), createHmac('sha256', k).update(b).digest());
}

/** The visitor's IP (Netlify sets x-nf-client-connection-ip) and browser. */
export async function client(): Promise<{ ip: string | null; ua: string }> {
  const h = await headers();
  const ip = h.get('x-nf-client-connection-ip') || h.get('x-forwarded-for')?.split(',')[0].trim() || h.get('x-real-ip') || null;
  return { ip, ua: (h.get('user-agent') || '').slice(0, 200) };
}

/** Records a sign-in event or an admin change. Never throws: logging must not block the action. */
export async function logAdmin(action: string, detail?: string | null) {
  try {
    const { ip, ua } = await client();
    await db().execute({ sql: 'INSERT INTO admin_log (action, detail, ip, ua) VALUES (?, ?, ?, ?)', args: [action, detail?.slice(0, 500) ?? null, ip, ua] });
  } catch { /* table missing before db:setup; ignore */ }
}

/* ---------- two-step codes (RFC 6238 TOTP, SHA-1, 6 digits, 30 seconds) ---------- */
function base32(s: string): Buffer {
  const A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  let bits = '';
  for (const c of s.toUpperCase().replace(/[^A-Z2-7]/g, '')) bits += A.indexOf(c).toString(2).padStart(5, '0');
  return Buffer.from((bits.match(/.{8}/g) || []).map(b => parseInt(b, 2)));
}
function totpAt(key: Buffer, step: number): string {
  const msg = Buffer.alloc(8);
  msg.writeBigUInt64BE(BigInt(step));
  const h = createHmac('sha1', key).update(msg).digest();
  const o = h[h.length - 1] & 0xf;
  return String((h.readUInt32BE(o) & 0x7fffffff) % 1_000_000).padStart(6, '0');
}
/** Accepts the current code and the ones either side, to allow for clock drift. */
function checkCode(secret: string, code: string): boolean {
  const c = code.replace(/\D/g, '');
  if (c.length !== 6) return false;
  const key = base32(secret), now = Math.floor(Date.now() / 30000);
  let ok = false;
  for (const d of [-1, 0, 1]) ok = safeEqual(totpAt(key, now + d), c) || ok;
  return ok;
}
export const twoStepOn = () => !!process.env.ADMIN_TOTP_SECRET;

/* ---------- signing in ---------- */
async function blocked(ip: string | null): Promise<string | null> {
  const since = sqlTime(new Date(Date.now() - WINDOW_MIN * 60000));
  const r = await db().execute({
    sql: `SELECT COALESCE(SUM(ip IS ?), 0) AS mine, COUNT(*) AS total FROM admin_log WHERE action = 'login_failed' AND created_at > ?`,
    args: [ip, since]
  });
  const mine = Number(r.rows[0]?.mine ?? 0), total = Number(r.rows[0]?.total ?? 0);
  if (mine >= MAX_FAILS_PER_IP) return `Too many attempts. Try again in ${WINDOW_MIN} minutes.`;
  if (total >= MAX_FAILS_TOTAL) return 'Sign-in is paused for a few minutes after too many failed attempts.';
  return null;
}

/** Checks the password (and code), then starts a session. Returns an error message, or null when signed in. */
export async function adminSignIn(password: string, code: string): Promise<string | null> {
  const pw = process.env.ADMIN_PASSWORD;
  if (!pw) return 'Set ADMIN_PASSWORD in your environment variables first.';
  const { ip, ua } = await client();
  const stop = await blocked(ip);
  if (stop) { await logAdmin('login_blocked'); return stop; }
  await sleep(250 + Math.random() * 250); // slow down guessing; jitter hides timing
  const secret = process.env.ADMIN_TOTP_SECRET;
  const passOk = safeEqual(password, pw);
  const codeOk = !secret || checkCode(secret, code);
  if (!passOk || !codeOk) {
    await logAdmin('login_failed', !passOk ? 'wrong password' : 'wrong code');
    return secret ? 'That password or code isn’t right.' : 'That password isn’t right.';
  }
  const token = randomBytes(32).toString('base64url');
  const expires = new Date(Date.now() + SESSION_DAYS * 864e5);
  await db().execute({ sql: 'INSERT INTO admin_sessions (token_hash, ip, ua, expires) VALUES (?, ?, ?, ?)', args: [sha(token), ip, ua, sqlTime(expires)] });
  await db().execute(`DELETE FROM admin_sessions WHERE expires < datetime('now') OR last_seen < datetime('now', '-${IDLE_HOURS} hours')`);
  (await cookies()).set(ADMIN_COOKIE, token, { httpOnly: true, secure: PROD, sameSite: 'strict', path: '/', expires });
  await logAdmin('login', secret ? 'password and code' : 'password');
  return null;
}

/** The current admin session's id, or null. Checked once per request. */
export const adminSession = cache(async (): Promise<number | null> => {
  const t = (await cookies()).get(ADMIN_COOKIE)?.value;
  if (!t || !process.env.ADMIN_PASSWORD) return null;
  try {
    const r = await db().execute({
      sql: `SELECT id, last_seen < datetime('now', '-5 minutes') AS stale FROM admin_sessions
            WHERE token_hash = ? AND expires > datetime('now') AND last_seen > datetime('now', '-${IDLE_HOURS} hours')`,
      args: [sha(t)]
    });
    const row = r.rows[0];
    if (!row) return null;
    if (Number(row.stale)) await db().execute({ sql: `UPDATE admin_sessions SET last_seen = datetime('now') WHERE id = ?`, args: [row.id] });
    return Number(row.id);
  } catch { return null; }
});

export async function isAdmin(): Promise<boolean> {
  return (await adminSession()) != null;
}
/** Use at the top of every admin page and server action. */
export async function requireAdmin(): Promise<number> {
  const id = await adminSession();
  if (id == null) redirect('/admin/login');
  return id;
}

export async function adminSignOut() {
  const c = await cookies();
  const t = c.get(ADMIN_COOKIE)?.value;
  if (t) await db().execute({ sql: 'DELETE FROM admin_sessions WHERE token_hash = ?', args: [sha(t)] });
  c.set(ADMIN_COOKIE, '', { httpOnly: true, secure: PROD, sameSite: 'strict', path: '/', maxAge: 0 });
  await logAdmin('logout');
}

/* ---------- managing sessions ---------- */
export type AdminSessionRow = { id: number; ip: string | null; ua: string; createdAt: string; lastSeen: string; expires: string; current: boolean };
export async function listAdminSessions(): Promise<AdminSessionRow[]> {
  const me = await adminSession();
  const r = await db().execute(`SELECT * FROM admin_sessions WHERE expires > datetime('now') AND last_seen > datetime('now', '-${IDLE_HOURS} hours') ORDER BY last_seen DESC`);
  return r.rows.map(x => ({ id: Number(x.id), ip: (x.ip as string) ?? null, ua: String(x.ua ?? ''), createdAt: String(x.created_at), lastSeen: String(x.last_seen), expires: String(x.expires), current: Number(x.id) === me }));
}
export async function revokeAdminSession(id: number) {
  await db().execute({ sql: 'DELETE FROM admin_sessions WHERE id = ?', args: [id] });
}
export async function revokeOtherAdminSessions(): Promise<number> {
  const me = await adminSession();
  const r = await db().execute({ sql: 'DELETE FROM admin_sessions WHERE id != ?', args: [me ?? -1] });
  return r.rowsAffected;
}
export type AdminLogRow = { id: number; action: string; detail: string | null; ip: string | null; ua: string; at: string };
export async function adminLog(opts: { signIns?: boolean; limit?: number } = {}): Promise<AdminLogRow[]> {
  const r = await db().execute({
    sql: `SELECT * FROM admin_log ${opts.signIns ? `WHERE action LIKE 'login%' OR action = 'logout'` : ''} ORDER BY id DESC LIMIT ?`,
    args: [opts.limit ?? 100]
  });
  return r.rows.map(x => ({ id: Number(x.id), action: String(x.action), detail: (x.detail as string) ?? null, ip: (x.ip as string) ?? null, ua: String(x.ua ?? ''), at: String(x.created_at) }));
}

/** Clinic sign-in throttle: 5 wrong tries from one IP address, or 8 for one email, pause sign-in for 15 minutes. */
export async function clinicSignInBlocked(email: string): Promise<boolean> {
  const { ip } = await client();
  const since = sqlTime(new Date(Date.now() - WINDOW_MIN * 60000));
  const r = await db().execute({
    sql: `SELECT COALESCE(SUM(ip IS ?), 0) AS mine, COALESCE(SUM(detail = ?), 0) AS acct FROM admin_log WHERE action = 'clinic_login_failed' AND created_at > ?`,
    args: [ip, email, since]
  });
  const x = r.rows[0] ?? {};
  return Number(x.mine ?? 0) >= 5 || Number(x.acct ?? 0) >= 8;
}
