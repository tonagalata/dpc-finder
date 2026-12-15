import 'server-only';
import { createHash, randomBytes, scrypt as _scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { cookies } from 'next/headers';
import { db } from './db';
import { getAccount, type Account } from './partners';

const scrypt = promisify(_scrypt) as (pw: string, salt: Buffer, len: number) => Promise<Buffer>;
export const CLINIC_COOKIE = 'dpc_clinic';
const sha = (s: string) => createHash('sha256').update(s).digest('hex');

export async function hashPassword(pw: string) {
  const salt = randomBytes(16);
  const h = await scrypt(pw, salt, 64);
  return `scrypt$${salt.toString('base64')}$${h.toString('base64')}`;
}
async function checkPassword(pw: string, stored: string | null) {
  if (!stored?.startsWith('scrypt$')) return false;
  const [, s, h] = stored.split('$');
  const got = await scrypt(pw, Buffer.from(s, 'base64'), 64), want = Buffer.from(h, 'base64');
  return got.length === want.length && timingSafeEqual(got, want);
}
export function passwordProblem(pw: string) {
  if (pw.length < 10) return 'Use at least 10 characters.';
  if (pw.length > 200) return 'That password is too long.';
  return null;
}

export type ClinicUser = { id: number; accountId: number; email: string; name: string | null; active: boolean; inviteExpires: string | null; lastLogin: string | null };

/* ---------- invites ---------- */
/** Creates (or re-issues) an invite for an email on an account. Returns the one-time token for the link. */
export async function inviteUser(accountId: number, email: string, name: string | null): Promise<{ token: string } | { error: string }> {
  const e = email.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)) return { error: 'Enter a valid email address.' };
  const token = randomBytes(24).toString('base64url');
  const expires = new Date(Date.now() + 14 * 864e5).toISOString().replace('T', ' ').slice(0, 19);
  const ex = await db().execute({ sql: 'SELECT id, account_id FROM users WHERE email = ?', args: [e] });
  if (ex.rows[0] && Number(ex.rows[0].account_id) !== accountId) return { error: 'That email already belongs to another partner account.' };
  if (ex.rows[0]) await db().execute({ sql: 'UPDATE users SET invite_hash = ?, invite_expires = ?, name = COALESCE(?, name) WHERE id = ?', args: [sha(token), expires, name, ex.rows[0].id] });
  else await db().execute({ sql: 'INSERT INTO users (account_id, email, name, invite_hash, invite_expires) VALUES (?, ?, ?, ?, ?)', args: [accountId, e, name, sha(token), expires] });
  return { token };
}
export async function inviteFor(token: string): Promise<{ email: string; account: string } | null> {
  const r = await db().execute({ sql: `SELECT u.email, a.name FROM users u JOIN accounts a ON a.id = u.account_id WHERE u.invite_hash = ? AND u.invite_expires > datetime('now')`, args: [sha(token)] });
  return r.rows[0] ? { email: String(r.rows[0].email), account: String(r.rows[0].name) } : null;
}
export async function acceptInvite(token: string, password: string): Promise<string | null> {
  const r = await db().execute({ sql: `SELECT id FROM users WHERE invite_hash = ? AND invite_expires > datetime('now')`, args: [sha(token)] });
  if (!r.rows[0]) return 'This invite link has expired or was already used. Ask for a new one.';
  const id = Number(r.rows[0].id);
  await db().execute({ sql: 'UPDATE users SET password_hash = ?, invite_hash = NULL, invite_expires = NULL WHERE id = ?', args: [await hashPassword(password), id] });
  await db().execute({ sql: 'DELETE FROM sessions WHERE user_id = ?', args: [id] });
  await startSession(id);
  return null;
}
export async function listUsers(accountId: number): Promise<ClinicUser[]> {
  const r = await db().execute({ sql: 'SELECT * FROM users WHERE account_id = ? ORDER BY email', args: [accountId] });
  return r.rows.map(x => ({ id: Number(x.id), accountId, email: String(x.email), name: (x.name as string) ?? null, active: !!x.password_hash, inviteExpires: (x.invite_expires as string) ?? null, lastLogin: (x.last_login as string) ?? null }));
}
export async function removeUser(accountId: number, userId: number) {
  await db().batch([
    { sql: 'DELETE FROM sessions WHERE user_id = ?', args: [userId] },
    { sql: 'DELETE FROM users WHERE id = ? AND account_id = ?', args: [userId, accountId] }
  ], 'write');
}

/* ---------- sessions ---------- */
async function startSession(userId: number) {
  const token = randomBytes(32).toString('base64url');
  const expires = new Date(Date.now() + 30 * 864e5);
  await db().execute({ sql: 'INSERT INTO sessions (token_hash, user_id, expires) VALUES (?, ?, ?)', args: [sha(token), userId, expires.toISOString().replace('T', ' ').slice(0, 19)] });
  await db().execute({ sql: `UPDATE users SET last_login = datetime('now') WHERE id = ?`, args: [userId] });
  (await cookies()).set(CLINIC_COOKIE, token, { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax', path: '/', expires });
}
export async function signIn(email: string, password: string): Promise<string | null> {
  const r = await db().execute({ sql: 'SELECT id, password_hash FROM users WHERE email = ?', args: [email.trim().toLowerCase()] });
  const ok = r.rows[0] ? await checkPassword(password, (r.rows[0].password_hash as string) ?? null) : (await hashPassword(password), false);
  if (!ok) return 'That email and password don’t match.';
  await startSession(Number(r.rows[0].id));
  return null;
}
export async function signOut() {
  const c = await cookies(); const t = c.get(CLINIC_COOKIE)?.value;
  if (t) await db().execute({ sql: 'DELETE FROM sessions WHERE token_hash = ?', args: [sha(t)] });
  c.delete(CLINIC_COOKIE);
}
/** The signed-in clinic user and their account, or null. */
export async function currentClinic(): Promise<{ user: ClinicUser; account: Account } | null> {
  const t = (await cookies()).get(CLINIC_COOKIE)?.value; if (!t) return null;
  const r = await db().execute({ sql: `SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ? AND s.expires > datetime('now')`, args: [sha(t)] });
  const x = r.rows[0]; if (!x) return null;
  const account = await getAccount(Number(x.account_id)); if (!account) return null;
  return { user: { id: Number(x.id), accountId: account.id, email: String(x.email), name: (x.name as string) ?? null, active: true, inviteExpires: null, lastLogin: (x.last_login as string) ?? null }, account };
}
