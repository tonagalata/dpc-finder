'use client';
import { useActionState } from 'react';
import { login } from '../actions';

export default function LoginForm({ twoStep }: { twoStep: boolean }) {
  const [err, action, pending] = useActionState(login, null);
  return (
    <form action={action} className="loginf">
      <label className="f"><span>Password</span><input name="password" type="password" autoComplete="current-password" autoFocus required /></label>
      {twoStep && (
        <label className="f"><span>6-digit code <i>from your authenticator app</i></span>
          <input name="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9 ]{6,7}" maxLength={7} required />
        </label>
      )}
      {err && <p className="err" role="alert">{err}</p>}
      <button className="btn primary" type="submit" disabled={pending}>{pending ? 'Signing in…' : 'Sign in'}</button>
    </form>
  );
}
