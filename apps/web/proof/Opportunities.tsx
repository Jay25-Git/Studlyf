import React, { useMemo, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { JobsBoard } from './Jobs';
import { allDiscounts, allSchemes, allScholarships, discountCategories, schemeCategories, scholarshipCategories } from '../data/perks';
import './proof.css';

/* ═══════════════ /opportunities (+ /scholarships, /student-discounts, /student-schemes) ═══════════════
   One page, four tabs, each with its own URL. Hackathons live under /h, not here. */

type Tab = { key: string; to: string; label: string; count?: number };
const TABS: Tab[] = [
  { key: 'jobs', to: '/opportunities', label: 'Jobs & internships' },
  { key: 'scholarships', to: '/scholarships', label: 'Scholarships', count: allScholarships.length },
  { key: 'discounts', to: '/student-discounts', label: 'Student discounts', count: allDiscounts.length },
  { key: 'schemes', to: '/student-schemes', label: 'Schemes', count: allSchemes.length },
];

const HERO: Record<string, { title: React.ReactNode; lede: string }> = {
  jobs: { title: <>Jobs that read<br /><span className="r-proof">receipts.</span></>, lede: 'Internships and roles from hiring teams on STUDLYF. Apply once; your builder score, stack and proof card go with every application.' },
  scholarships: { title: <>Money for<br /><span className="r-proof">school.</span></>, lede: 'Scholarships in India and abroad, with who can apply and what you get, in one line each. Apply on the provider’s own site.' },
  discounts: { title: <>Tools at<br /><span className="r-proof">student prices.</span></>, lede: 'Software, cloud credits and AI tools that are free or cheap with a student email. Claim them on the brand’s own site.' },
  schemes: { title: <>Schemes worth<br /><span className="r-proof">knowing.</span></>, lede: 'Government and private programs: scholarships, internships, skill programs and startup funding for students.' },
};

/* Bookmarks live in this browser only (localStorage can throw in some contexts) */
function useBookmarks(key: string) {
  const storageKey = `studlyf_saved_${key}`;
  const [saved, setSaved] = useState<number[]>(() => {
    try { return JSON.parse(localStorage.getItem(storageKey) || '[]'); } catch { return []; }
  });
  const toggle = (id: number) => setSaved((cur) => {
    const next = cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id];
    try { localStorage.setItem(storageKey, JSON.stringify(next)); } catch { /* private mode */ }
    return next;
  });
  return { saved, toggle };
}

function host(url: string) {
  try { return new URL(url).hostname.replace(/^www\./, ''); } catch { return url; }
}

type Perk = { id: number; categoryId: string; title: string; provider: string; badge?: string; what: string; benefit: string; eligibility: string; extra?: string; link: string };

function toPerks(kind: string): Perk[] {
  if (kind === 'discounts') {
    return allDiscounts.map((d) => ({ id: d.id, categoryId: d.categoryId, title: d.brand, provider: host(d.link), badge: d.discount, what: d.benefit,
      benefit: d.benefit, eligibility: d.eligibility, extra: d.verification ? `Verify with: ${d.verification}` : undefined, link: d.link }));
  }
  const rows = kind === 'scholarships' ? allScholarships : allSchemes;
  return rows.map((r) => ({ id: r.id, categoryId: r.categoryId, title: r.name, provider: r.provider, what: r.explanation, benefit: r.benefit,
    eligibility: r.eligibility, link: r.link }));
}

