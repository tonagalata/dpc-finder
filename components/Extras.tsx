import type { Practice } from '@/lib/types';
import { videoEmbed } from '@/lib/screening';

/**
 * What a verified practice adds to its own listing: photos, a video, the services it offers and its full price list.
 * `H` is the heading level, since the finder drawer and the practice page nest differently.
 */
export default function Extras({ p, H = 'h3' }: { p: Pick<Practice, 'name' | 'photos' | 'video' | 'services' | 'prices'>; H?: 'h2' | 'h3' }) {
  const video = videoEmbed(p.video);
  return <>
    {!!p.photos?.length && (
      <section className="sec"><H className="vh">Photos</H>
        <ul className="photos" aria-label={`Photos of ${p.name}`}>{p.photos.map((src, i) => (
          // eslint-disable-next-line @next/next/no-img-element
          <li key={src}><img src={src} alt={`${p.name}, photo ${i + 1}`} loading="lazy" referrerPolicy="no-referrer" /></li>))}</ul>
      </section>
    )}
    {video && (
      <section className="sec"><H>Meet the practice</H>
        <div className="video"><iframe src={video} title={`Video from ${p.name}`} loading="lazy" allow="encrypted-media; picture-in-picture; fullscreen" referrerPolicy="strict-origin-when-cross-origin" /></div>
      </section>
    )}
    {!!p.services?.length && (
      <section className="sec"><H>Included in the membership</H>
        <ul className="svc">{p.services.map(s => <li key={s}>{s}</li>)}</ul>
      </section>
    )}
    {!!p.prices?.length && (
      <section className="sec"><H>Member prices</H>
        <div className="tiers">{p.prices.map(([item, price]) => <div key={item} className="tier"><span>{item}</span><span>{price}</span></div>)}</div>
      </section>
    )}
  </>;
}
