'use client';
import { useActionState } from 'react';
import { login } from '../actions';
import { Logo } from '@/components/Icon';

export default function Login() {
  const [err, action, pending] = useActionState(login, null);
  return (
    <div className="page admin">
      <main className="pmain narrow">
        <div className="brand"><Logo /><span>DPC Finder admin</span></div>
        <form action={action} className="loginf">
          <label className="f"><span>Password</span><input name="password" type="password" autoComplete="current-password" autoFocus required /></label>
          {err && <p className="err" role="alert">{err}</p>}
          <button className="btn primary" type="submit" disabled={pending}>{pending ? 'Signing in…' : 'Sign in'}</button>
        </form>
      </main>
    </div>
  );
}
