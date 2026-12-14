import Link from 'next/link';

/** A boxed aside inside an article. */
export function Note({ title, children }: { title?: string; children: React.ReactNode }) {
  return <aside className="note-box">{title && <b>{title}</b>}{children}</aside>;
}

/** A row of big numbers with captions. */
export function Figures({ items }: { items: [value: string, caption: string][] }) {
  return (
    <div className="figs">
      {items.map(([v, c]) => <div key={c}><b>{v}</b><span>{c}</span></div>)}
    </div>
  );
}

/** Where a post's numbers come from. */
export function DataNote() {
  return (
    <p className="datanote">
      Figures come from the prices practices post on DPC Finder listings (December 2026). Practices change their prices, so
      treat them as a guide and check with the practice. <Link href="/find">See current prices near you</Link>.
    </p>
  );
}
