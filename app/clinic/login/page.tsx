'use client';
import { useActionState } from 'react';
import { clinicLogin } from '../actions';
import { Logo } from '@/components/Icon';

export default function ClinicLogin() {
  const [err, action, pending] = useActionState(clinicLogin, null);
  return (
    <div className="page admin">
      <main className="pmain narrow">
        <div className="brand"><Logo /><span>DPC Finder for clinics</span></div>
        <h1 className="h2">Sign in</h1>
        <form action={action} className="loginf">
          <label className="f"><span>Email</span><input name="email" type="email" autoComplete="email" autoFocus required /></label>
          <label className="f"><span>Password</span><input name="password" type="password" autoComplete="current-password" required /></label>
          {err && <p className="err" role="alert">{err}</p>}
          <button className="btn primary" type="submit" disabled={pending}>{pending ? 'Signing in…' : 'Sign in'}</button>
        </form>
        <p className="where small">Forgot your password, or want your practice to appear as sponsored? Contact DPC Finder for a new sign-in link.</p>
      </main>
    </div>
  );
}
