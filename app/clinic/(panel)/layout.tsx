import { Suspense } from 'react';
import { currentClinic } from '@/lib/clinic';
import { db } from '@/lib/db';
import { Shell, SidebarSkeleton } from '@/components/Dash';
import SideNav from '@/components/SideNav';
import { clinicNav } from '@/app/clinic/nav';
import { clinicLogout } from '@/app/clinic/actions';

export default function ClinicPanel({ children }: { children: React.ReactNode }) {
  return (
    <Shell sidebar={<Suspense fallback={<SidebarSkeleton />}><ClinicSidebar /></Suspense>}>
      {children}
    </Shell>
  );
}

async function ClinicSidebar() {
  const me = await currentClinic();
  if (!me) return null;
  const r = await db().execute({ sql: `SELECT COUNT(*) AS n FROM leads WHERE account_id = ? AND status = 'new'`, args: [me.account.id] });
  return <SideNav items={clinicNav(Number(r.rows[0]?.n ?? 0))} who={me.user.email} signOut={clinicLogout} />;
}
