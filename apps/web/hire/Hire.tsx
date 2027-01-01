import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, NavLink, Navigate, useLocation, useNavigate, useParams } from 'react-router-dom';
import { Briefcase, CreditCard, Inbox as InboxIcon, LogOut, Menu, Plus, Search, Settings as SettingsIcon, Users, X, ExternalLink, Mail, Star } from 'lucide-react';
import { useAuth } from '../AuthContext';
import { api } from '../hack/api';
import { LogoMark } from '../components/brand/Wordmark';
import './hire.css';

/* ═══════════════ STUDLYF Hire: shell + shared bits ═══════════════ */

export const STAGES = ['applied', 'screening', 'interview', 'offer', 'hired', 'rejected'] as const;
export type Stage = typeof STAGES[number];
export const STAGE_LABEL: Record<Stage, string> = { applied: 'Applied', screening: 'Screening', interview: 'Interview', offer: 'Offer', hired: 'Hired', rejected: 'Rejected' };
export const STAGE_COLOR: Record<Stage, string> = { applied: '#94a3b8', screening: '#60a5fa', interview: '#a78bfa', offer: '#f59e0b', hired: '#157A45', rejected: '#fca5a5' };
export const TYPE_LABEL: Record<string, string> = { full_time: 'Full-time', internship: 'Internship', part_time: 'Part-time', contract: 'Contract' };
export const PLACE_LABEL: Record<string, string> = { remote: 'Remote', hybrid: 'Hybrid', onsite: 'On-site' };

type HireMe = { org: any; pricing: any; counts: { open_jobs: number; applicants: number; new: number }; user: any };

/* The recruiter's org, credits and usage: one shared copy for the shell and every page (pages render the
   shell, so a context inside it wouldn't reach them). reload() refreshes everyone after a charge. */
let meCache: HireMe | null = null;
let meError: string | null = null;
const meListeners = new Set<() => void>();
function loadMe() {
  return api.get<HireMe>('/api/v1/hire/me')
    .then((m) => { meCache = m; meError = null; })
    .catch((e) => { meError = e.message; })
    .finally(() => meListeners.forEach((f) => f()));
}
export function useHire() {
  const [, tick] = useState(0);
  useEffect(() => {
    const f = () => tick((n) => n + 1);
    meListeners.add(f);
    if (!meCache) loadMe();
    return () => { meListeners.delete(f); };
  }, []);
  return { me: meCache, error: meError, reload: loadMe };
}

export function initials(name?: string) {
  return (name || '?').split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]?.toUpperCase()).join('');
}
export const Avatar = ({ name, src }: { name?: string; src?: string | null }) => (
  <span className="avatar">{src ? <img src={src} alt="" /> : initials(name)}</span>
);
export const Score = ({ n, max = 1000 }: { n?: number; max?: number }) => <span className="score">{n ?? 0}<small>/{max}</small></span>;
export function fmtDate(iso?: string) {
  if (!iso) return '';
  return new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
}

