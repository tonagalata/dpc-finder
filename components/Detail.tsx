'use client';
import Link from 'next/link';
import { directionsUrl, money, notPosted, telHref, tierFor, tierLabel, type Enriched } from '@/lib/format';
import { Icon, type IconName } from './Icon';
import { Tags } from './bits';
import { TrackedLink, type LeadKindChoice } from './Lead';
import Extras from './Extras';
import GoogleReviews from './GoogleReviews';

type Props = {
  p: Enriched; age: number; label: string; comparing: boolean;
  onClose: () => void; onCompare: () => void; onSubmit: (kind: 'update' | 'report') => void; onShare: () => void; onLead: (kind: LeadKindChoice) => void;
};

export default function Detail({ p, age, label, comparing, onClose, onCompare, onSubmit, onShare, onLead }: Props) {
  const num = typeof p.f === 'number';
  const t = tierFor(p, age);
  const join = p.start || 0, yearFee = num ? (p.f as number) * 12 : 0, total = join + yearFee;
  const kv: [IconName, string, string][] = ([
    ['clock', 'Hours', p.hours], ['chat', 'Reach your doctor', p.talk], ['tag', 'Discounted for members', p.disc],
    ['user', 'Doctor', p.doc + (p.since ? `, practicing here since ${p.since}` : '')], ['user', 'Ages seen', p.ages],
    ['plus', 'Other fees', p.other], ['user', 'Family pricing', p.family], ['dir', 'Address', p.addr]
  ] as [IconName, string, string][]).filter(r => !notPosted(r[2]) && !/^Not posted,/.test(r[2]));

  return (
    <>
      <div className="dhead">
        <button className="back" type="button" onClick={onClose} autoFocus><Icon name="back" />All results</button>
        <div className="dacts">
          <button className="iconbtn" type="button" onClick={onShare} aria-label="Copy link to this practice"><Icon name="share" /></button>
          <button className="iconbtn" type="button" onClick={onClose} aria-label="Close"><Icon name="x" /></button>
        </div>
      </div>
      <div className="dbody">
        <h2>{p.name}</h2>
        <div className="where">{p.city}, {p.d == null ? 'virtual care' : `${p.d.toFixed(1)} mi from ${label}`}</div>
        <Tags p={p} />
        {p.status === 'unverified' && !p.verified && (p.listing === 'basic'
          ? <div className="alert"><b>New listing.</b> We found this practice in public records and haven’t checked its prices or details yet. Call to confirm it offers direct primary care. <button className="linkbtn" type="button" onClick={() => onSubmit('update')}>Run this practice? Add your details.</button></div>
          : <div className="alert"><b>Check it’s still open.</b> {p.statusNote}</div>)}
        {num ? (
          <div className="hero">
            <div className="big"><b>${p.f}</b><span>a month at age {age}</span></div>
            <div className="bar" role="img" aria-label={`First year ${money(total)}: joining fee ${money(join)} plus ${money(yearFee)} in monthly fees`}>
              {join > 0 && <i className="join" style={{ flex: join }} />}<i style={{ flex: yearFee }} />
            </div>
            <div className="legend">
              <span><span className="dot join" />Joining <b>{p.start == null ? 'not posted' : join ? money(join) : '$0'}</b></span>
              <span><span className="dot" />12 months <b>{money(yearFee)}</b></span>
              <span>First year <b>{money(total)}{p.start == null ? '+' : ''}</b></span>
            </div>
          </div>
        ) : (
          <div className="hero"><div className="big"><b style={{ fontSize: 28 }}>{p.f === 'na' ? 'Doesn’t see your age' : 'Call for price'}</b></div>
            <p>{p.f === 'na' ? 'This practice’s posted prices don’t include your age group. Call to ask.' : 'This practice doesn’t post its fees. Ask about the monthly fee, any joining fee and the minimum term.'}</p></div>
        )}
        <div className="actions">
          {p.acc === false
            ? <button className="btn primary wide" type="button" onClick={() => onLead('waitlist')}><Icon name="clock" />Join the waitlist</button>
            : <>
              <button className="btn primary" type="button" onClick={() => onLead('call')}><Icon name="phone" />Free intro call</button>
              <button className="btn dark" type="button" onClick={() => onLead('info')}><Icon name="chat" />Ask a question</button>
            </>}
          {p.phone && <TrackedLink practiceId={p.id} type="call" className="btn" href={telHref(p.phone)}><Icon name="phone" />Call</TrackedLink>}
          {p.web && <TrackedLink practiceId={p.id} type="website" className="btn" href={p.web} target="_blank" rel="noopener"><Icon name="web" />Website</TrackedLink>}
          {p.lat != null && <TrackedLink practiceId={p.id} type="directions" className="btn" href={directionsUrl(p)} target="_blank" rel="noopener"><Icon name="dir" />Directions</TrackedLink>}
          <button className={`btn ${[p.phone, p.web, p.lat != null].filter(Boolean).length % 2 ? '' : 'wide'}`} type="button" onClick={onCompare} aria-pressed={comparing}>
            <Icon name={comparing ? 'check' : 'plus'} />{comparing ? 'Comparing' : 'Add to compare'}
          </button>
        </div>
        <p className="reqnote">Your request goes only to this practice. It’s free, and you don’t have to join.</p>
        <section className="sec"><h3>Monthly fee by age</h3>
          {p.tiers ? <div className="tiers">{p.tiers.map(x => <div key={x.join()} className={`tier${t === x ? ' me' : ''}`}><span>{tierLabel(x)}{t === x ? ' (you)' : ''}</span><span>${x[2]}/mo</span></div>)}</div>
            : <p className="where">Not posted.</p>}
        </section>
        <Extras p={p} />
        {p.gplace && <GoogleReviews practiceId={p.id} name={p.name} placeId={p.gplace} />}
        {kv.length > 0 && <section className="sec"><h3>Good to know</h3><div className="kv">{kv.map(([i, k, v]) => <div key={k}><Icon name={i} /><span><b>{k}</b>{v}</span></div>)}</div></section>}
        {p.note && <section className="sec"><h3>From the practice</h3><p className="where">{p.note}</p></section>}
        <section className="sec"><h3>Ask before you join</h3>
          <ul className="ask"><li>Is it month to month, or is there a minimum term?</li><li>Which labs, tests and generic drugs are included?</li><li>Can you help me find cash prices for imaging and specialists?</li><li>How fast can I get a same-day visit?</li></ul>
        </section>
        <section className="sec"><h3>Something wrong here?</h3>
          <div className="actions">
            <button className="btn" type="button" onClick={() => onSubmit('report')}><Icon name="flag" />Report outdated info</button>
            {!p.verified && <button className="btn" type="button" onClick={() => onSubmit('update')}><Icon name="user" />I run this practice</button>}
          </div>
          <p className="src">{p.verified ? `Verified by the practice ${p.verified.slice(0, 7)}. ` : ''}{p.status === 'open' && p.statusChecked ? `Confirmed open ${p.statusChecked}. ` : ''}Details from {p.src}{p.checked ? `, checked ${p.checked}` : ''}. <Link href={`/practice/${p.id}`}>Practice page</Link></p>
        </section>
      </div>
    </>
  );
}
