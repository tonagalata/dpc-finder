import { inviteFor } from '@/lib/clinic';
import { Logo } from '@/components/Icon';
import SetPassword from './SetPassword';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Set up your account', robots: { index: false } };

export default async function Invite({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const inv = await inviteFor(token);
  return (
    <div className="page admin">
      <main className="pmain narrow">
        <div className="brand"><Logo /><span>DPC Finder for clinics</span></div>
        {inv ? <>
          <h1 className="h2">Set up your account</h1>
          <p className="where">You’re joining <b>{inv.account}</b> as {inv.email}. Choose a password to see your sponsored listing’s clicks and patient requests.</p>
          <SetPassword token={token} />
        </> : <>
          <h1 className="h2">This link has expired</h1>
          <p className="where">Invite links work once and last 14 days. Ask DPC Finder for a new one, or <a href="/clinic/login">sign in</a> if you’ve already set a password.</p>
        </>}
      </main>
    </div>
  );
}
