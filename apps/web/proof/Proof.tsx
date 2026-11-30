import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useAuth } from '../AuthContext';
import { api } from '../hack/api';
import { Item } from '../components/receipt';
import { CardSnapshot, ProofCard, cardUrl } from './ProofCard';
import './proof.css';

/* ═══════════════ /proof — a builder's linked accounts, score and card ═══════════════ */

type Site = 'github' | 'leetcode' | 'codeforces';
type Account = { handle?: string | null; verified: boolean; code?: string | null; stats?: any; fetched_at?: string | null; error?: string | null };
type ProofResponse = {
  accounts: Record<Site, Account> & { linkedin: { url?: string | null } };
  score: any;
  card?: { card_id: string; issued_at: string } | null;
};

const SITES: { key: Site; label: string; placeholder: string; where: string; how: string }[] = [
  { key: 'github', label: 'GitHub', placeholder: 'github.com/your-handle', where: 'your GitHub bio',
    how: 'GitHub → Your profile → Edit profile → Bio. Paste the code, save, then check.' },
  { key: 'leetcode', label: 'LeetCode', placeholder: 'leetcode.com/u/your-handle', where: 'your LeetCode Summary',
    how: 'LeetCode → Profile → Edit profile → Summary. Paste the code, save, then check.' },
  { key: 'codeforces', label: 'Codeforces', placeholder: 'codeforces.com/profile/handle', where: 'your Codeforces first or last name',
    how: 'Codeforces → Settings → Social → First name. Paste the code, save, then check.' },
];

function ago(iso?: string | null) {
  if (!iso) return '';
  const m = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (m < 1) return 'just now';
  if (m < 60) return `${m} min ago`;
  if (m < 48 * 60) return `${Math.round(m / 60)} h ago`;
  return `${Math.round(m / 1440)} days ago`;
}

function Stat({ n, label }: { n: React.ReactNode; label: string }) {
  return <div className="pf-stat"><b>{n ?? 0}</b><span>{label}</span></div>;
}

function SiteStats({ site, s }: { site: Site; s: any }) {
  if (!s) return null;
  if (site === 'github') {
    return (
      <div className="mt-4 grid gap-3">
        <div className="pf-stats">
          <Stat n={s.commits} label="commits" />
          <Stat n={s.prs_total} label="PRs opened" />
          <Stat n={s.prs_merged} label="PRs merged" />
          <Stat n={s.prs_merged_external} label="merged upstream" />
          <Stat n={s.original_repos} label="active repos" />
          <Stat n={s.stars} label="stars" />
          <Stat n={s.active_weeks_90d} label="active weeks / 90d" />
        </div>
        {s.languages?.length ? (
          <div>
            <p className="r-mono text-[12px] uppercase tracking-widest text-[#4A4741]">Languages</p>
            <div className="mt-2 flex h-3 overflow-hidden rounded-full border border-[#141414]">
              {s.languages.map((l: any, i: number) => (
                <i key={l.name} title={`${l.name} ${l.share}%`} style={{ width: `${l.share}%`, background: ['#157A45', '#141414', '#FFE24D', '#BFE0FF', '#FFC9DA', '#FFD3A8', '#DCD2FF', '#B8F0C8'][i % 8] }} />
              ))}
            </div>
            <p className="mt-1 text-[13px] text-[#4A4741]">{s.languages.map((l: any) => `${l.name} ${l.share}%`).join(' · ')}</p>
          </div>
        ) : null}
      </div>
    );
  }
  if (site === 'leetcode') {
    return (
      <div className="pf-stats mt-4">
        <Stat n={s.solved_total} label="solved" />
        <Stat n={s.solved_easy} label="easy" />
        <Stat n={s.solved_medium} label="medium" />
        <Stat n={s.solved_hard} label="hard" />
        <Stat n={s.contest_rating || '—'} label="contest rating" />
        <Stat n={s.contests} label="contests" />
      </div>
    );
  }
  return (
    <div className="pf-stats mt-4">
      <Stat n={s.rating || '—'} label="rating" />
      <Stat n={s.max_rating || '—'} label="max rating" />
      <Stat n={s.rank} label="rank" />
      <Stat n={s.contests} label="contests" />
      <Stat n={s.solved_total} label="solved" />
    </div>
  );
}

