import 'server-only';
import { createHmac, timingSafeEqual } from 'node:crypto';
import { cookies } from 'next/headers';

export const ADMIN_COOKIE = 'dpc_admin';

/** Cookie value for a signed-in admin: an HMAC of a fixed string keyed with ADMIN_PASSWORD. Changing the password signs everyone out. */
export function adminToken(): string | null {
  const pw = process.env.ADMIN_PASSWORD;
  return pw ? createHmac('sha256', pw).update('dpc-finder-admin-v1').digest('hex') : null;
}

export function safeEqual(a: string, b: string) {
  const x = Buffer.from(a), y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

export async function isAdmin(): Promise<boolean> {
  const t = adminToken();
  const c = (await cookies()).get(ADMIN_COOKIE)?.value;
  return !!t && !!c && safeEqual(c, t);
}
