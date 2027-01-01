import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Award, BadgeCheck, Briefcase, Code2, GitPullRequest, Mail, Search, Send, Sparkles, X } from 'lucide-react';
import { useAuth } from '../AuthContext';
import { api } from '../hack/api';
import { Avatar, fmtDate, HireShell, ProofSummary, Score, useHire } from './Hire';
import { LogoMark } from '../components/brand/Wordmark';
import './hire.css';

/* ═══════════════ Talent search ═══════════════ */

function ReachOut({ c, onDone, onClose }: { c: any; onDone: (r: any) => void; onClose: () => void }) {
  const { me, reload } = useHire();
  const [jobs, setJobs] = useState<any[]>([]);
  const [role, setRole] = useState('');
  const [jobId, setJobId] = useState('');
  const [msg, setMsg] = useState(`Hi ${c.name.split(' ')[0]}, we saw your proof on STUDLYF and would love to talk.`);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => { api.get('/api/v1/hire/jobs').then((r) => setJobs(r.jobs.filter((j: any) => j.status === 'open'))).catch(() => {}); }, []);
  const freeLeft = me ? Math.max(0, me.org.usage.free_reach_outs - me.org.usage.reach_outs) : 0;
  return (
    <>
      <div className="hz-scrim" style={{ zIndex: 51 }} onClick={onClose} />
      <form className="hz-modal" onSubmit={async (e) => {
        e.preventDefault(); setBusy(true); setErr(null);
        try { const r = await api.post(`/api/v1/hire/talent/${c.user_id}/reach-out`, { message: msg, role_title: role, job_id: jobId || undefined }); reload(); onDone(r); }
        catch (x: any) { setErr(x.message); setBusy(false); }
      }}>
        <div className="card-h">Reach out to {c.name}<button type="button" className="btn ghost sm" onClick={onClose} aria-label="Close"><X size={14} /></button></div>
        <div className="card-b" style={{ display: 'grid', gap: 12 }}>
          {jobs.length ? (
            <label className="fld"><span>For a job (optional)</span>
              <select className="sel" value={jobId} onChange={(e) => { setJobId(e.target.value); const j = jobs.find((x) => x.job_id === e.target.value); if (j) setRole(j.title); }}>
                <option value="">No specific job</option>{jobs.map((j) => <option key={j.job_id} value={j.job_id}>{j.title}</option>)}
              </select></label>
          ) : null}
          <label className="fld"><span>Role</span><input className="in" maxLength={200} value={role} onChange={(e) => setRole(e.target.value)} placeholder="Backend Engineer Intern" /></label>
          <label className="fld"><span>Message</span><textarea className="ta" required maxLength={5000} value={msg} onChange={(e) => setMsg(e.target.value)} /></label>
          <p className="muted" style={{ fontSize: 12.5 }}>
            {c.name.split(' ')[0]} gets an invitation in STUDLYF and by email. You'll see their email only if they accept and choose to share it.
            {' '}{freeLeft ? `${freeLeft} free reach-outs left this month.` : `Uses ${me?.pricing.reach_out_cost ?? 10} credits.`}
          </p>
          {err ? <p className="err">{err} {err.includes('credits') ? <Link to="/hire/app/billing" style={{ textDecoration: 'underline' }}>Buy credits</Link> : null}</p> : null}
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}><button type="button" className="btn" onClick={onClose}>Cancel</button><button className="btn primary" type="submit" disabled={busy}><Send size={14} /> {busy ? 'Sending…' : 'Send invite'}</button></div>
        </div>
      </form>
    </>
  );
}

