import { Suspense } from 'react';
import { isAdmin } from '@/lib/auth';
import { Shell, SidebarSkeleton } from '@/components/Dash';
import SideNav from '@/components/SideNav';
import { adminNav } from '@/app/admin/nav';
import { logout } from '@/app/admin/actions';

// The frame stays put while pages load; each page still checks the session itself.
export default function AdminPanel({ children }: { children: React.ReactNode }) {
  return (
    <Shell sidebar={<Suspense fallback={<SidebarSkeleton />}><AdminSidebar /></Suspense>}>
      {children}
    </Shell>
  );
}

async function AdminSidebar() {
  if (!(await isAdmin())) return null;
  return <SideNav items={await adminNav()} who="Admin" signOut={logout} />;
}