export function HireShell({ title, actions, children, tabs }: { title: React.ReactNode; actions?: React.ReactNode; children: React.ReactNode; tabs?: React.ReactNode }) {
  const { user, role, loading, logout } = useAuth() as any;
  const { me, error: err } = useHire();
  const [open, setOpen] = useState(false);
  const { pathname } = useLocation();
  useEffect(() => setOpen(false), [pathname]);

  if (loading) return <div className="hz"><div className="empty">Loading…</div></div>;
  if (!user) return <Navigate to={`/login?next=${encodeURIComponent(pathname)}`} replace />;
  if (!['recruiter', 'hr', 'hiring_partner', 'admin', 'super_admin'].includes(role)) {
    return (
      <div className="hz"><div className="hz-sec" style={{ textAlign: 'center' }}>
        <h1 className="hz-h2">STUDLYF Hire is for hiring teams.</h1>
        <p className="hz-sub">You're signed in with a {role || 'builder'} account. Create a separate hiring account to post jobs and search builders.</p>
        <div style={{ marginTop: 20, display: 'flex', gap: 8, justifyContent: 'center' }}><Link className="btn primary lg" to="/hire">About Hire</Link><Link className="btn lg" to="/">Back to STUDLYF</Link></div>
      </div></div>
    );
  }
  const nav: [string, string, React.ReactNode, React.ReactNode?][] = [
    ['/hire/app/jobs', 'Jobs', <Briefcase size={16} key="j" />, me?.counts.new ? <span className="count">{me.counts.new} new</span> : null],
    ['/hire/app/talent', 'Talent', <Users size={16} key="t" />],
    ['/hire/app/inbox', 'Inbox', <InboxIcon size={16} key="i" />],
    ['/hire/app/billing', 'Billing', <CreditCard size={16} key="b" />],
    ['/hire/app/settings', 'Settings', <SettingsIcon size={16} key="s" />],
  ];
  return (
    <>
      <div className="hz hz-app">
        {open ? <div className="hz-scrim" onClick={() => setOpen(false)} /> : null}
        <aside className={`hz-side ${open ? 'open' : ''}`} aria-label="Hire navigation">
          <Link to="/hire/app/jobs" className="hz-brand"><LogoMark size="26px" />STUDLYF Hire</Link>
          <div className="hz-org"><b>{me?.org.name || '…'}</b><span className="muted">{me?.org.plan === 'free' ? 'Free plan' : me?.org.plan}</span></div>
          <nav className="hz-nav" style={{ display: 'grid', gap: 2 }}>
            {nav.map(([to, label, icon, extra]) => (
              <NavLink key={to} to={to} className={({ isActive }) => (isActive ? 'on' : '')}>{icon}{label}{extra}</NavLink>
            ))}
          </nav>
          <div className="hz-side-foot">
            <Link to="/hire/app/billing" className="hz-credits"><span className="muted">Credits</span><b>{me?.org.credits ?? '…'}</b></Link>
            <div className="muted" style={{ fontSize: 12, padding: '0 4px' }}>{me ? `${me.org.usage.emails}/${me.org.usage.free_emails} free emails · ${me.org.usage.reach_outs}/${me.org.usage.free_reach_outs} reach-outs` : ''}</div>
            <button type="button" className="btn ghost sm" style={{ justifyContent: 'flex-start' }} onClick={() => { meCache = null; logout?.(); }}><LogOut size={14} /> Log out</button>
          </div>
        </aside>
        <div className="hz-main">
          <header className="hz-head">
            <h1><button type="button" className="btn ghost sm hz-mobile-top" aria-label="Menu" onClick={() => setOpen(true)}><Menu size={16} /></button>{title}</h1>
            <div style={{ display: 'flex', gap: 8 }}>{actions}</div>
          </header>
          {tabs}
          {err ? <div className="hz-body"><p className="err">{err}</p></div> : null}
          {children}
        </div>
      </div>
    </>
  );
}

/* ═══════════════ Jobs list ═══════════════ */