function TalentDrawer({ userId, onClose }: { userId: string; onClose: () => void }) {
  const [d, setD] = useState<any>(null);
  const [err, setErr] = useState<string | null>(null);
  const [reaching, setReaching] = useState(false);
  const nav = useNavigate();
  useEffect(() => { api.get(`/api/v1/hire/talent/${userId}`).then(setD).catch((e) => setErr(e.message)); }, [userId]);
  return (
    <>
      <div className="hz-scrim" onClick={onClose} />
      <aside className="hz-drawer" aria-label="Builder">
        <div className="hz-drawer-h">
          {d?.invitation ? (
            <button type="button" className="btn" onClick={() => nav(`/hire/app/inbox/${d.invitation.invitation_id}`)}><Mail size={14} /> Invite {d.invitation.status}</button>
          ) : <button type="button" className="btn primary" disabled={!d} onClick={() => setReaching(true)}><Send size={14} /> Reach out</button>}
          <div style={{ display: 'flex', gap: 6 }}>
            {d?.card_id ? <a className="btn sm" href={`#/card/${d.card_id}`} target="_blank" rel="noreferrer">Proof card</a> : null}
            <button type="button" className="btn ghost sm" onClick={onClose} aria-label="Close"><X size={16} /></button>
          </div>
        </div>
        <div className="hz-drawer-b">
          {err ? <p className="err">{err}</p> : !d ? <p className="muted">Loading…</p> : <ProofSummary c={d.candidate} languages={d.languages} repos={d.top_repos} />}
        </div>
      </aside>
      {reaching && d ? <ReachOut c={d.candidate} onClose={() => setReaching(false)} onDone={(r) => { setReaching(false); setD({ ...d, invitation: { invitation_id: r.invitation_id, status: r.status || 'sent' } }); }} /> : null}
    </>
  );
}

export function HireTalent() {
  const [q, setQ] = useState('');
  const [stacks, setStacks] = useState<string[]>([]);
  const [minScore, setMinScore] = useState(0);
  const [judged, setJudged] = useState(false);
  const [verified, setVerified] = useState(false);
  const [sort, setSort] = useState('score');
  const [page, setPage] = useState(1);
  const [res, setRes] = useState<any>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [custom, setCustom] = useState('');

  useEffect(() => {
    const t = setTimeout(() => {
      const p = new URLSearchParams({ q, min_score: String(minScore), sort, page: String(page) });
      if (stacks.length) p.set('stack', stacks.join(','));
      if (judged) p.set('judged', 'true');
      if (verified) p.set('verified_github', 'true');
      api.get(`/api/v1/hire/talent?${p}`).then(setRes).catch(() => setRes({ results: [], total: 0, popular_stacks: [] }));
    }, 250);
    return () => clearTimeout(t);
  }, [q, stacks, minScore, judged, verified, sort, page]);
  const toggle = (s: string) => { setPage(1); setStacks((cur) => (cur.includes(s) ? cur.filter((x) => x !== s) : [...cur, s])); };
  const popular = useMemo(() => {
    const names = new Set((res?.popular_stacks || []).map((p: any) => p.name));
    stacks.forEach((s) => names.add(s));
    return Array.from(names) as string[];
  }, [res, stacks]);

  return (
    <HireShell title="Talent">
      <div className="hz-body talent">
        <aside className="card card-b" style={{ display: 'grid', gap: 16, position: 'sticky', top: 72 }} aria-label="Filters">
          <label className="fld"><span>Search</span>
            <div style={{ position: 'relative' }}><Search size={14} style={{ position: 'absolute', left: 10, top: 10, color: '#94a3b8' }} />
              <input className="in" style={{ paddingLeft: 30 }} value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} placeholder="Name, college, stack" /></div></label>
          <div className="fld"><span>Stack</span>
            <div className="chips">{popular.map((s) => <button key={s} type="button" className={`chip ${stacks.includes(s) ? 'on' : ''}`} onClick={() => toggle(s)}>{s}</button>)}</div>
            <form onSubmit={(e) => { e.preventDefault(); if (custom.trim()) { toggle(custom.trim()); setCustom(''); } }}><input className="in" value={custom} onChange={(e) => setCustom(e.target.value)} placeholder="Add a stack, press Enter" /></form>
          </div>
          <label className="fld"><span>Minimum score: {minScore}</span><input type="range" min={0} max={1000} step={25} value={minScore} onChange={(e) => { setMinScore(Number(e.target.value)); setPage(1); }} /></label>
          <label style={{ display: 'flex', gap: 8, alignItems: 'center' }}><input type="checkbox" checked={judged} onChange={(e) => { setJudged(e.target.checked); setPage(1); }} /> Has judged hackathon results</label>
          <label style={{ display: 'flex', gap: 8, alignItems: 'center' }}><input type="checkbox" checked={verified} onChange={(e) => { setVerified(e.target.checked); setPage(1); }} /> Verified GitHub</label>
          {(stacks.length || minScore || judged || verified || q) ? <button type="button" className="btn sm" onClick={() => { setStacks([]); setMinScore(0); setJudged(false); setVerified(false); setQ(''); }}>Clear filters</button> : null}
        </aside>
        <section className="card">
          <div className="card-h">
            <span>{res ? `${res.total} builder${res.total === 1 ? '' : 's'}` : '…'}</span>
            <select className="sel" style={{ width: 170 }} value={sort} onChange={(e) => setSort(e.target.value)} aria-label="Sort"><option value="score">Builder score</option><option value="git">Git score</option><option value="recent">Recently active</option></select>
          </div>
          {!res ? <div className="empty">Loading…</div> : !res.results.length ? (
            <div className="empty"><b>No builders match</b>Only builders who opted in to recruiters are listed. Loosen a filter.</div>
          ) : res.results.map((c: any) => (
            <div key={c.user_id} className="row-c" role="button" tabIndex={0} onClick={() => setOpen(c.user_id)} onKeyDown={(e) => { if (e.key === 'Enter') setOpen(c.user_id); }}>
              <Avatar name={c.name} src={c.avatar_url} />
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
                  <b style={{ fontWeight: 600 }}>{c.name}</b>
                  {c.judged ? <span className="bd ok"><Award size={12} /> judged</span> : null}
                  {c.verified?.github ? <span className="bd ok"><BadgeCheck size={12} /> GitHub</span> : null}
                  {c.contacted ? <span className="bd blue">contacted</span> : null}
                </div>
                <div className="muted" style={{ fontSize: 12.5 }}>{[c.college, c.graduation_year && `’${String(c.graduation_year).slice(-2)}`].filter(Boolean).join(' ') || 'Builder'}{c.github ? ` · ${c.github.commits ?? 0} commits · ${c.github.prs_merged ?? 0} merged PRs` : ''}{c.leetcode ? ` · LC ${c.leetcode.solved_total ?? 0}` : ''}</div>
                <div className="chips" style={{ marginTop: 6 }}>{c.stacks.slice(0, 6).map((s: string) => <span key={s} className={`tag`} style={stacks.includes(s) ? { borderColor: '#0f172a' } : undefined}>{s}</span>)}</div>
              </div>
              <div style={{ textAlign: 'right' }}><div style={{ fontSize: 18 }}><Score n={c.score} /></div><div className="muted" style={{ fontSize: 12 }}>git {c.git_score}/100</div></div>
            </div>
          ))}
          {res && res.pages > 1 ? (
            <div className="card-h" style={{ borderTop: '1px solid var(--line)', borderBottom: 0 }}>
              <button type="button" className="btn sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</button>
              <span className="muted">Page {res.page} of {res.pages}</span>
              <button type="button" className="btn sm" disabled={page >= res.pages} onClick={() => setPage(page + 1)}>Next</button>
            </div>
          ) : null}
        </section>
      </div>
      {open ? <TalentDrawer userId={open} onClose={() => setOpen(null)} /> : null}
    </HireShell>
  );
}

