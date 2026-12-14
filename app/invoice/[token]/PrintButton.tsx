'use client';
export default function PrintButton({ cls = 'btn dark' }: { cls?: string }) {
  return <button className={cls} type="button" onClick={() => window.print()}>Print or save as PDF</button>;
}