export function HireJobs() {
  const nav = useNavigate();
  const [jobs, setJobs] = useState<any[] | null>(null);
  const [filter, setFilter] = useState<'open' | 'all' | 'closed'>('open');
  useEffect(() => { api.get('/api/v1/hire/jobs').then((r) => setJobs(r.jobs)).catch(() => setJobs([])); }, []);
  const shown = (jobs || []).filter((j) => filter === 'all' || (filter === 'open' ? j.status === 'open' : j.status !== 'open'));
  const totals = useMemo(() => {
    const t = { applicants: 0, interview: 0, hired: 0 };
    (jobs || []).forEach((j) => { t.applicants += j.applicants; t.interview += j.stage_counts.interview; t.hired += j.stage_counts.hired; });
    return t;
  }, [jobs]);
  return (
    <HireShell title="Jobs" actions={<Link className="btn primary" to="/hire/app/jobs/new"><Plus size={15} /> New job</Link>}>
      <div className="hz-body" style={{ display: 'grid', gap: 16 }}>
        <div className="kpis">
          <div className="card kpi"><span>Open jobs</span><b>{jobs ? jobs.filter((j) => j.status === 'open').length : '…'}</b></div>
          <div className="card kpi"><span>Applicants</span><b>{jobs ? totals.applicants : '…'}</b></div>
          <div className="card kpi"><span>In interview</span><b>{jobs ? totals.interview : '…'}</b></div>
          <div className="card kpi"><span>Hired</span><b>{jobs ? totals.hired : '…'}</b></div>
        </div>
        <div className="card">
          <div className="card-h">
            <div className="chips">{(['open', 'closed', 'all'] as const).map((f) => <button key={f} type="button" className={`chip ${filter === f ? 'on' : ''}`} onClick={() => setFilter(f)}>{f[0].toUpperCase() + f.slice(1)}</button>)}</div>
          </div>
          {!jobs ? <div className="empty">Loading…</div> : !shown.length ? (
            <div className="empty"><b>{jobs.length ? 'Nothing here' : 'Post your first job'}</b>{jobs.length ? 'Try another filter.' : 'Builders apply with their score, stack and proof card attached.'}
              {!jobs.length ? <div style={{ marginTop: 14 }}><Link className="btn primary" to="/hire/app/jobs/new"><Plus size={15} /> New job</Link></div> : null}</div>
          ) : (
            <div style={{ overflowX: 'auto' }}>
              <table className="tb">
                <thead><tr><th>Job</th><th>Type</th><th>Status</th><th>Applicants</th><th>Pipeline</th><th>Posted</th></tr></thead>
                <tbody>
                  {shown.map((j) => (
                    <tr key={j.job_id} onClick={() => nav(`/hire/app/jobs/${j.job_id}`)}>
                      <td><b style={{ fontWeight: 600 }}>{j.title}</b><div className="muted" style={{ fontSize: 12.5 }}>{[PLACE_LABEL[j.workplace], j.location].filter(Boolean).join(' · ')}</div></td>
                      <td>{TYPE_LABEL[j.type]}</td>
                      <td><span className={`bd ${j.status === 'open' ? 'ok' : j.status === 'draft' ? 'warn' : ''}`}>{j.status}</span></td>
                      <td>{j.applicants}{j.stage_counts.applied ? <span className="bd blue" style={{ marginLeft: 6 }}>{j.stage_counts.applied} new</span> : null}</td>
                      <td><div className="stagebar" title={STAGES.map((s) => `${STAGE_LABEL[s]} ${j.stage_counts[s]}`).join(', ')}>
                        {j.applicants ? STAGES.filter((s) => s !== 'rejected').map((s) => <i key={s} style={{ width: `${(100 * j.stage_counts[s]) / j.applicants}%`, background: STAGE_COLOR[s] }} />) : null}
                      </div></td>
                      <td className="muted">{fmtDate(j.created_at)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </HireShell>
  );
}

/* ═══════════════ Job form (new / edit) ═══════════════ */

export function HireJobForm() {
  const { id } = useParams();
  const nav = useNavigate();
  const editing = !!id;
  const [f, setF] = useState<any>({ title: '', type: 'internship', workplace: 'remote', location: '', pay: '', description: '', stacks: '', questions: [] as any[], min_score: 0, status: 'open' });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    if (!id) return;
    api.get(`/api/v1/hire/jobs/${id}`).then((r) => setF({ ...r.job, stacks: (r.job.stacks || []).join(', ') })).catch((e) => setErr(e.message));
  }, [id]);
  const set = (k: string) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value });
  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true); setErr(null);
    const body = { ...f, min_score: Number(f.min_score) || 0 };
    try {
      const r = editing ? await api.patch(`/api/v1/hire/jobs/${id}`, body) : await api.post('/api/v1/hire/jobs', body);
      nav(`/hire/app/jobs/${r.job.job_id}`);
    } catch (x: any) { setErr(x.message); setBusy(false); }
  };
  return (
    <HireShell title={<><Link to="/hire/app/jobs" className="muted">Jobs</Link> / {editing ? 'Edit job' : 'New job'}</>}>
      <form className="hz-body" onSubmit={submit} style={{ maxWidth: 760, display: 'grid', gap: 16 }}>
        <div className="card"><div className="card-h">Role</div><div className="card-b" style={{ display: 'grid', gap: 14 }}>
          <label className="fld"><span>Job title</span><input className="in" required maxLength={120} value={f.title} onChange={set('title')} placeholder="Frontend Engineer Intern" /></label>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(160px,1fr))', gap: 12 }}>
            <label className="fld"><span>Type</span><select className="sel" value={f.type} onChange={set('type')}>{Object.entries(TYPE_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
            <label className="fld"><span>Workplace</span><select className="sel" value={f.workplace} onChange={set('workplace')}>{Object.entries(PLACE_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
            <label className="fld"><span>Location</span><input className="in" maxLength={120} value={f.location} onChange={set('location')} placeholder="Hyderabad" /></label>
            <label className="fld"><span>Pay</span><input className="in" maxLength={120} value={f.pay} onChange={set('pay')} placeholder="₹30,000/month" /></label>
          </div>
          <label className="fld"><span>Description</span><textarea className="ta" required style={{ minHeight: 180 }} maxLength={8000} value={f.description} onChange={set('description')} placeholder="What they'll build, who they'll work with, what good looks like." /></label>
        </div></div>

        <div className="card"><div className="card-h">Screening</div><div className="card-b" style={{ display: 'grid', gap: 14 }}>
          <label className="fld"><span>Stack</span><input className="in" value={f.stacks} onChange={set('stacks')} placeholder="React, TypeScript, Node.js" /><small>Comma-separated. Builders' most-used stacks are matched against these.</small></label>
          <label className="fld"><span>Minimum builder score (optional)</span><input className="in" type="number" min={0} max={1000} value={f.min_score} onChange={set('min_score')} style={{ maxWidth: 160 }} /><small>0–1000. Leave 0 to accept everyone.</small></label>
          <div className="fld"><span>Questions</span>
            {f.questions.map((q: any, i: number) => (
              <div key={i} style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                <input className="in" value={q.text} maxLength={300} onChange={(e) => { const qs = [...f.questions]; qs[i] = { ...q, text: e.target.value }; setF({ ...f, questions: qs }); }} placeholder="Link one thing you shipped" />
                <label className="muted" style={{ display: 'flex', gap: 4, alignItems: 'center', whiteSpace: 'nowrap' }}><input type="checkbox" checked={!!q.required} onChange={(e) => { const qs = [...f.questions]; qs[i] = { ...q, required: e.target.checked }; setF({ ...f, questions: qs }); }} /> Required</label>
                <button type="button" className="btn ghost sm" aria-label="Remove question" onClick={() => setF({ ...f, questions: f.questions.filter((_: any, j: number) => j !== i) })}><X size={14} /></button>
              </div>
            ))}
            {f.questions.length < 8 ? <div><button type="button" className="btn sm" onClick={() => setF({ ...f, questions: [...f.questions, { text: '', required: false }] })}><Plus size={14} /> Add question</button></div> : null}
          </div>
        </div></div>

        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <select className="sel" style={{ width: 160 }} value={f.status} onChange={set('status')} aria-label="Status"><option value="open">Open</option><option value="draft">Draft</option><option value="closed">Closed</option></select>
          <button className="btn primary" type="submit" disabled={busy}>{busy ? 'Saving…' : editing ? 'Save changes' : 'Publish job'}</button>
          {err ? <span className="err">{err}</span> : null}
        </div>
      </form>
    </HireShell>
  );
}

/* ═══════════════ Candidate drawer ═══════════════ */

export function ProofSummary({ c, languages, repos }: { c: any; languages?: any[]; repos?: any[] }) {
  return (
    <>
      <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
        <Avatar name={c.name} src={c.avatar_url} />
        <div style={{ minWidth: 0 }}>
          <div style={{ fontWeight: 600, fontSize: 16 }}>{c.name}</div>
          <div className="muted">{[c.college, c.graduation_year && `Class of ${c.graduation_year}`].filter(Boolean).join(' · ') || '—'}</div>
        </div>
        <div style={{ marginLeft: 'auto', textAlign: 'right' }}>
          <div style={{ fontSize: 22, fontWeight: 600 }}><Score n={c.score} /></div>
          <div>{c.judged ? <span className="bd ok">Judged</span> : <span className="bd">Not judged yet</span>}</div>
        </div>
      </div>
      {c.headline ? <p className="muted">“{c.headline}”</p> : null}
      <div>
        <div className="sec-t">Score breakdown</div>
        {(c.summary || []).map((b: any) => (
          <div key={b.key} className="bucket"><span>{b.label}</span><div className="meter"><i style={{ width: `${(100 * b.points) / b.max}%` }} /></div><span className="mono" style={{ textAlign: 'right' }}>{b.points}/{b.max}</span></div>
        ))}
      </div>
      <div>
        <div className="sec-t">GitHub {c.verified?.github ? <span className="bd ok">verified</span> : c.github ? <span className="bd bad">unverified</span> : null}</div>
        {c.github ? (
          <div className="kv">
            <div><b>{c.git_score}</b><span>git score /100</span></div>
            <div><b>{c.github.commits ?? 0}</b><span>commits</span></div>
            <div><b>{c.github.prs_total ?? 0}</b><span>PRs</span></div>
            <div><b>{c.github.prs_merged ?? 0}</b><span>merged</span></div>
            <div><b>{c.github.prs_merged_external ?? 0}</b><span>merged upstream</span></div>
            <div><b>{c.github.stars ?? 0}</b><span>stars</span></div>
          </div>
        ) : <p className="muted">No GitHub linked.</p>}
        {c.github?.handle ? <a className="muted" style={{ display: 'inline-flex', gap: 4, alignItems: 'center', marginTop: 8 }} href={`https://github.com/${c.github.handle}`} target="_blank" rel="noreferrer">github.com/{c.github.handle} <ExternalLink size={12} /></a> : null}
      </div>
      {(c.leetcode || c.codeforces) ? (
        <div>
          <div className="sec-t">Problem solving</div>
          <div className="kv">
            {c.leetcode ? <div><b>{c.leetcode.solved_total ?? 0}</b><span>LeetCode solved {c.verified?.leetcode ? '✓' : ''}</span></div> : null}
            {c.leetcode?.contest_rating ? <div><b>{c.leetcode.contest_rating}</b><span>LeetCode rating</span></div> : null}
            {c.codeforces ? <div><b>{c.codeforces.max_rating || c.codeforces.rating || 0}</b><span>Codeforces {c.codeforces.rank || ''} {c.verified?.codeforces ? '✓' : ''}</span></div> : null}
          </div>
        </div>
      ) : null}
      <div>
        <div className="sec-t">Stack</div>
        <div className="chips">{(c.stacks || []).length ? c.stacks.map((s: string) => <span key={s} className="tag">{s}</span>) : <span className="muted">Not enough data yet.</span>}</div>
        {languages?.length ? <p className="muted" style={{ marginTop: 6, fontSize: 12.5 }}>GitHub languages: {languages.map((l) => `${l.name} ${l.share}%`).join(' · ')}</p> : null}
      </div>
      {c.hackathons?.length ? (
        <div>
          <div className="sec-t">Hackathon results (judged on STUDLYF)</div>
          <table className="tb"><tbody>{c.hackathons.map((h: any, i: number) => (
            <tr key={i} style={{ cursor: 'default' }}><td>{h.title}</td><td className="muted">{h.award ? h.award.replace(/_/g, ' ') : h.rank ? `#${h.rank}${h.total ? ` of ${h.total}` : ''}` : 'Submitted'}</td><td className="mono" style={{ textAlign: 'right' }}>{h.points} pts</td></tr>
          ))}</tbody></table>
        </div>
      ) : null}
      {repos?.length ? (
        <div>
          <div className="sec-t">Top repos</div>
          {repos.map((r) => <a key={r.url} href={r.url} target="_blank" rel="noreferrer" style={{ display: 'block', padding: '6px 0', borderBottom: '1px solid var(--line2)' }}><b style={{ fontWeight: 600 }}>{r.name}</b> <span className="muted">{r.language} · {r.stars}★</span><div className="muted" style={{ fontSize: 12.5 }}>{r.description}</div></a>)}
        </div>
      ) : null}
      {c.linkedin ? <a className="muted" href={c.linkedin} target="_blank" rel="noreferrer" style={{ display: 'inline-flex', gap: 4, alignItems: 'center' }}>LinkedIn (self-reported) <ExternalLink size={12} /></a> : null}
    </>
  );
}

export function EmailModal({ title, cost, onSend, onClose }: { title: string; cost: string; onSend: (subject: string, body: string) => Promise<any>; onClose: () => void }) {
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  return (
    <>
      <div className="hz-scrim" style={{ zIndex: 51 }} onClick={onClose} />
      <form className="hz-modal" role="dialog" aria-label={title} onSubmit={async (e) => {
        e.preventDefault(); setBusy(true); setErr(null);
        try { await onSend(subject, body); onClose(); } catch (x: any) { setErr(x.message); setBusy(false); }
      }}>
        <div className="card-h">{title}<button type="button" className="btn ghost sm" onClick={onClose} aria-label="Close"><X size={14} /></button></div>
        <div className="card-b" style={{ display: 'grid', gap: 12 }}>
          <label className="fld"><span>Subject</span><input className="in" required maxLength={150} value={subject} onChange={(e) => setSubject(e.target.value)} /></label>
          <label className="fld"><span>Message</span><textarea className="ta" required maxLength={5000} style={{ minHeight: 160 }} value={body} onChange={(e) => setBody(e.target.value)} /></label>
          <p className="muted" style={{ fontSize: 12.5 }}>Sent from STUDLYF on your team's behalf. The candidate's email stays private. {cost}</p>
          {err ? <p className="err">{err}</p> : null}
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}><button type="button" className="btn" onClick={onClose}>Cancel</button><button className="btn primary" type="submit" disabled={busy}>{busy ? 'Sending…' : 'Send'}</button></div>
        </div>
      </form>
    </>
  );
}

function CandidateDrawer({ app, onClose, onChanged }: { app: any; onClose: () => void; onChanged: (patch: any) => void }) {
  const { me, reload } = useHire();
  const [notes, setNotes] = useState(app.recruiter_notes || '');
  const [emailing, setEmailing] = useState(false);
  const [saved, setSaved] = useState(false);
  const c = app.candidate;
  const patch = async (body: any) => { const r = await api.patch(`/api/v1/hire/applications/${app.application_id}`, body); onChanged({ ...body, ...r }); };
  const freeLeft = me ? Math.max(0, me.org.usage.free_emails - me.org.usage.emails) : 0;
  return (
    <>
      <div className="hz-scrim" onClick={onClose} />
      <aside className="hz-drawer" aria-label={`Candidate ${c.name}`}>
        <div className="hz-drawer-h">
          <select className="sel" style={{ width: 160 }} value={app.stage} onChange={(e) => patch({ stage: e.target.value })} aria-label="Stage">
            {STAGES.map((s) => <option key={s} value={s}>{STAGE_LABEL[s]}</option>)}
          </select>
          <div style={{ display: 'flex', gap: 6 }}>
            <button type="button" className="btn sm" onClick={() => setEmailing(true)}><Mail size={14} /> Email</button>
            {app.card_id ? <a className="btn sm" href={`#/card/${app.card_id}`} target="_blank" rel="noreferrer">Proof card <ExternalLink size={12} /></a> : null}
            <button type="button" className="btn ghost sm" onClick={onClose} aria-label="Close"><X size={16} /></button>
          </div>
        </div>
        <div className="hz-drawer-b">
          <ProofSummary c={c} />
          {Object.keys(app.answers || {}).length || app.note ? (
            <div>
              <div className="sec-t">Application</div>
              {Object.values(app.answers || {}).map((a: any, i) => <div key={i} style={{ marginBottom: 10 }}><div style={{ fontWeight: 500 }}>{a.question}</div><div className="muted" style={{ whiteSpace: 'pre-wrap' }}>{a.answer}</div></div>)}
              {app.note ? <div><div style={{ fontWeight: 500 }}>Note</div><div className="muted" style={{ whiteSpace: 'pre-wrap' }}>{app.note}</div></div> : null}
            </div>
          ) : null}
          <div>
            <div className="sec-t">Your team</div>
            <div style={{ display: 'flex', gap: 2, marginBottom: 8 }} aria-label="Rating">
              {[1, 2, 3, 4, 5].map((n) => <button key={n} type="button" className="btn ghost sm" aria-label={`${n} star${n > 1 ? 's' : ''}`} onClick={() => patch({ rating: n })}><Star size={16} fill={app.rating >= n ? '#0f172a' : 'none'} /></button>)}
            </div>
            <textarea className="ta" placeholder="Notes only your team sees" value={notes} onChange={(e) => { setNotes(e.target.value); setSaved(false); }} />
            <div style={{ marginTop: 8, display: 'flex', gap: 8, alignItems: 'center' }}><button type="button" className="btn sm" onClick={async () => { await patch({ recruiter_notes: notes }); setSaved(true); }}>Save notes</button>{saved ? <span className="muted">Saved</span> : null}</div>
          </div>
          {app.history?.length ? (
            <div><div className="sec-t">Activity</div>{app.history.slice().reverse().map((h: any, i: number) => <div key={i} className="muted" style={{ fontSize: 12.5 }}>{STAGE_LABEL[h.stage as Stage] || h.stage} · {fmtDate(h.at)}</div>)}</div>
          ) : null}
        </div>
      </aside>
      {emailing ? <EmailModal title={`Email ${c.name}`} cost={freeLeft ? `${freeLeft} free emails left this month.` : `Uses ${me?.pricing.email_cost ?? 1} credit.`}
        onSend={async (s, b) => { await api.post(`/api/v1/hire/applications/${app.application_id}/email`, { subject: s, body: b }); reload(); }}
        onClose={() => setEmailing(false)} /> : null}
    </>
  );
}

/* ═══════════════ Job pipeline ═══════════════ */

export function HireJob() {
  const { id = '' } = useParams();
  const { me, reload } = useHire();
  const [job, setJob] = useState<any>(null);
  const [apps, setApps] = useState<any[] | null>(null);
  const [open, setOpen] = useState<any>(null);
  const [drag, setDrag] = useState<string | null>(null);
  const [over, setOver] = useState<string | null>(null);
  const [sort, setSort] = useState<'score' | 'git' | 'recent'>('score');
  const [bulk, setBulk] = useState<Stage | null>(null);
  const [copied, setCopied] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const load = useCallback(() => {
    api.get(`/api/v1/hire/jobs/${id}`).then((r) => setJob(r.job)).catch((e) => setErr(e.message));
    api.get(`/api/v1/hire/jobs/${id}/applicants`).then((r) => setApps(r.applicants)).catch(() => setApps([]));
  }, [id]);
  useEffect(load, [load]);

  const move = async (applicationId: string, stage: Stage) => {
    setApps((list) => (list || []).map((a) => (a.application_id === applicationId ? { ...a, stage } : a)));
    try { await api.patch(`/api/v1/hire/applications/${applicationId}`, { stage }); } catch (e: any) { setErr(e.message); load(); }
  };
  const sorted = (list: any[]) => list.slice().sort((a, b) => sort === 'recent' ? (b.created_at > a.created_at ? 1 : -1)
    : sort === 'git' ? b.candidate.git_score - a.candidate.git_score : b.candidate.score - a.candidate.score);
  const publicUrl = `${window.location.origin}${window.location.pathname}#/jobs/${id}`;

  return (
    <HireShell
      title={<><Link to="/hire/app/jobs" className="muted">Jobs</Link> / {job?.title || '…'} {job ? <span className={`bd ${job.status === 'open' ? 'ok' : ''}`}>{job.status}</span> : null}</>}
      actions={<>
        <button type="button" className="btn" onClick={() => { navigator.clipboard?.writeText(publicUrl); setCopied(true); setTimeout(() => setCopied(false), 1500); }}>{copied ? 'Link copied' : 'Copy job link'}</button>
        <Link className="btn" to={`/hire/app/jobs/${id}/edit`}>Edit</Link>
      </>}>
      <div className="hz-body" style={{ display: 'grid', gap: 14 }}>
        {err ? <p className="err">{err}</p> : null}
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          <span className="muted">Sort by</span>
          {(['score', 'git', 'recent'] as const).map((s) => <button key={s} type="button" className={`chip ${sort === s ? 'on' : ''}`} onClick={() => setSort(s)}>{s === 'score' ? 'Builder score' : s === 'git' ? 'Git score' : 'Newest'}</button>)}
          <span style={{ flex: 1 }} />
          {job?.stacks?.length ? <span className="muted">Stack: {job.stacks.join(', ')}</span> : null}
        </div>
        {!apps ? <div className="empty">Loading…</div> : !apps.length ? (
          <div className="card empty"><b>No applicants yet</b>Share the job link: <span className="mono">{publicUrl}</span></div>
        ) : (
          <div className="board">
            {STAGES.map((s) => {
              const list = sorted(apps.filter((a) => a.stage === s));
              return (
                <section key={s} className={`col ${over === s ? 'drop' : ''}`} aria-label={STAGE_LABEL[s]}
                  onDragOver={(e) => { e.preventDefault(); setOver(s); }} onDragLeave={() => setOver(null)}
                  onDrop={(e) => { e.preventDefault(); setOver(null); if (drag) move(drag, s); setDrag(null); }}>
                  <div className="col-h"><b><i style={{ display: 'inline-block', width: 8, height: 8, borderRadius: 99, background: STAGE_COLOR[s], marginRight: 6 }} />{STAGE_LABEL[s]}</b>
                    <span>{list.length}{list.length && s !== 'rejected' ? <button type="button" className="btn ghost sm" style={{ marginLeft: 4 }} title={`Email everyone in ${STAGE_LABEL[s]}`} onClick={() => setBulk(s)}><Mail size={13} /></button> : null}</span></div>
                  {list.map((a) => (
                    <button key={a.application_id} type="button" className="cand" draggable onDragStart={() => setDrag(a.application_id)} onClick={() => setOpen(a)}>
                      <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                        <Avatar name={a.candidate.name} src={a.candidate.avatar_url} />
                        <div style={{ minWidth: 0, flex: 1 }}><b style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{a.candidate.name}</b><span className="muted" style={{ fontSize: 12 }}>{a.candidate.college || 'Builder'}</span></div>
                        <Score n={a.candidate.score} />
                      </div>
                      <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', marginTop: 8 }}>
                        <span className={`bd ${a.candidate.verified?.github ? 'ok' : ''}`}>git {a.candidate.git_score}</span>
                        {a.candidate.judged ? <span className="bd ok">judged</span> : null}
                        {a.rating ? <span className="bd">{'★'.repeat(a.rating)}</span> : null}
                        {a.candidate.stacks.slice(0, 3).map((t: string) => <span key={t} className="tag">{t}</span>)}
                      </div>
                    </button>
                  ))}
                </section>
              );
            })}
          </div>
        )}
      </div>
      {open ? <CandidateDrawer app={open} onClose={() => setOpen(null)} onChanged={(p) => {
        setApps((list) => (list || []).map((a) => (a.application_id === open.application_id ? { ...a, ...p } : a)));
        setOpen((o: any) => ({ ...o, ...p }));
      }} /> : null}
      {bulk ? <EmailModal title={`Email everyone in ${STAGE_LABEL[bulk]} (${(apps || []).filter((a) => a.stage === bulk).length})`}
        cost={me ? `Each email counts toward your ${me.org.usage.free_emails} free emails this month, then ${me.pricing.email_cost} credit each.` : ''}
        onSend={async (s, b) => { const r = await api.post(`/api/v1/hire/jobs/${id}/email`, { stage: bulk, subject: s, body: b }); reload(); if (r.stopped || r.failed) throw new Error(`Sent ${r.sent} of ${r.total}. ${r.stopped || `${r.failed} couldn't be delivered and weren't charged.`}`); }}
        onClose={() => setBulk(null)} /> : null}
    </HireShell>
  );
}

export function HireHome() { return <Navigate to="/hire/app/jobs" replace />; }
export { Search };
