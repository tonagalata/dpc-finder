import Link from 'next/link';
import { Icon, Wordmark } from './Icon';

/** Header for the content pages (home, guides, practice pages). The finder has its own. */
export function SiteHeader({ current }: { current?: 'find' | 'blog' | 'practices' | 'employers' }) {
  return (
    <header className="shead">
      <Link className="brand" href="/" title="DPC Finder home"><Wordmark /></Link>
      <nav className="snav" aria-label="Main">
        <Link href="/find" aria-current={current === 'find' ? 'page' : undefined}>Find a practice</Link>
        <Link href="/blog" aria-current={current === 'blog' ? 'page' : undefined}>Guides</Link>
        <Link href="/employers" aria-current={current === 'employers' ? 'page' : undefined}>For employers</Link>
        <Link href="/#practices" aria-current={current === 'practices' ? 'page' : undefined}>For practices</Link>
      </nav>
      <Link className="btn primary sm" href="/find">Search near me</Link>
    </header>
  );
}

/**
 * ZIP + age search. A plain GET form to /find, so it works before any JavaScript loads;
 * the finder reads ?zip= and ?age= and starts the search.
 */
export function ZipSearch({ id = 'zip', big = false }: { id?: string; big?: boolean }) {
  return (
    <form className={`zipsearch${big ? ' big' : ''}`} action="/find" method="get" role="search">
      <label className="fld" htmlFor={`${id}-zip`}><span>ZIP code</span>
        <input id={`${id}-zip`} name="zip" inputMode="numeric" pattern="[0-9]{5}" maxLength={5} placeholder="e.g. 27713" autoComplete="postal-code" required />
      </label>
      <label className="fld age" htmlFor={`${id}-age`}><span>Your age</span>
        <input id={`${id}-age`} name="age" type="number" inputMode="numeric" min={0} max={110} placeholder="40" />
      </label>
      <button className="btn primary" type="submit"><Icon name="loc" />Show prices</button>
    </form>
  );
}

export function SiteFooter() {
  return (
    <footer className="sfoot">
      <div className="sfoot-in">
        <div>
          <Link className="brand" href="/"><Wordmark /></Link>
          <p>An independent directory of direct primary care practices. Listing a practice is free, and no practice can pay to be ranked higher.</p>
        </div>
        <nav aria-label="Patients"><h2>Patients</h2>
          <Link href="/find">Find a practice</Link>
          <Link href="/direct-primary-care">Browse by state</Link>
          <Link href="/blog/what-is-direct-primary-care">What is DPC?</Link>
          <Link href="/blog/direct-primary-care-cost">What it costs</Link>
          <Link href="/blog/direct-primary-care-and-health-insurance">DPC and insurance</Link>
        </nav>
        <nav aria-label="Practices and employers"><h2>Practices and employers</h2>
          <Link href="/find?for=practices">Add or update a listing</Link>
          <Link href="/find?for=practices">Become a partner</Link>
          <Link href="/employers">DPC for your employees</Link>
          <Link href="/clinic/login">Partner sign-in</Link>
        </nav>
      </div>
      <p className="sfoot-fine"><strong>DPC isn’t insurance.</strong> It covers primary care only, not the ER, hospital stays, surgery, specialists or most imaging. Most members pair it with an insurance plan. Prices change; confirm with the practice before you join. <Link href="/terms">Terms of use</Link></p>
    </footer>
  );
}
