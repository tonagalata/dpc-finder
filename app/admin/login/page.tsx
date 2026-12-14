import { redirect } from 'next/navigation';
import { Logo } from '@/components/Icon';
import { isAdmin, twoStepOn } from '@/lib/auth';
import LoginForm from './LoginForm';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Admin sign-in', robots: { index: false, follow: false } };

export default async function Login() {
  if (await isAdmin()) redirect('/admin');
  return (
    <div className="page admin">
      <main className="pmain narrow">
        <div className="brand"><Logo /><span>DPC Finder admin</span></div>
        <LoginForm twoStep={twoStepOn()} />
        <p className="small where">Five wrong tries from one place pauses sign-in for 15 minutes.</p>
      </main>
    </div>
  );
}