function PerkList({ kind }: { kind: 'scholarships' | 'discounts' | 'schemes' }) {
  const perks = useMemo(() => toPerks(kind), [kind]);
  const cats = kind === 'scholarships' ? scholarshipCategories : kind === 'discounts' ? discountCategories : schemeCategories;
  const { saved, toggle } = useBookmarks(kind);
  const [q, setQ] = useState('');
  const [cat, setCat] = useState('all');

  const shown = perks.filter((p) => {
    const t = q.trim().toLowerCase();
    const inCat = cat === 'all' || (cat === 'saved' ? saved.includes(p.id) : p.categoryId === cat);
    return inCat && (!t || `${p.title} ${p.provider} ${p.what} ${p.eligibility} ${p.benefit}`.toLowerCase().includes(t));
  });

  return (
    <>
      <div className="r-toolbar">
        <input className="r-search" type="search" placeholder={`Search ${kind === 'discounts' ? 'brands and tools' : 'by name, provider or eligibility'}`} value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search" />
        <div className="r-seg flex-wrap" role="group" aria-label="Category">
          <button type="button" aria-pressed={cat === 'all'} onClick={() => setCat('all')}>All</button>
          {cats.map((c) => <button key={c.id} type="button" aria-pressed={cat === c.id} onClick={() => setCat(c.id)}>{c.label}</button>)}
          <button type="button" aria-pressed={cat === 'saved'} onClick={() => setCat('saved')}>Saved{saved.length ? ` (${saved.length})` : ''}</button>
        </div>
      </div>
      <p className="r-mono mb-4 text-[13px] text-[#4A4741]">{shown.length} of {perks.length}</p>
      {shown.length ? (
        <ul className="op-grid list-none p-0">
          {shown.map((p) => (
            <li key={p.id} className="op-card">
              <div className="op-top">
                <div className="min-w-0">
                  <p className="op-provider">{p.provider}</p>
                  <h3>{p.title}</h3>
                </div>
                {p.badge ? <span className="op-stamp">{p.badge}</span> : null}
              </div>
              {kind !== 'discounts' ? <p className="op-what">{p.what}</p> : null}
              <dl className="op-lines">
                <div><dt>You get</dt><dd className="op-benefit">{p.benefit}</dd></div>
                <div><dt>Who can apply</dt><dd>{p.eligibility}</dd></div>
                {p.extra ? <div><dt>Proof needed</dt><dd>{p.extra.replace('Verify with: ', '')}</dd></div> : null}
              </dl>
              <div className="op-actions">
                <a className="r-btn sm proof" href={p.link} target="_blank" rel="noopener noreferrer">{kind === 'discounts' ? 'Claim' : 'Apply'} on {host(p.link)} ↗</a>
                <button type="button" className={`op-save ${saved.includes(p.id) ? 'on' : ''}`} aria-pressed={saved.includes(p.id)} onClick={() => toggle(p.id)}>
                  {saved.includes(p.id) ? '★ Saved' : '☆ Save'}
                </button>
              </div>
            </li>
          ))}
        </ul>
      ) : <div className="r-empty">{cat === 'saved' ? 'Nothing saved yet. Tap ☆ Save on anything worth coming back to.' : 'Nothing matches. Try another word or category.'}</div>}
      <p className="mt-8 text-[13.5px] text-[#4A4741]">Amounts and rules change: always check the provider’s page before you apply. Spotted something out of date? Tell us at support@studlyf.com.</p>
    </>
  );
}

export function OpportunitiesPage() {
  const { pathname } = useLocation();
  const tab = TABS.find((t) => t.to === pathname) || TABS[0];
  const hero = HERO[tab.key];
  return (
    <div className="r-under-bar">
      <div className="r-wrap px-5 pb-20">
        <section className="pt-10 lg:pt-14">
          <p className="r-eyebrow">Opportunities</p>
          <h1 className="r-display mt-4 text-[clamp(2.6rem,7vw,5.2rem)]">{hero.title}</h1>
          <p className="r-lede mt-5 max-w-[46rem]">{hero.lede}</p>
          {tab.key === 'jobs' ? <p className="mt-4 text-[15px]">Looking for hackathons? They live in <Link className="font-bold underline" to="/h">Hackathons</Link>.</p> : null}
        </section>
        <nav className="op-tabs" aria-label="Opportunity types">
          {TABS.map((t) => (
            <Link key={t.key} to={t.to} className={t.key === tab.key ? 'on' : ''} aria-current={t.key === tab.key ? 'page' : undefined}>
              {t.label}{t.count ? <small>{t.count}</small> : null}
            </Link>
          ))}
        </nav>
        {tab.key === 'jobs' ? <JobsBoard /> : <PerkList key={tab.key} kind={tab.key as any} />}
      </div>
    </div>
  );
}
