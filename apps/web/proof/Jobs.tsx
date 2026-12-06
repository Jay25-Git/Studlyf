import React, { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useAuth } from '../AuthContext';
import { api } from '../hack/api';
import { Item } from '../components/receipt';
import './proof.css';

/* ═══════════════ /jobs — roles posted on STUDLYF Hire ═══════════════ */

const TYPE: Record<string, string> = { full_time: 'Full-time', internship: 'Internship', part_time: 'Part-time', contract: 'Contract' };
const PLACE: Record<string, string> = { remote: 'Remote', hybrid: 'Hybrid', onsite: 'On-site' };

type Job = { job_id: string; title: string; org_name: string; type: string; workplace: string; location?: string; pay?: string;
  description: string; stacks: string[]; questions: { id: string; text: string; required: boolean }[]; min_score?: number; status: string; created_at: string };

function since(iso: string) {
  const d = Math.floor((Date.now() - new Date(iso).getTime()) / 86400000);
  return d <= 0 ? 'today' : d === 1 ? 'yesterday' : `${d} days ago`;
}

export function JobsBoard({ compact = false }: { compact?: boolean }) {
  const { user } = useAuth() as any;
  const [jobs, setJobs] = useState<Job[] | null>(null);
  const [q, setQ] = useState('');
  const [type, setType] = useState('');
  const [mine, setMine] = useState<any[]>([]);

  useEffect(() => { api.get('/api/v1/jobs').then((r) => setJobs(r.jobs)).catch(() => setJobs([])); }, []);
  useEffect(() => { if (user) api.get('/api/v1/jobs/me/applications').then((r) => setMine(r.applications)).catch(() => {}); }, [user]);

  const shown = useMemo(() => (jobs || []).filter((j) => {
    const t = q.trim().toLowerCase();
    return (!type || j.type === type) && (!t || `${j.title} ${j.org_name} ${j.location} ${j.stacks.join(' ')}`.toLowerCase().includes(t));
  }), [jobs, q, type]);

  return (
    <div className={compact ? '' : 'grid gap-8 lg:grid-cols-[1fr_300px] lg:items-start'}>
      <div>
        <div className="r-toolbar">
          <input className="r-search" type="search" placeholder="Search role, company, stack" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search jobs" />
          <div className="r-seg" role="group" aria-label="Job type">
            {[['', 'All'], ['internship', 'Internships'], ['full_time', 'Full-time'], ['part_time', 'Part-time']].map(([k, l]) => (
              <button key={k} type="button" aria-pressed={type === k} onClick={() => setType(k)}>{l}</button>
            ))}
          </div>
        </div>
        {!jobs ? <p>Loading…</p> : shown.length ? (
          <ul className="grid list-none gap-4 p-0 md:grid-cols-2">
            {shown.map((j) => (
              <li key={j.job_id}>
                <Link to={`/jobs/${j.job_id}`} className="pf-site block no-underline transition-transform hover:-translate-y-1">
                  <div className="flex items-start justify-between gap-3">
                    <div><p className="text-[14px] font-bold text-[#4A4741]">{j.org_name}</p><h3 className="mt-1">{j.title}</h3></div>
                    <span className="pf-badge off">{TYPE[j.type] || j.type}</span>
                  </div>
                  <p className="mt-3 text-[14.5px] text-[#4A4741]">{[PLACE[j.workplace], j.location, j.pay].filter(Boolean).join(' · ')}</p>
                  {j.stacks.length ? <p className="mt-3 flex flex-wrap gap-2">{j.stacks.slice(0, 6).map((s) => <span key={s} className="rounded-md border border-[#141414] bg-[#FFFEFA] px-2 py-0.5 text-[13px] font-bold">{s}</span>)}</p> : null}
                  <p className="r-mono mt-3 text-[12px] text-[#4A4741]">Posted {since(j.created_at)}{j.min_score ? ` · score ${j.min_score}+` : ''}</p>
                </Link>
              </li>
            ))}
          </ul>
        ) : <div className="r-empty">{q || type ? 'No jobs match.' : 'No open roles right now. Hiring teams post here every week, and your proof card is what they look at.'}</div>}
      </div>
      {!compact ? (
        <aside className="r-receipt r-receipt-shadow lg:sticky lg:top-28">
          <h4>My applications</h4>
          <p className="meta">{user ? `${mine.length} sent` : 'Log in to apply'}</p>
          <hr />
          {mine.length ? mine.slice(0, 6).map((a) => <Item key={a.application_id} k={(a.job.title || 'Job').length > 22 ? (a.job.title || '').slice(0, 21) + '…' : (a.job.title || 'Job')} v={a.status} ok={['Interview', 'Offer', 'Hired'].includes(a.status)} />)
            : <p>Nothing yet. Every application carries your score and proof card.</p>}
          <hr />
          <Link to="/proof" className="r-btn sm proof w-full justify-center">Check my proof</Link>
        </aside>
      ) : null}
    </div>
  );
}

export function JobsPage() {
  return (
    <div className="r-under-bar">
      <div className="r-wrap px-5 pb-20">
        <section className="pt-10 lg:pt-14">
          <p className="r-eyebrow">Jobs</p>
          <h1 className="r-display mt-4 text-[clamp(2.6rem,7vw,5.4rem)]">Apply with<br /><span className="r-proof">proof.</span></h1>
          <p className="r-lede mt-5">Every application carries your builder score, your stack and your proof card. Hiring teams see the work before the résumé.</p>
        </section>
        <JobsBoard />
      </div>
    </div>
  );
}