function SiteCard({ site, acc, onChange }: { site: typeof SITES[number]; acc: Account; onChange: (d: ProofResponse | any) => void }) {
  const [value, setValue] = useState(acc.handle || '');
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  useEffect(() => { setValue(acc.handle || ''); }, [acc.handle]);

  const run = async (what: string, fn: () => Promise<any>) => {
    setBusy(what); setErr(null);
    try { onChange(await fn()); } catch (e: any) { setErr(e?.message || 'Something went wrong'); } finally { setBusy(null); }
  };
  const save = (e: React.FormEvent) => { e.preventDefault(); run('save', () => api.put(`/api/v1/proof/me/accounts`, { [site.key]: value })); };

  return (
    <section className="pf-site" aria-labelledby={`pf-${site.key}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 id={`pf-${site.key}`}>{site.label}</h3>
        {acc.handle ? (acc.verified
          ? <span className="pf-badge ok">✓ Verified</span>
          : <span className="pf-badge claim">Not verified · scores 0</span>)
          : <span className="pf-badge off">Not linked</span>}
      </div>
      <form className="mt-3 flex gap-2" onSubmit={save}>
        <label className="sr-only" htmlFor={`in-${site.key}`}>{site.label} username or link</label>
        <input id={`in-${site.key}`} className="pf-input" placeholder={site.placeholder} value={value} onChange={(e) => setValue(e.target.value)} autoComplete="off" />
        <button className="r-btn sm" type="submit" disabled={!!busy || value.trim() === (acc.handle || '')}>{busy === 'save' ? 'Saving…' : 'Save'}</button>
      </form>

      {acc.handle && !acc.verified && acc.code ? (
        <div className="mt-4 rounded-xl border-2 border-dashed border-[#141414] bg-[#F6F4EE] p-4">
          <p className="text-[15px] font-bold">Prove it's yours</p>
          <p className="mt-1 text-[14px] text-[#4A4741]">Put this code in {site.where}. You can remove it after we check.</p>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <code className="pf-code">{acc.code}</code>
            <button type="button" className="r-btn sm" onClick={() => { navigator.clipboard?.writeText(acc.code || ''); setCopied(true); setTimeout(() => setCopied(false), 1500); }}>{copied ? 'Copied ✓' : 'Copy'}</button>
            <button type="button" className="r-btn sm proof" disabled={!!busy} onClick={() => run('verify', () => api.post(`/api/v1/proof/me/verify/${site.key}`))}>{busy === 'verify' ? 'Checking…' : 'Check now'}</button>
          </div>
          <p className="mt-2 text-[13px] text-[#4A4741]">{site.how}</p>
        </div>
      ) : null}

      {acc.handle ? (
        <div className="mt-3 flex flex-wrap items-center gap-3 text-[14px] text-[#4A4741]">
          <span>{acc.fetched_at ? `Updated ${ago(acc.fetched_at)}` : 'Not fetched yet'}</span>
          <button type="button" className="linkbtn underline font-bold text-[#157A45]" disabled={!!busy} onClick={() => run('refresh', () => api.post('/api/v1/proof/me/refresh', { site: site.key }))}>
            {busy === 'refresh' ? 'Fetching…' : acc.fetched_at ? 'Refresh' : 'Fetch my stats'}
          </button>
        </div>
      ) : null}
      {(err || acc.error) ? <p className="pf-err mt-2" role="alert">{err || acc.error}</p> : null}
      <SiteStats site={site.key} s={acc.stats} />
    </section>
  );
}

function LinkedInCard({ url, onChange }: { url?: string | null; onChange: (d: any) => void }) {
  const [value, setValue] = useState(url || '');
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { setValue(url || ''); }, [url]);
  return (
    <section className="pf-site">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3>LinkedIn</h3>
        <span className={`pf-badge ${url ? 'claim' : 'off'}`}>{url ? 'Self-reported link' : 'Not linked'}</span>
      </div>
      <form className="mt-3 flex gap-2" onSubmit={async (e) => {
        e.preventDefault(); setBusy(true); setErr(null);
        try { onChange(await api.put('/api/v1/proof/me/accounts', { linkedin: value })); } catch (x: any) { setErr(x.message); } finally { setBusy(false); }
      }}>
        <label className="sr-only" htmlFor="in-linkedin">LinkedIn profile link</label>
        <input id="in-linkedin" className="pf-input" placeholder="linkedin.com/in/your-name" value={value} onChange={(e) => setValue(e.target.value)} />
        <button className="r-btn sm" type="submit" disabled={busy || value.trim() === (url || '')}>{busy ? 'Saving…' : 'Save'}</button>
      </form>
      <p className="mt-2 text-[13px] text-[#4A4741]">LinkedIn has no public data we can check, so it shows on your card as a link and adds no points.</p>
      {err ? <p className="pf-err mt-2" role="alert">{err}</p> : null}
    </section>
  );
}

export function ProofPage() {
  const { user, role, loading } = useAuth() as any;
  const nav = useNavigate();
  const [data, setData] = useState<ProofResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [visible, setVisible] = useState<boolean | null>(null);
  const [issuing, setIssuing] = useState(false);

  const load = () => api.get<ProofResponse>('/api/v1/proof/me').then(setData).catch((e) => setError(e.message));
  useEffect(() => {
    if (!user) return;
    load();
    api.get('/api/v1/me/talent-visibility').then((r) => setVisible(!!r.hrDiscoverable)).catch(() => setVisible(null));
  }, [user]); // eslint-disable-line react-hooks/exhaustive-deps

  const merge = (d: any) => {
    setData((prev) => prev ? { ...prev, ...(d.accounts ? { accounts: d.accounts } : {}), ...(d.score ? { score: d.score } : {}) } : prev);
    if (!d.score) load();
  };

  if (!loading && !user) {
    return (
      <div className="r-under-bar"><div className="r-wrap px-5 py-20 text-center">
        <h1 className="r-h2">Your proof lives here.</h1>
        <p className="r-lede mx-auto mt-4">Log in to link GitHub, LeetCode and Codeforces and print your proof card.</p>
        <div className="mt-6 flex justify-center gap-3"><Link className="r-btn proof" to="/login?next=/proof">Log in</Link><Link className="r-btn" to="/signup">Join free</Link></div>
      </div></div>
    );
  }
  if (role && ['recruiter', 'institution', 'judge'].includes(role)) {
    return <div className="r-under-bar"><div className="r-wrap px-5 py-20"><h1 className="r-h2">Proof cards are for builders.</h1><p className="r-lede mt-4">This account is a {role} account.</p></div></div>;
  }

  const score = data?.score;
  const snap: CardSnapshot | null = score ? {
    name: user?.full_name || 'You', college: user?.college_name, graduation_year: user?.graduation_year,
    total: score.total, max: score.max, judged: score.judged, git_score: score.git_score, completeness: score.completeness?.score,
    summary: score.summary, stacks: score.stacks, hackathons: score.buckets.hackathons.events,
    github: data?.accounts.github.stats ? { handle: data.accounts.github.handle || undefined, ...data.accounts.github.stats } : null,
    leetcode: data?.accounts.leetcode.stats ? { handle: data.accounts.leetcode.handle || undefined, ...data.accounts.leetcode.stats } : null,
    codeforces: data?.accounts.codeforces.stats ? { handle: data.accounts.codeforces.handle || undefined, ...data.accounts.codeforces.stats } : null,
    verified: { github: !!data?.accounts.github.verified, leetcode: !!data?.accounts.leetcode.verified, codeforces: !!data?.accounts.codeforces.verified },
  } : null;

  const issue = async () => {
    setIssuing(true);
    try { const c = await api.post('/api/v1/proof/me/card'); nav(`/card/${c.card_id}`); } catch (e: any) { setError(e.message); setIssuing(false); }
  };

  return (
    <div className="r-under-bar">
      <div className="r-wrap px-5 pb-20">
        <section className="grid gap-10 pt-10 lg:grid-cols-[1.25fr_1fr] lg:items-start lg:pt-14">
          <div>
            <p className="r-eyebrow">Your proof</p>
            <h1 className="r-display mt-4 text-[clamp(2.6rem,6.5vw,5rem)]">Link it.<br /><span className="r-proof">Verify it. Print it.</span></h1>
            <p className="r-lede mt-5">Your score counts what someone checked: judged hackathon results first, then GitHub, LeetCode and Codeforces accounts you've proved are yours. Typed-in claims count for nothing.</p>
            {error ? <p className="pf-err mt-4" role="alert">{error}</p> : null}
            {score ? (
              <div className="mt-8 grid gap-4 sm:grid-cols-2">
                <div className="pf-site">
                  <p className="r-mono text-[12px] uppercase tracking-widest text-[#4A4741]">Profile</p>
                  <p className="mt-1 font-[Archivo] text-[34px] font-black leading-none">{score.completeness?.score ?? 0}%</p>
                  <div className="pf-meter mt-3"><i style={{ width: `${score.completeness?.score ?? 0}%` }} /></div>
                  <p className="mt-2 text-[14px] text-[#4A4741]">Recruiters find you once you pass 60%. <Link className="font-bold underline" to="/dashboard/profile">Edit profile</Link></p>
                </div>
                <div className="pf-site">
                  <p className="r-mono text-[12px] uppercase tracking-widest text-[#4A4741]">Visible to recruiters</p>
                  <p className="mt-1 text-[15px]">{visible ? 'On: hiring teams can find you and send an invite. They never see your email.' : 'Off: only jobs you apply to see your proof.'}</p>
                  {visible !== null ? (
                    <button type="button" className={`r-btn sm mt-3 ${visible ? '' : 'proof'}`} onClick={async () => {
                      const r = await api.put('/api/v1/me/talent-visibility', { hrDiscoverable: !visible }); setVisible(!!r.hrDiscoverable); load();
                    }}>{visible ? 'Hide me' : 'Let recruiters find me'}</button>
                  ) : null}
                </div>
              </div>
            ) : null}
          </div>
          <div className="r-receipt r-receipt-shadow" aria-label="Your score">
            <h4>Builder score</h4>
            <p className="meta">{score ? (score.judged ? 'Includes judged results' : 'Not judged yet') : 'Working it out…'}</p>
            <hr />
            {score ? score.summary.map((b: any) => <Item key={b.key} k={b.label} v={`${b.points} / ${b.max}`} ok={b.points > 0} />) : <p>…</p>}
            <hr />
            <div className="r-total"><span>Total</span><span>{score ? score.total : '…'} / 1000</span></div>
            <p className="meta mt-2">Git score {score ? score.git_score : '…'}/100</p>
            {score?.hints?.length ? (<><hr /><p className="text-[12px] uppercase tracking-widest">How to climb</p>
              <ul className="mt-1 list-none p-0">{score.hints.map((h: string) => <li key={h}>→ {h}</li>)}</ul></>) : null}
          </div>
        </section>

        <section className="mt-14" aria-labelledby="accounts-h">
          <h2 id="accounts-h" className="r-h2 text-[clamp(1.8rem,4vw,2.8rem)]">Accounts</h2>
          <div className="mt-6 grid gap-5 lg:grid-cols-2">
            {data ? SITES.map((s) => <SiteCard key={s.key} site={s} acc={data.accounts[s.key]} onChange={merge} />) : <p>Loading…</p>}
            {data ? <LinkedInCard url={data.accounts.linkedin?.url} onChange={merge} /> : null}
          </div>
        </section>

        {score?.stacks?.length ? (
          <section className="mt-14" aria-labelledby="stack-h">
            <h2 id="stack-h" className="r-h2 text-[clamp(1.8rem,4vw,2.8rem)]">Your stack</h2>
            <p className="r-lede mt-2">Worked out from your repos, solved problems and judged skills. Recruiters filter by these.</p>
            <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {score.stacks.map((s: any) => (
                <div key={s.name} className="pf-site !p-4">
                  <div className="flex items-baseline justify-between"><b className="text-[17px]">{s.name}</b><span className="r-mono text-[11px] uppercase text-[#4A4741]">{s.sources.join(' · ')}</span></div>
                  <div className="pf-meter mt-2"><i style={{ width: `${Math.max(4, s.level)}%` }} /></div>
                </div>
              ))}
            </div>
          </section>
        ) : null}

        <section className="mt-14 grid gap-8 lg:grid-cols-[1fr_auto] lg:items-start" aria-labelledby="card-h">
          <div>
            <h2 id="card-h" className="r-h2 text-[clamp(1.8rem,4vw,2.8rem)]">Your proof card</h2>
            <p className="r-lede mt-3">A receipt of your work with a number anyone can check. Issuing freezes today's numbers; issue a new one whenever you climb.</p>
            <div className="mt-6 flex flex-wrap gap-3">
              <button type="button" className="r-btn proof" onClick={issue} disabled={issuing || !score}>{issuing ? 'Printing…' : data?.card ? 'Print a fresh card' : 'Print my card'} <span className="arr">→</span></button>
              {data?.card ? <Link className="r-btn" to={`/card/${data.card.card_id}`}>Open last card ({data.card.card_id})</Link> : null}
            </div>
          </div>
          {snap ? <div className="justify-self-center"><ProofCard snap={snap} preview /></div> : null}
        </section>
      </div>
    </div>
  );
}

/* ═══════════════ /card/:id — public proof card ═══════════════ */

export function CardPage() {
  const { id = '' } = useParams();
  const [card, setCard] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [saving, setSaving] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => { api.get(`/api/v1/proof/card/${encodeURIComponent(id)}`).then(setCard).catch((e) => setError(e.message)); }, [id]);

  const download = async () => {
    if (!ref.current) return;
    setSaving(true);
    try {
      const html2canvas = (await import('html2canvas')).default;
      const canvas = await html2canvas(ref.current, { scale: 3, backgroundColor: '#F6F4EE', useCORS: true });
      const a = document.createElement('a');
      a.href = canvas.toDataURL('image/png');
      a.download = `studlyf-proof-${card.card_id}.png`;
      a.click();
    } finally { setSaving(false); }
  };
  const url = card ? cardUrl(card.card_id) : '';

  return (
    <div className="r-under-bar">
      <div className="r-wrap grid gap-10 px-5 pb-20 pt-10 lg:grid-cols-[1fr_auto] lg:items-start lg:pt-14">
        <div>
          <p className="r-eyebrow">Proof card</p>
          {error ? (
            <><h1 className="r-h2 mt-4">No card with that number.</h1><p className="r-lede mt-4">Check the code and try again: it looks like SL-AB12-CD34.</p></>
          ) : !card ? <p className="mt-4">Loading…</p> : card.revoked ? (
            <><h1 className="r-h2 mt-4"><span className="text-[#D13B29] line-through decoration-[4px]">Revoked.</span></h1><p className="r-lede mt-4">The owner withdrew card {card.card_id}. Ask them for a current one.</p></>
          ) : (
            <>
              <h1 className="r-display mt-4 text-[clamp(2.4rem,6vw,4.6rem)]">{card.snapshot.name}<br /><span className="r-proof">{card.snapshot.total} / 1000</span></h1>
              <p className="r-lede mt-5">
                Issued {new Date(card.issued_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' })}. These are the numbers on that day:
                judged results come from STUDLYF's own records; GitHub, LeetCode and Codeforces marked ✓ were proved by the owner.
              </p>
              <div className="mt-6 flex flex-wrap gap-3">
                <button type="button" className="r-btn proof" onClick={download} disabled={saving}>{saving ? 'Saving…' : 'Download PNG'}</button>
                <button type="button" className="r-btn" onClick={() => { navigator.clipboard?.writeText(url); setCopied(true); setTimeout(() => setCopied(false), 1600); }}>{copied ? 'Link copied ✓' : 'Copy link'}</button>
                <a className="r-btn ink" href={`https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(url)}`} target="_blank" rel="noreferrer">Share on LinkedIn</a>
              </div>
              <p className="mt-6 text-[15px] text-[#4A4741]">Want your own? <Link className="font-bold underline" to="/proof">Print your proof card</Link>.</p>
            </>
          )}
        </div>
        {card && !card.revoked ? <ProofCard ref={ref} snap={card.snapshot} cardId={card.card_id} issuedAt={card.issued_at} /> : null}
      </div>
    </div>
  );
}
