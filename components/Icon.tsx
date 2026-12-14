const P: Record<string, React.ReactNode> = {
  loc: <><circle cx="12" cy="12" r="3.2" /><path d="M12 2v3M12 19v3M2 12h3M19 12h3" /><circle cx="12" cy="12" r="7" /></>,
  phone: <path d="M5 4h3l2 5-2.5 1.5a11 11 0 0 0 6 6L15 14l5 2v3a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2" />,
  web: <><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18" /></>,
  dir: <><path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21z" /><circle cx="12" cy="9.5" r="2.5" /></>,
  x: <path d="M6 6l12 12M18 6L6 18" />,
  back: <path d="M15 5l-7 7 7 7" />,
  down: <path d="M6 9l6 6 6-6" />,
  check: <path d="M5 12.5l4.5 4.5L19 7.5" />,
  plus: <path d="M12 5v14M5 12h14" />,
  map: <path d="M9 4L3 6v14l6-2 6 2 6-2V4l-6 2-6-2zM9 4v14M15 6v14" />,
  list: <path d="M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01" />,
  chat: <path d="M4 5h16v11H9l-5 4z" />,
  tag: <><path d="M3 12V4h8l10 10-8 8z" /><circle cx="7.5" cy="8.5" r="1.3" /></>,
  clock: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>,
  user: <><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></>,
  flag: <path d="M5 21V4h11l-2 4 2 4H5" />,
  megaphone: <><path d="M3 10v4h3l8 4V6L6 10H3z" /><path d="M6 14l1.5 5h2.5l-1-4.2M17.5 9.5a3.5 3.5 0 0 1 0 5M20 7a7 7 0 0 1 0 10" /></>,
  share: <><path d="M12 3v12M7 8l5-5 5 5" /><path d="M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6" /></>
};
export type IconName = keyof typeof P;

export function Icon({ name, size, className = '' }: { name: IconName; size?: 'sm'; className?: string }) {
  return <svg className={`ic ${size || ''} ${className}`} viewBox="0 0 24 24" aria-hidden="true">{P[name]}</svg>;
}

/**
 * The wordmark: “DP[C] Finder”, where the C is the lens from the mark. Screen readers hear “DPC Finder”.
 * Inherits color and size from its parent's font.
 */
export function Wordmark({ suffix }: { suffix?: string }) {
  return (
    <span className="wm">
      <span className="vh">DPC Finder{suffix ? ` ${suffix}` : ''}</span>
      <span className="wm-t" aria-hidden="true">DP<svg className="wm-c" viewBox="0 0 48 48"><path className="wm-ring" d="M31.29 13.64A12.5 12.5 0 1 0 30.84 30.84L40.38 40.38" /><rect className="wm-x" x="20.1" y="16.8" width="3.8" height="10.4" rx=".8" /><rect className="wm-x" x="16.8" y="20.1" width="10.4" height="3.8" rx=".8" /></svg>Finder{suffix && <span className="wm-sfx">{suffix}</span>}</span>
    </span>
  );
}

/** The DPC Finder mark: the “C” of DPC as a magnifying glass, with a medical cross in the lens. */
export function Logo() {
  return (
    <svg className="logo" viewBox="-7 -7 64 64" aria-hidden="true">
      <rect className="logo-t" x="-7" y="-7" width="64" height="64" rx="14.4" />
      <path className="logo-c" d="M31.29 13.64A12.5 12.5 0 1 0 30.84 30.84L40.38 40.38" />
      <rect className="logo-x" x="20.1" y="16.8" width="3.8" height="10.4" rx=".8" />
      <rect className="logo-x" x="16.8" y="20.1" width="10.4" height="3.8" rx=".8" />
    </svg>
  );
}
