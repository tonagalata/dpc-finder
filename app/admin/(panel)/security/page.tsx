import { adminLog, listAdminSessions, requireAdmin, twoStepOn } from '@/lib/auth';
import { revokeOthers, revokeSession } from '@/app/admin/actions';
import { ACTION_LABEL } from '@/app/admin/labels';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Security', robots: { index: false, follow: false } };

/** "Chrome on macOS" from a user-agent string; good enough to recognize your own devices. */
function device(ua: string) {
  const b = /Edg\//.test(ua) ? 'Edge' : /Firefox\//.test(ua) ? 'Firefox' : /Chrome\//.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : 'Browser';
  const os = /iPhone|iPad/.test(ua) ? 'iOS' : /Android/.test(ua) ? 'Android' : /Mac OS X/.test(ua) ? 'macOS' : /Windows/.test(ua) ? 'Windows' : /Linux/.test(ua) ? 'Linux' : 'unknown system';
  return `${b} on ${os}`;
}

export default async function Security({ searchParams }: { searchParams: Promise<{ msg?: string; all?: string }> }) {
  await requireAdmin();
  const { msg, all } = await searchParams;
  const [sessions, signIns, log] = await Promise.all([
    listAdminSessions(), adminLog({ signIns: true, limit: 30 }), adminLog({ limit: all ? 500 : 50 })
  ]);
  const pwLen = (process.env.ADMIN_PASSWORD || '').length;
  const twoStep = twoStepOn();
  const fails = signIns.filter(l => l.action !== 'login' && l.action !== 'logout').length;

  return (
    <>
      <h1>Security</h1>
      {msg && <p className="notice" role="status">{msg}</p>}

      <div className="kpis">
        <div className={`kpi${twoStep ? '' : ' warn'}`}><span>Two-step sign-in</span><b>{twoStep ? 'On' : 'Off'}</b>
          <small>{twoStep ? 'A code from your authenticator app is required.' : <>Run <code>node scripts/admin-2fa.mjs</code> to turn it on.</>}</small></div>
        <div className={`kpi${pwLen >= 16 ? '' : ' warn'}`}><span>Admin password</span><b>{pwLen >= 16 ? 'Strong' : 'Too short'}</b>
          <small>{pwLen >= 16 ? `${pwLen} characters.` : `${pwLen} characters. Use 16 or more, randomly generated.`}</small></div>
        <div className="kpi"><span>Signed-in sessions</span><b>{sessions.length}</b><small>End after 12 idle hours or 7 days</small></div>
        <div className={`kpi${fails ? ' warn' : ''}`}><span>Failed or blocked sign-ins</span><b>{fails}</b><small>in the last 30 sign-in events</small></div>
      </div>

      <section className="sec">
        <h2>Where you’re signed in</h2>
        <div className="tw"><table className="ctab">
          <thead><tr><th>Device</th><th>IP address</th><th>Signed in</th><th>Last active</th><th><span className="vh">Actions</span></th></tr></thead>
          <tbody>{sessions.map(s => (
            <tr key={s.id}>
              <td><b>{device(s.ua)}</b>{s.current && <small>This browser</small>}</td>
              <td>{s.ip ?? 'unknown'}</td><td>{s.createdAt.slice(0, 16)} UTC</td><td>{s.lastSeen.slice(0, 16)} UTC</td>
              <td><form action={revokeSession}><input type="hidden" name="id" value={s.id} /><button className="btn sm" type="submit">{s.current ? 'Sign out' : 'Sign out this session'}</button></form></td>
            </tr>))}</tbody>
        </table></div>
        {sessions.length > 1 && <form action={revokeOthers}><button className="btn dark" type="submit">Sign out everywhere else</button></form>}
      </section>

      <section className="sec">
        <h2>Recent sign-ins</h2>
        {!signIns.length ? <p className="where">None recorded yet.</p> : (
          <div className="tw"><table className="ctab">
            <thead><tr><th>When</th><th>What</th><th>IP address</th><th>Device</th></tr></thead>
            <tbody>{signIns.map(l => (
              <tr key={l.id} className={l.action === 'login_failed' || l.action === 'login_blocked' ? 'bad' : ''}>
                <td>{l.at.slice(0, 16)} UTC</td><td>{ACTION_LABEL[l.action] ?? l.action}{l.detail && <small>{l.detail}</small>}</td><td>{l.ip ?? 'unknown'}</td><td>{device(l.ua)}</td>
              </tr>))}</tbody>
          </table></div>
        )}
      </section>

      <section className="sec">
        <h2>Activity log</h2>
        <p className="where">Every change made from this dashboard.</p>
        <div className="tw"><table className="ctab">
          <thead><tr><th>When</th><th>What</th><th>Details</th><th>IP address</th></tr></thead>
          <tbody>{log.map(l => (
            <tr key={l.id}><td>{l.at.slice(0, 16)} UTC</td><td>{ACTION_LABEL[l.action] ?? l.action}</td><td className="msg">{l.detail}</td><td>{l.ip ?? ''}</td></tr>
          ))}</tbody>
        </table></div>
        {!all && log.length === 50 && <p><a href="/admin/security?all=1">Show more</a></p>}
      </section>

      <section className="sec">
        <h2>How sign-in is protected</h2>
        <ul className="ask">
          <li>Each sign-in gets its own random session. Only a hash of it is stored, and you can sign any session out above.</li>
          <li>Five wrong tries from one IP address pauses sign-in from there for 15 minutes; 30 across all addresses pauses it everywhere.</li>
          <li>The session cookie is only sent over HTTPS to dpcfinder.org, can’t be read by scripts, and isn’t sent with requests from other sites.</li>
          <li>Admin pages can’t be shown inside another site, aren’t cached and aren’t indexed by search engines.</li>
          <li>Changing <code>ADMIN_PASSWORD</code> doesn’t end existing sessions; use “Sign out everywhere else” after you change it.</li>
        </ul>
      </section>
    </>
  );
}