export function JobDetailPage() {
  const { id = '' } = useParams();
  const { user, role } = useAuth() as any;
  const [data, setData] = useState<{ job: Job; org: any } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [mine, setMine] = useState<any>(undefined);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => { api.get(`/api/v1/jobs/${id}`).then(setData).catch((e) => setError(e.message)); }, [id]);
  useEffect(() => { if (user) api.get(`/api/v1/jobs/${id}/my-application`).then((r) => setMine(r.application)).catch(() => setMine(null)); else setMine(null); }, [id, user]);

  const apply = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true); setMsg(null);
    try { const r = await api.post(`/api/v1/jobs/${id}/apply`, { answers, note }); setMine({ application_id: r.application_id, status: r.status }); }
    catch (x: any) { setMsg(x.message); } finally { setBusy(false); }
  };
  const withdraw = async () => {
    if (!window.confirm('Withdraw your application?')) return;
    try { await api.del(`/api/v1/jobs/${id}/apply`); setMine(null); } catch (x: any) { setMsg(x.message); }
  };

  if (error) return <div className="r-under-bar"><div className="r-wrap px-5 py-20"><h1 className="r-h2">Job not found.</h1><p className="mt-4"><Link className="underline font-bold" to="/opportunities">All jobs</Link></p></div></div>;
  if (!data) return <div className="r-under-bar"><div className="r-wrap px-5 py-20">Loading…</div></div>;
  const { job, org } = data;
  const builder = user && !['recruiter', 'institution', 'judge'].includes(role);

  return (
    <div className="r-under-bar">
      <div className="r-wrap grid gap-10 px-5 pb-20 pt-10 lg:grid-cols-[1.4fr_1fr] lg:pt-14">
        <article>
          <Link to="/opportunities" className="r-mono text-[13px] underline">← All jobs</Link>
          <p className="mt-6 text-[16px] font-bold text-[#4A4741]">{org?.name || job.org_name}{org?.website ? <> · <a className="underline" href={org.website} target="_blank" rel="noreferrer">website</a></> : null}</p>
          <h1 className="r-display mt-2 text-[clamp(2.2rem,5vw,4rem)]">{job.title}</h1>
          <p className="mt-4 text-[16px]">{[TYPE[job.type], PLACE[job.workplace], job.location, job.pay].filter(Boolean).join(' · ')}</p>
          {job.stacks.length ? <p className="mt-4 flex flex-wrap gap-2">{job.stacks.map((s) => <span key={s} className="rounded-md border-2 border-[#141414] bg-[#BFE0FF] px-2 py-0.5 text-[14px] font-bold">{s}</span>)}</p> : null}
          <div className="mt-8 whitespace-pre-wrap text-[17px] leading-relaxed">{job.description}</div>
          {org?.about ? <div className="pf-site mt-8"><p className="r-mono text-[12px] uppercase tracking-widest text-[#4A4741]">About {org.name}</p><p className="mt-2 whitespace-pre-wrap">{org.about}</p></div> : null}
        </article>

        <aside className="lg:sticky lg:top-28 lg:self-start">
          <div className="r-receipt r-receipt-shadow">
            <h4>{mine ? 'Applied' : 'Apply'}</h4>
            <p className="meta">{job.status === 'open' ? 'Taking applications' : 'Closed'}</p>
            <hr />
            {!user ? (
              <div className="grid gap-3"><p>Log in with your builder account to apply. Your proof goes with it.</p>
                <Link className="r-btn proof sm" to={`/login?next=${encodeURIComponent(`/jobs/${id}`)}`}>Log in to apply</Link></div>
            ) : !builder ? <p>Applications come from builder accounts.</p>
              : mine === undefined ? <p>…</p>
              : mine ? (
                <div className="grid gap-3">
                  <Item k="Status" v={mine.status} ok />
                  <p className="text-[13px]">The hiring team sees your builder score, stack and latest proof card. You'll get a notification when your status changes.</p>
                  {['Applied', 'In review'].includes(mine.status) ? <button type="button" className="linkbtn text-left text-[14px] underline" onClick={withdraw}>Withdraw</button> : null}
                </div>
              ) : job.status !== 'open' ? <p>This role is closed.</p> : (
                <form className="grid gap-4 font-[Manrope]" onSubmit={apply}>
                  {job.questions.map((qq) => (
                    <label key={qq.id} className="grid gap-1 text-[14px] font-bold">
                      {qq.text}{qq.required ? ' *' : ''}
                      <textarea className="pf-input min-h-[80px] font-normal" required={qq.required} value={answers[qq.id] || ''} onChange={(e) => setAnswers({ ...answers, [qq.id]: e.target.value })} />
                    </label>
                  ))}
                  <label className="grid gap-1 text-[14px] font-bold">Note to the team (optional)
                    <textarea className="pf-input min-h-[70px] font-normal" maxLength={2000} value={note} onChange={(e) => setNote(e.target.value)} />
                  </label>
                  {job.min_score ? <p className="text-[13px]">This role asks for a builder score of {job.min_score}+.</p> : null}
                  {msg ? <p className="pf-err" role="alert">{msg}</p> : null}
                  <button className="r-btn proof" type="submit" disabled={busy}>{busy ? 'Sending…' : 'Send application'}</button>
                  <p className="text-[12.5px]">We attach your score and proof card. Your email stays private.</p>
                </form>
              )}
          </div>
        </aside>
      </div>
    </div>
  );
}