/* ═══════════════ Inbox ═══════════════ */

export function HireInbox() {
  const { id } = useParams();
  const [threads, setThreads] = useState<any[] | null>(null);
  const [thread, setThread] = useState<any>(null);
  const [text, setText] = useState('');
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => { api.get('/api/v1/hire/inbox').then((r) => setThreads(r.threads)).catch(() => setThreads([])); }, []);
  const loadThread = () => { if (id) api.get(`/api/v1/hire/inbox/${id}`).then(setThread).catch((e) => setErr(e.message)); };
  useEffect(() => { setThread(null); setErr(null); loadThread(); }, [id]); // eslint-disable-line react-hooks/exhaustive-deps
  const current = threads?.find((t) => t.invitation_id === id);
  const accepted = thread?.invitation?.status === 'accepted';
  return (
    <HireShell title="Inbox">
      <div className="inbox">
        <nav className="inbox-list" aria-label="Conversations">
          {!threads ? <div className="empty">Loading…</div> : !threads.length ? <div className="empty"><b>No conversations</b>Reach out to a builder from Talent to start one.</div>
            : threads.map((t) => (
              <Link key={t.invitation_id} to={`/hire/app/inbox/${t.invitation_id}`} className={t.invitation_id === id ? 'on' : ''}>
                <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}><Avatar name={t.candidate.name} src={t.candidate.avatar_url} />
                  <div style={{ minWidth: 0, flex: 1 }}><b style={{ fontWeight: 600 }}>{t.candidate.name}</b><div className="muted" style={{ fontSize: 12 }}>{t.role_title || 'No role'} · {fmtDate(t.created_at)}</div></div>
                  <span className={`bd ${t.status === 'accepted' ? 'ok' : t.status === 'declined' || t.status === 'expired' ? 'bad' : ''}`}>{t.status}</span></div>
              </Link>
            ))}
        </nav>
        <section style={{ display: 'flex', flexDirection: 'column', minWidth: 0 }}>
          {!id ? <div className="empty"><b>Pick a conversation</b>Invites you send from Talent show up here.</div> : err ? <div className="empty err">{err}</div> : !thread ? <div className="empty">Loading…</div> : (
            <>
              <div className="card-h" style={{ background: '#fff' }}>
                <span>{current?.candidate.name || 'Builder'} {thread.invitation?.contact?.email ? <span className="muted">· <a href={`mailto:${thread.invitation.contact.email}`}>{thread.invitation.contact.email}</a></span> : null}</span>
                <span className={`bd ${accepted ? 'ok' : ''}`}>{thread.invitation?.status}</span>
              </div>
              <div className="msgs" style={{ flex: 1 }}>
                {!thread.messages?.length ? <p className="muted">{accepted ? 'They accepted. Say hello.' : 'Waiting for the builder to accept your invite. You can message once they do.'}</p>
                  : thread.messages.map((m: any) => (
                    <div key={m.message_id} className={`msg ${m.from === 'hr' ? 'me' : ''}`}>{m.kind === 'meeting' && m.meeting ? `📅 ${m.meeting.title} · ${new Date(m.meeting.starts_at).toLocaleString('en-IN')}${m.meeting.meeting_url ? `\n${m.meeting.meeting_url}` : ''}` : m.body}</div>
                  ))}
              </div>
              <form style={{ display: 'flex', gap: 8, padding: 12, borderTop: '1px solid var(--line)', background: '#fff' }} onSubmit={async (e) => {
                e.preventDefault(); if (!text.trim()) return;
                try { await api.post(`/api/v1/hire/inbox/${id}/messages`, { body: text }); setText(''); loadThread(); } catch (x: any) { setErr(x.message); }
              }}>
                <input className="in" disabled={!accepted} value={text} onChange={(e) => setText(e.target.value)} placeholder={accepted ? 'Write a message' : 'Messaging opens when they accept'} maxLength={2000} />
                <button className="btn primary" type="submit" disabled={!accepted || !text.trim()}><Send size={14} /></button>
              </form>
            </>
          )}
        </section>
      </div>
    </HireShell>
  );
}

