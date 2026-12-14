'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

const ICONS: Record<string, React.ReactNode> = {
  home: <path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z" />,
  inbox: <><path d="M3 13l3-8h12l3 8v6a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z" /><path d="M3 13h5l1.5 2.5h5L16 13h5" /></>,
  review: <><path d="M9 4h6v3H9zM7 5H5v16h14V5h-2" /><path d="M8.5 13.5l2.2 2.2 4.8-4.8" /></>,
  pin: <><path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21z" /><circle cx="12" cy="9.5" r="2.5" /></>,
  star: <path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8L3.5 9.7l5.9-.9z" />,
  receipt: <><path d="M6 3h12v18l-3-2-3 2-3-2-3 2z" /><path d="M9 8h6M9 12h6" /></>,
  shield: <><path d="M12 3l8 3v6c0 4.5-3.4 8.3-8 9-4.6-.7-8-4.5-8-9V6z" /><path d="M8.8 12.2l2.2 2.2 4.2-4.4" /></>,
  sliders: <path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0M14 4v4M8 10v4M16 16v4" />
};

export type NavItem = { href: string; label: string; badge?: number; icon: string };

/** Section links. Active state comes from the URL, so it stays right as you move between pages. */
export default function SideNav({ items, who, signOut }: { items: NavItem[]; who: string; signOut: () => Promise<void> }) {
  const path = usePathname();
  const root = items[0]?.href;
  return (
    <>
      <nav className="sidenav" aria-label="Sections">
        {items.map(i => {
          const on = i.href === root ? path === root : path === i.href || path.startsWith(i.href + '/');
          return (
            <Link key={i.href} href={i.href} aria-current={on ? 'page' : undefined}>
              <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{ICONS[i.icon]}</svg>
              <span>{i.label}</span>
              {i.badge ? <span className="badge" aria-label={`${i.badge} waiting`}>{i.badge > 99 ? '99+' : i.badge}</span> : null}
            </Link>
          );
        })}
      </nav>
      <div className="sidefoot">
        <span className="who" title={who}>{who}</span>
        <form action={signOut}><button className="btn sm" type="submit">Sign out</button></form>
      </div>
    </>
  );
}
