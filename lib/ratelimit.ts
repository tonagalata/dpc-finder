/**
 * Per-visitor request counters for proxy.ts, kept in the rate_limits table.
 * Talks to Turso over plain HTTP (no client library) so it works wherever the proxy runs, edge or Node.
 * IPs are stored only as salted hashes. Any failure (slow or missing database) lets the request through:
 * rate limiting must never take the site down.
 */

export type Limit = { bucket: string; max: number; windowSec: number };
export type Result = { ok: true } | { ok: false; retryAfter: number };

const TIMEOUT_MS = 700;

async function hash(s: string) {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return Array.from(new Uint8Array(d).slice(0, 12), b => b.toString(16).padStart(2, '0')).join('');
}

const arg = (v: string | number) => (typeof v === 'number' ? { type: 'integer', value: String(Math.floor(v)) } : { type: 'text', value: v });

export async function checkLimits(ip: string, limits: Limit[]): Promise<Result> {
  const url = process.env.TURSO_DATABASE_URL, token = process.env.TURSO_AUTH_TOKEN;
  if (!url || !/^(libsql|https):\/\//.test(url) || !limits.length) return { ok: true };
  const endpoint = url.replace(/^libsql:\/\//, 'https://').replace(/\/$/, '') + '/v2/pipeline';
  const now = Math.floor(Date.now() / 1000);
  const salt = token?.slice(-16) ?? '';
  const requests: unknown[] = [];
  for (const l of limits) {
    const key = `${l.bucket}:${await hash(`${salt}|${ip}`)}`;
    requests.push({ type: 'execute', stmt: {
      sql: `INSERT INTO rate_limits (key, n, reset_at) VALUES (?, 1, ?)
            ON CONFLICT(key) DO UPDATE SET n = CASE WHEN reset_at <= ? THEN 1 ELSE n + 1 END,
                                           reset_at = CASE WHEN reset_at <= ? THEN ? ELSE reset_at END
            RETURNING n, reset_at`,
      args: [arg(key), arg(now + l.windowSec), arg(now), arg(now), arg(now + l.windowSec)]
    } });
  }
  // Now and then, sweep out counters that ended more than a day ago.
  if (Math.random() < 0.01) requests.push({ type: 'execute', stmt: { sql: 'DELETE FROM rate_limits WHERE reset_at < ?', args: [arg(now - 86400)] } });
  requests.push({ type: 'close' });

  try {
    const res = await fetch(endpoint, {
      method: 'POST', headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: JSON.stringify({ requests }), signal: AbortSignal.timeout(TIMEOUT_MS), cache: 'no-store'
    });
    if (!res.ok) return { ok: true };
    const j = await res.json() as { results?: { type: string; response?: { result?: { rows?: { value: string }[][] } } }[] };
    let retry = 0;
    limits.forEach((l, i) => {
      const row = j.results?.[i]?.response?.result?.rows?.[0];
      if (!row) return;
      const n = Number(row[0]?.value), reset = Number(row[1]?.value);
      if (n > l.max) retry = Math.max(retry, reset - now);
    });
    return retry > 0 ? { ok: false, retryAfter: Math.max(1, retry) } : { ok: true };
  } catch {
    return { ok: true };
  }
}