/* ═══════════════ Billing ═══════════════ */

export function HireBilling() {
  const { me, reload } = useHire();
  const [ledger, setLedger] = useState<any>(null);
  const [requested, setRequested] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const load = () => api.get('/api/v1/hire/me/ledger').then(setLedger).catch(() => setLedger({ ledger: [], requests: [] }));
  useEffect(() => { load(); }, []);
  const u = me?.org.usage;
  return (
    <HireShell title="Billing">
      <div className="hz-body" style={{ display: 'grid', gap: 16, maxWidth: 980 }}>
        <div className="kpis">
          <div className="card kpi"><span>Credit balance</span><b>{me?.org.credits ?? '…'}</b></div>
          <div className="card kpi"><span>Free emails this month</span><b>{u ? `${Math.min(u.emails, u.free_emails)}/${u.free_emails}` : '…'}</b><div className="meter" style={{ marginTop: 8 }}><i style={{ width: u ? `${Math.min(100, (100 * u.emails) / u.free_emails)}%` : 0 }} /></div></div>
          <div className="card kpi"><span>Free reach-outs this month</span><b>{u ? `${Math.min(u.reach_outs, u.free_reach_outs)}/${u.free_reach_outs}` : '…'}</b><div className="meter" style={{ marginTop: 8 }}><i style={{ width: u ? `${Math.min(100, (100 * u.reach_outs) / u.free_reach_outs)}%` : 0 }} /></div></div>
          <div className="card kpi"><span>Credits spent this month</span><b>{u?.credits_spent ?? '…'}</b></div>
        </div>
        <div className="card">
          <div className="card-h">Buy credits</div>
          <div className="card-b">
            <p className="muted" style={{ marginBottom: 14 }}>Jobs, applicants and your pipeline are free. Credits pay for email beyond {me?.pricing.free_emails ?? '…'} a month ({me?.pricing.email_cost ?? 1} credit each) and talent reach-outs beyond {me?.pricing.free_reach_outs ?? '…'} a month ({me?.pricing.reach_out_cost ?? 10} credits each). Credits don't expire.</p>
            <div className="hz-price" style={{ marginTop: 0 }}>
              {(me?.pricing.packs || []).map((p: any, i: number) => (
                <div key={p.key} className={`hz-plan ${i === 1 ? 'hl' : ''}`}>
                  <h3>{p.label}</h3>
                  <div className="amt">₹{p.amount_inr.toLocaleString('en-IN')}</div>
                  <ul><li>{p.credits.toLocaleString('en-IN')} credits</li><li>≈ {Math.floor(p.credits / (me?.pricing.reach_out_cost || 10)).toLocaleString('en-IN')} reach-outs</li><li>or {Math.floor(p.credits / (me?.pricing.email_cost || 1)).toLocaleString('en-IN')} emails</li></ul>
                  <button type="button" className={`btn ${i === 1 ? 'primary' : ''}`} onClick={async () => {
                    setErr(null);
                    try { await api.post('/api/v1/hire/me/credits/request', { pack: p.key }); setRequested(p.label); load(); reload(); } catch (x: any) { setErr(x.message); }
                  }}>Request {p.label}</button>
                </div>
              ))}
            </div>
            {requested ? <p className="bd ok" style={{ marginTop: 12, height: 'auto', padding: '6px 10px' }}>Request sent for the {requested} pack. The STUDLYF team will contact you at {me?.user.email} with payment details; credits land once it's paid.</p> : null}
            {err ? <p className="err" style={{ marginTop: 8 }}>{err}</p> : null}
          </div>
        </div>
        <div className="card">
          <div className="card-h">History</div>
          {!ledger ? <div className="empty">Loading…</div> : !(ledger.ledger.length || ledger.requests.length) ? <div className="empty">No credit activity yet.</div> : (
            <table className="tb"><thead><tr><th>Date</th><th>What</th><th style={{ textAlign: 'right' }}>Credits</th><th style={{ textAlign: 'right' }}>Balance</th></tr></thead>
              <tbody>
                {ledger.requests.filter((r: any) => r.status === 'pending').map((r: any) => (
                  <tr key={r.request_id} style={{ cursor: 'default' }}><td className="muted">{fmtDate(r.at)}</td><td>{r.pack} pack requested <span className="bd warn">awaiting payment</span></td><td style={{ textAlign: 'right' }} className="muted">+{r.credits}</td><td /></tr>
                ))}
                {ledger.ledger.map((r: any, i: number) => (
                  <tr key={i} style={{ cursor: 'default' }}><td className="muted">{fmtDate(r.at)}</td><td>{({ email: 'Email', reach_out: 'Reach-out', grant: 'Credits added', email_refund: 'Refund (email failed)', reach_out_refund: 'Refund' } as any)[r.kind] || r.kind}</td>
                    <td className="mono" style={{ textAlign: 'right', color: r.delta > 0 ? '#157A45' : undefined }}>{r.delta > 0 ? `+${r.delta}` : r.delta}</td><td className="mono muted" style={{ textAlign: 'right' }}>{r.balance_after ?? ''}</td></tr>
                ))}
              </tbody></table>
          )}
        </div>
      </div>
    </HireShell>
  );
}

/* ═══════════════ Settings ═══════════════ */

export function HireSettings() {
  const { me, reload } = useHire();
  const [f, setF] = useState({ name: '', website: '', about: '' });
  const [msg, setMsg] = useState<string | null>(null);
  useEffect(() => { if (me) setF({ name: me.org.name || '', website: me.org.website || '', about: me.org.about || '' }); }, [me]);
  return (
    <HireShell title="Settings">
      <form className="hz-body" style={{ maxWidth: 640 }} onSubmit={async (e) => {
        e.preventDefault(); setMsg(null);
        try { await api.patch('/api/v1/hire/me/org', f); setMsg('Saved'); reload(); } catch (x: any) { setMsg(x.message); }
      }}>
        <div className="card"><div className="card-h">Company</div><div className="card-b" style={{ display: 'grid', gap: 14 }}>
          <label className="fld"><span>Name</span><input className="in" required maxLength={120} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></label>
          <label className="fld"><span>Website</span><input className="in" maxLength={300} value={f.website} onChange={(e) => setF({ ...f, website: e.target.value })} placeholder="https://" /></label>
          <label className="fld"><span>About</span><textarea className="ta" maxLength={1000} value={f.about} onChange={(e) => setF({ ...f, about: e.target.value })} placeholder="Shown on your job pages." /><small>Builders see this on every job you post.</small></label>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}><button className="btn primary" type="submit">Save</button>{msg ? <span className={msg === 'Saved' ? 'muted' : 'err'}>{msg}</span> : null}</div>
        </div></div>
        <p className="muted" style={{ marginTop: 14, fontSize: 12.5 }}>Signed in as {me?.user.email}. Builder emails are never shown to your team unless a builder accepts an invite and chooses to share it.</p>
      </form>
    </HireShell>
  );
}

