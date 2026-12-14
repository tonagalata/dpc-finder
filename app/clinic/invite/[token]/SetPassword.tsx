'use client';
import { useActionState } from 'react';
import { setPassword } from '../../actions';

export default function SetPassword({ token }: { token: string }) {
  const [err, action, pending] = useActionState(setPassword, null);
  return (
    <form action={action} className="loginf">
      <input type="hidden" name="token" value={token} />
      <label className="f"><span>New password</span><input name="password" type="password" autoComplete="new-password" minLength={10} required autoFocus /><small>At least 10 characters.</small></label>
      <label className="f"><span>Type it again</span><input name="again" type="password" autoComplete="new-password" required /></label>
      {err && <p className="err" role="alert">{err}</p>}
      <button className="btn primary" type="submit" disabled={pending}>{pending ? 'Saving…' : 'Set password and continue'}</button>
    </form>
  );
}
