import { redirect } from 'next/navigation';
import { isAdmin } from '@/lib/auth';
import { Shell } from '@/components/Dash';
import { adminNav } from '../../nav';
import { logout } from '../../actions';
import { createSponsor } from '../actions';
import SponsorForm from '../SponsorForm';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'New sponsor', robots: { index: false } };

export default async function NewSponsor({ searchParams }: { searchParams: Promise<{ msg?: string }> }) {
  if (!(await isAdmin())) redirect('/admin/login');
  const { msg } = await searchParams;
  return (
    <Shell who="Admin" nav={await adminNav()} current="/admin/sponsors" signOut={logout}>
      <h1>New sponsor</h1>
      <p className="where">Set the price and budget you’ve agreed with the clinic. You’ll link its listing and invite its staff next.</p>
      {msg && <p className="err" role="alert">{msg}</p>}
      <SponsorForm action={createSponsor} submit="Create sponsor" />
    </Shell>
  );
}