/* ═══════════════ Public landing: /hire ═══════════════ */

const FEATURES = [
  { icon: <Award size={18} />, t: 'Judged results first', d: 'Every builder carries a 0–1000 score. Hackathon results judged on STUDLYF count most; typed-in skills count for nothing.' },
  { icon: <GitPullRequest size={18} />, t: 'Git stats you can trust', d: 'Commits, PRs, merged PRs (including into other people\'s repos), active weeks. Counted only once the builder proves the account is theirs.' },
  { icon: <Code2 size={18} />, t: 'Filter by real stack', d: 'Stacks come from repos, solved problems and judged skills, so "React" means they shipped React.' },
  { icon: <Briefcase size={18} />, t: 'Jobs and a pipeline', d: 'Post a role with screening questions. Applicants land on a board: applied, screening, interview, offer, hired.' },
  { icon: <Mail size={18} />, t: 'Email from one place', d: 'Message one candidate or a whole stage. Sent from STUDLYF, so candidate emails stay private until they share them.' },
  { icon: <Sparkles size={18} />, t: 'Proof cards', d: 'Each builder can print a receipt of their work with a number anyone can verify. Click through from any candidate.' },
];

export function HireLanding() {
  const { user, role } = useAuth() as any;
  const inApp = user && ['recruiter', 'admin', 'super_admin'].includes(role);
  const cta = inApp ? '/hire/app/jobs' : '/signup?role=recruiter';
  const packs = [
    { key: 'starter', credits: 500, amount_inr: 999, label: 'Starter' }, { key: 'growth', credits: 3000, amount_inr: 4999, label: 'Growth' }, { key: 'scale', credits: 10000, amount_inr: 12999, label: 'Scale' },
  ];
  return (
    <div className="hz hz-mk">
      <header className="hz-mk-nav">
        <Link to="/hire" className="hz-brand" style={{ padding: 0 }}><LogoMark size="26px" />STUDLYF Hire</Link>
        <nav>
          <a href="#pricing">Pricing</a>
          <Link to="/">For builders</Link>
          {!user ? <Link to="/login?next=/hire/app">Log in</Link> : null}
          <Link className="btn primary" to={cta}>{inApp ? 'Open Hire' : 'Start for free'}</Link>
        </nav>
      </header>

      <section className="hz-hero">
        <h1 className="hz-h1">Hire student builders by their proof.</h1>
        <p className="hz-sub">STUDLYF Hire shows you what a candidate has actually built: judged hackathon results, verified GitHub and coding stats, and the stack they really use. Post jobs, run your pipeline and email candidates in one place.</p>
        <div style={{ display: 'flex', gap: 10, justifyContent: 'center', marginTop: 26 }}>
          <Link className="btn primary lg" to={cta}>{inApp ? 'Open Hire' : 'Start for free'}</Link>
          <a className="btn lg" href="#pricing">See pricing</a>
        </div>
        <div className="hz-pill"><BadgeCheck size={14} color="#157A45" /> No per-seat fees. Unlimited jobs and applicants.</div>

        <div className="hz-shot" aria-hidden="true">
          <div style={{ display: 'grid', gridTemplateColumns: '180px 1fr', minHeight: 320 }}>
            <div style={{ borderRight: '1px solid var(--line)', background: '#fff', padding: 14, display: 'grid', gap: 8, alignContent: 'start' }}>
              {['Jobs', 'Talent', 'Inbox', 'Billing'].map((x, i) => <div key={x} style={{ height: 28, borderRadius: 6, background: i === 0 ? 'var(--line2)' : 'transparent', padding: '4px 10px', fontSize: 13, color: 'var(--ink2)' }}>{x}</div>)}
            </div>
            <div style={{ padding: 16, display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 10, alignItems: 'start' }}>
              {[['Applied', 4, '#94a3b8'], ['Screening', 3, '#60a5fa'], ['Interview', 2, '#a78bfa'], ['Offer', 1, '#f59e0b']].map(([name, n, color]) => (
                <div key={name as string} className="col">
                  <div className="col-h"><b><i style={{ display: 'inline-block', width: 8, height: 8, borderRadius: 99, background: color as string, marginRight: 6 }} />{name}</b><span>{n}</span></div>
                  {Array.from({ length: n as number }).map((_, i) => (
                    <div key={i} className="cand" style={{ cursor: 'default' }}>
                      <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}><span className="avatar" /><div style={{ flex: 1 }}><div style={{ height: 8, width: '70%', borderRadius: 4, background: '#e2e8f0' }} /><div style={{ height: 6, width: '45%', borderRadius: 4, background: '#f1f5f9', marginTop: 6 }} /></div><span className="score">{[742, 618, 590, 455][(i + (n as number)) % 4]}</span></div>
                      <div style={{ display: 'flex', gap: 4, marginTop: 8 }}><span className="bd ok">judged</span><span className="tag">React</span></div>
                    </div>
                  ))}
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      <section className="hz-sec">
        <h2 className="hz-h2">Everything you need to hire builders</h2>
        <div className="hz-feats">{FEATURES.map((f) => <div key={f.t} className="hz-feat">{f.icon}<b>{f.t}</b><p>{f.d}</p></div>)}</div>
      </section>

      <section className="hz-sec" id="pricing">
        <h2 className="hz-h2">Simple pricing.</h2>
        <p className="hz-sub" style={{ textAlign: 'center' }}>Free to post and run your pipeline. Pay only for outreach and email beyond the monthly allowance. No per-seat pricing.</p>
        <div className="hz-price">
          <div className="hz-plan hl">
            <h3>Free</h3><div className="amt">₹0</div>
            <ul><li>Unlimited jobs</li><li>Unlimited applicants</li><li>Pipeline board, notes, ratings</li><li>Talent search with every filter</li><li>100 candidate emails / month</li><li>10 talent reach-outs / month</li></ul>
            <Link className="btn primary" to={cta}>Start for free</Link>
          </div>
          {packs.map((p) => (
            <div key={p.key} className="hz-plan">
              <h3>{p.label} credits</h3><div className="amt">₹{p.amount_inr.toLocaleString('en-IN')}</div>
              <ul><li>{p.credits.toLocaleString('en-IN')} credits, never expire</li><li>1 credit per extra email</li><li>10 credits per extra reach-out</li></ul>
              <Link className="btn" to={cta}>Get started</Link>
            </div>
          ))}
        </div>
      </section>

      <section className="hz-sec">
        <h2 className="hz-h2">Questions</h2>
        <div className="hz-faq">
          <details><summary>Where does the score come from?</summary><p>Judged hackathon results on STUDLYF (up to 600 of 1000), then verified GitHub (200), verified LeetCode and Codeforces (100), projects with real links (50), skills with evidence (25) and community (25). Accounts a builder hasn't proved are theirs score zero.</p></details>
          <details><summary>Can I see a candidate's email?</summary><p>Only after they accept your invite and choose to share it. Until then you message them through STUDLYF.</p></details>
          <details><summary>Who can I find in Talent?</summary><p>Builders who turned on "Let recruiters find me". Anyone who applies to your job is always visible to you.</p></details>
          <details><summary>Is it really free?</summary><p>Yes. Jobs, applicants and the pipeline are free. Credits only pay for email and outreach beyond the monthly allowance.</p></details>
        </div>
      </section>

      <section className="hz-sec" style={{ textAlign: 'center' }}>
        <h2 className="hz-h2">Ready to hire on proof?</h2>
        <div style={{ marginTop: 20 }}><Link className="btn primary lg" to={cta}>{inApp ? 'Open Hire' : 'Start for free'}</Link></div>
      </section>
      <footer className="hz-foot">STUDLYF Hire · questions? contact@studlyf.in</footer>
    </div>
  );
}
