import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useAuth } from '../AuthContext';
import { api, ApiError, appUrl, Criterion, openFile, Stage, stageEnd, STAGE_TYPES } from './api';
import {
  Chip, CopyButton, ErrorNote, Field, fmtDate, Label, Loading, Note, parseDate, Row, Shell, Toggle, useAction, useNow, parseStageDate, fmtStageDate } from './ui';
import { HostLimitsNote, NeedHost, useHost } from './host-access';
import { HostTrustPanel, ReviewBanner } from './trust';

/* ═══════════════ My hackathons ═══════════════ */

export function HostHome() {
  return <NeedHost><HostHomeInner /></NeedHost>;
}

function HostHomeInner() {
  const host = useHost();
  const [events, setEvents] = useState<any[] | null>(null);
  const [error, setError] = useState<unknown>(null);
  useEffect(() => {
    api.get(`/api/v1/institution/events/${host.workspaceId}`)
      .then((list) => setEvents((Array.isArray(list) ? list : []).filter((e) => /hackathon/i.test(e.opportunityType || e.category || 'hackathon'))))
      .catch(setError);
  }, [host.workspaceId]);
  return (
    <Shell>
      <section className="sec">
        <div className="spread">
          <div className="stack"><Label>Host</Label><h1 className="h1">Your hackathons</h1></div>
          <Link className="btn g" to="/h/host/new">New hackathon</Link>
        </div>
        <HostTrustPanel />
      </section>
      <section className="sec">
        <ErrorNote error={error} />
        {!events && !error && <Loading />}
        {events && events.length === 0 && (
          <div className="panel stack" style={{ justifyItems: 'start' }}>
            <h2 className="h2">Nothing hosted yet.</h2>
            <p className="lede">Set the dates, team size and rubric. Builders register, form teams and submit before your deadline.</p>
            <Link className="btn g" to="/h/host/new">Create your first hackathon</Link>
          </div>
        )}
        <div className="grid3">
          {events?.map((e) => <EventCard key={e._id} e={e} />)}
        </div>
      </section>
    </Shell>
  );
}

function EventCard({ e }: { e: any }) {
  const sub = (e.stages || []).find((s: Stage) => String(s.type).toUpperCase() === STAGE_TYPES.submission);
  const end = parseStageDate(stageEnd(sub));
  const status = String(e.status || '').toUpperCase();
  return (
    <Link to={`/h/host/${e._id}`} className="card" style={{ textDecoration: 'none', display: 'grid', gap: 12 }}>
      <div className="spread">
        <Chip kind={status === 'LIVE' ? 'g' : status === 'ENDED' ? 'o' : 'd'}>{status === 'IN_REVIEW' ? 'In review' : status || 'DRAFT'}</Chip>
        <span className="mono soft">{e.participant_count ?? 0} registered</span>
      </div>
      <h2 className="h3">{e.title}</h2>
      <div className="rows"><Row k="Deadline" v={end ? fmtStageDate(stageEnd(sub)) : '—'} tone={end && end.getTime() < Date.now() ? 'red' : undefined} /></div>
    </Link>
  );
}

/* ═══════════════ Create ═══════════════ */

export function HostNew() {
  return <NeedHost><HostNewInner /></NeedHost>;
}

const toLocalInput = (d: Date) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
const localToIso = (v: string) => (v ? new Date(v).toISOString() : '');

const SUBMISSION_FIELDS = [
  { id: 'project_title', label: 'Project name', type: 'text', required: true },
  { id: 'repo', label: 'Repository link', type: 'url', required: true },
  { id: 'demo', label: 'Demo link', type: 'url', required: true },
  { id: 'description', label: 'What you built', type: 'textarea', required: true },
  { id: 'deck', label: 'Pitch deck (PDF)', type: 'file', required: false, acceptTypes: ['application/pdf', '.pdf'] },
];

function HostNewInner() {
  const host = useHost();
  const nav = useNavigate();
  const inDays = (n: number, h = 23, m = 59) => { const d = new Date(); d.setDate(d.getDate() + n); d.setHours(h, m, 0, 0); return d; };
  const [f, setF] = useState({
    title: '', description: '', organisation: host.workspaceName || '',
    regOpens: toLocalInput(new Date()), regCloses: toLocalInput(inDays(5)), deadline: toLocalInput(inDays(6, 18, 0)),
    participation: 'both', minTeam: 1, maxTeam: 4, autoApprove: true, publish: true,
  });
  const [rubric, setRubric] = useState<Criterion[]>([
    { name: 'Innovation', max_points: 30 }, { name: 'Execution', max_points: 40 }, { name: 'Presentation', max_points: 30 },
  ]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const { busy, error, run } = useAction();
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) =>
    setF({ ...f, [k]: e.target.type === 'number' ? Number(e.target.value) : e.target.value });
  const total = rubric.reduce((a, c) => a + (Number(c.max_points) || 0), 0);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const errs: Record<string, string> = {};
    if (!f.title.trim()) errs.title = 'Required';
    const ro = new Date(f.regOpens), rc = new Date(f.regCloses), dl = new Date(f.deadline);
    if (!(rc > ro)) errs.regCloses = 'Must be after registration opens';
    if (!(dl > new Date())) errs.deadline = 'Must be in the future';
    if (!(dl >= rc)) errs.deadline = 'Must be on or after registration closes';
    if (f.participation !== 'individual' && (f.minTeam < 1 || f.maxTeam < f.minTeam)) errs.team = 'Max must be at least min (and min at least 1)';
    if (!rubric.length || rubric.some((c) => !c.name.trim() || !(Number(c.max_points) > 0))) errs.rubric = 'Each criterion needs a name and points above 0';
    if (new Set(rubric.map((c) => c.name.trim().toLowerCase())).size !== rubric.length) errs.rubric = 'Criterion names must be different';
    setErrors(errs);
    if (Object.keys(errs).length) return;
    run(async () => {
      const stages = [
        { name: 'Registration', type: 'REGISTRATION', startDate: localToIso(f.regOpens), endDate: localToIso(f.regCloses), auto_approve: f.autoApprove, mode: 'online' },
        { name: 'Project Submission', type: 'SUBMISSION', startDate: localToIso(f.regOpens), endDate: localToIso(f.deadline), mode: 'online', config: { fields: SUBMISSION_FIELDS } },
      ];
      const fd = new FormData();
      const fields: Record<string, string> = {
        title: f.title.trim(), description: f.description.trim(), organisation: f.organisation.trim(), opportunityType: 'Hackathon',
        institution_id: host.workspaceId, status: f.publish ? 'LIVE' : 'DRAFT', participationType: f.participation,
        minTeamSize: String(f.participation === 'individual' ? 1 : f.minTeam), maxTeamSize: String(f.participation === 'individual' ? 1 : f.maxTeam),
        registrationStartDate: localToIso(f.regOpens), registrationDeadline: localToIso(f.regCloses),
        start_date: localToIso(f.regOpens), end_date: localToIso(f.deadline), stages: JSON.stringify(stages),
      };
      Object.entries(fields).forEach(([k, v]) => fd.append(k, v));
      const created = await api.post('/api/v1/institution/events/create-professional', fd);
      const id = created?.id || created?.event_id || created?._id;
      if (!id) throw new ApiError('The hackathon was created but no id came back. Check Your hackathons.', 500);
      await api.post(`/api/v1/institution/events/${id}/criteria`, { criteria: rubric.map((c) => ({ name: c.name.trim(), max_points: Number(c.max_points) })) });
      nav(`/h/host/${id}`);
    });
  };

  return (
    <Shell wide={false}>
      <form className="stack lg sec" onSubmit={submit} noValidate>
        <div className="stack"><Label>New hackathon</Label><h1 className="h1">Set it up.</h1><p className="lede">Builders register, form teams and submit one project before your deadline. Judges score against your rubric.</p></div>
        <HostLimitsNote />

        <fieldset className="card stack" style={{ margin: 0 }}>
          <legend className="sr-only">Basics</legend>
          <Label>01 · Basics</Label>
          <Field label="Hackathon name" error={errors.title}><input type="text" value={f.title} onChange={set('title')} maxLength={120} /></Field>
          <Field label="What's it about" hint="Theme, prizes, rules. Plain text, line breaks kept."><textarea value={f.description} onChange={set('description')} /></Field>
          <Field label="Hosted by"><input type="text" value={f.organisation} onChange={set('organisation')} /></Field>
          <Toggle label="Publish now" hint="Off = save as a draft that builders can't see yet." checked={f.publish} onChange={(v) => setF({ ...f, publish: v })} />
        </fieldset>

        <fieldset className="card stack" style={{ margin: 0 }}>
          <Label>02 · Dates</Label>
          <div className="grid2">
            <Field label="Registration opens"><input type="datetime-local" value={f.regOpens} onChange={set('regOpens')} /></Field>
            <Field label="Registration closes" error={errors.regCloses}><input type="datetime-local" value={f.regCloses} onChange={set('regCloses')} /></Field>
          </div>
          <Field label="Submission deadline" hint="Submissions are refused after this moment." error={errors.deadline}><input type="datetime-local" value={f.deadline} onChange={set('deadline')} /></Field>
        </fieldset>

        <fieldset className="card stack" style={{ margin: 0 }}>
          <Label>03 · Teams</Label>
          <Field label="Who can take part">
            <select value={f.participation} onChange={set('participation')}>
              <option value="both">Solo or in teams</option><option value="team">Teams only</option><option value="individual">Solo only</option>
            </select>
          </Field>
          {f.participation !== 'individual' && (
            <div className="grid2">
              <Field label="Min team size" error={errors.team}><input type="number" min={1} max={20} value={f.minTeam} onChange={set('minTeam')} /></Field>
              <Field label="Max team size"><input type="number" min={1} max={20} value={f.maxTeam} onChange={set('maxTeam')} /></Field>
            </div>
          )}
          <Toggle label="Approve registrations automatically" hint="Off = you review every registration before they can submit." checked={f.autoApprove} onChange={(v) => setF({ ...f, autoApprove: v })} />
        </fieldset>

        <fieldset className="card stack" style={{ margin: 0 }}>
          <div className="spread"><Label>04 · Rubric</Label><span className="mono soft">Total {total} points</span></div>
          <p className="soft small">Points are the weights: a 40-point criterion counts twice as much as a 20-point one.</p>
          {rubric.map((c, i) => (
            <div key={i} className="hrow" style={{ flexWrap: 'nowrap' }}>
              <input type="text" aria-label={`Criterion ${i + 1} name`} value={c.name} onChange={(e) => setRubric(rubric.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))} />
              <input type="number" aria-label={`Criterion ${i + 1} points`} min={1} max={100} value={c.max_points} style={{ maxWidth: 96 }} onChange={(e) => setRubric(rubric.map((x, j) => (j === i ? { ...x, max_points: Number(e.target.value) } : x)))} />
              <button type="button" className="btn xs" onClick={() => setRubric(rubric.filter((_, j) => j !== i))} disabled={rubric.length <= 1} aria-label={`Remove ${c.name || 'criterion'}`}>Remove</button>
            </div>
          ))}
          {errors.rubric && <span className="msg" style={{ color: 'var(--red)', fontWeight: 600 }}>{errors.rubric}</span>}
          <div><button type="button" className="btn sm" onClick={() => setRubric([...rubric, { name: '', max_points: 10 }])}>Add criterion</button></div>
        </fieldset>

        <div className="card dashed stack">
          <Label>What builders submit</Label>
          <div className="rows">{SUBMISSION_FIELDS.map((s) => <Row key={s.id} k={s.label} v={s.required ? 'Required' : 'Optional'} />)}</div>
        </div>

        <ErrorNote error={error} />
        <div className="hrow"><button className="btn g" disabled={busy}>{busy ? 'Creating…' : 'Create hackathon'}</button><Link to="/h/host" className="btn">Cancel</Link></div>
      </form>
    </Shell>
  );
}

/* ═══════════════ Manage ═══════════════ */

export function HostManage() {
  return <NeedHost><HostManageInner /></NeedHost>;
}

type Tab = 'overview' | 'registrations' | 'submissions' | 'judges' | 'results';

function HostManageInner() {
  const { id = '' } = useParams();
  const [tab, setTab] = useState<Tab>('overview');
  const [ev, setEv] = useState<any>(null);
  const [roster, setRoster] = useState<any>(null);
  const [subs, setSubs] = useState<any[]>([]);
  const [judges, setJudges] = useState<any[]>([]);
  const [error, setError] = useState<unknown>(null);

  const load = useCallback(async () => {
    try {
      const [d, r, s, j] = await Promise.all([
        api.get(`/api/v1/institution/events/${id}/details`),
        api.get(`/api/v1/registration/events/${id}/roster`),
        api.get(`/api/v1/stages/events/${id}/submissions`),
        api.get('/api/judges'),
      ]);
      setEv(d?.event || d);
      setRoster(r);
      setSubs((s?.submissions || []).filter((x: any) => String(x.stage_type || '').toUpperCase() === STAGE_TYPES.submission));
      setJudges((Array.isArray(j) ? j : []).filter((x: any) => String(x.event_id) === id));
    } catch (e) { setError(e); }
  }, [id]);
  useEffect(() => { load(); }, [load]);

  if (error) return <Shell><div className="sec"><ErrorNote error={error} /></div></Shell>;
  if (!ev) return <Shell><div className="sec"><Loading lines={5} /></div></Shell>;
  const stats = roster?.stats || {};
  const tabs: [Tab, string, number | null][] = [
    ['overview', 'Overview', null], ['registrations', 'Registrations', stats.total ?? null],
    ['submissions', 'Submissions', subs.length], ['judges', 'Judges', judges.length], ['results', 'Results', null],
  ];
  return (
    <Shell>
      <section className="sec stack">
        <Link to="/h/host" className="soft small">← Your hackathons</Link>
        <div className="spread"><h1 className="h1">{ev.title}</h1><Link className="btn sm" to={`/h/${id}`}>View as builder</Link></div>
        <ReviewBanner ev={ev} />
        <div className="tabs" role="tablist">
          {tabs.map(([k, t, n]) => (
            <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)}>{t}{n !== null && <span className="count">{n}</span>}</button>
          ))}
        </div>
      </section>
      <section className="sec" style={{ paddingTop: 28 }}>
        {tab === 'overview' && <Overview id={id} ev={ev} stats={stats} subs={subs} judges={judges} />}
        {tab === 'registrations' && <Registrations id={id} roster={roster} onChange={load} />}
        {tab === 'submissions' && <Submissions id={id} subs={subs} teamNames={Object.fromEntries((roster?.roster?.teams || []).map((t: any) => [t.team_id, t.team_name]))} />}
        {tab === 'judges' && <Judges id={id} judges={judges} subs={subs} onChange={load} />}
        {tab === 'results' && <Results id={id} />}
      </section>
    </Shell>
  );
}

function Overview({ id, ev, stats, subs, judges }: { id: string; ev: any; stats: any; subs: any[]; judges: any[] }) {
  const sub = (ev.stages || []).find((s: Stage) => String(s.type).toUpperCase() === STAGE_TYPES.submission);
  const reg = (ev.stages || []).find((s: Stage) => String(s.type).toUpperCase() === STAGE_TYPES.registration);
  const link = appUrl(`/h/${id}`);
  const now = useNow(60_000);
  const closed = parseStageDate(stageEnd(sub))?.getTime() ?? Infinity;
  return (
    <div className="grid2" style={{ alignItems: 'start' }}>
      <div className="stack lg">
        <div className="card stack">
          <Label>Share this link with builders</Label>
          <div className="hrow"><span className="mono" style={{ overflowWrap: 'anywhere' }}>{link}</span><CopyButton text={link} /></div>
        </div>
        <div className="grid2">
          <Stat n={stats.total ?? 0} label="registered" />
          <Stat n={stats.pending ?? 0} label="awaiting approval" />
          <Stat n={subs.length} label="submissions" />
          <Stat n={judges.length} label="judges" />
        </div>
      </div>
      <div className="card">
        <div className="rows">
          <Row k="Status" v={<Chip kind={String(ev.status).toUpperCase() === 'LIVE' ? 'g' : 'd'}>{ev.status || 'DRAFT'}</Chip>} />
          <Row k="Registration closes" v={fmtStageDate(stageEnd(reg))} />
          <Row k="Submission deadline" v={fmtStageDate(stageEnd(sub))} tone={closed < now ? 'red' : undefined} />
          <Row k="Team size" v={ev.participationType === 'individual' ? 'Solo only' : `${ev.minTeamSize}–${ev.maxTeamSize}`} />
          <Row k="Approval" v={reg?.auto_approve ? 'Automatic' : 'You review each one'} />
          <Row k="Rubric" v={(ev.judging_criteria || []).map((c: Criterion) => `${c.name} ${c.max_points}`).join(' · ') || '—'} />
        </div>
      </div>
    </div>
  );
}

const Stat = ({ n, label }: { n: number; label: string }) => (
  <div className="card flat"><div className="num" style={{ fontSize: 'clamp(2.4rem,5vw,3.4rem)', lineHeight: 1 }}>{n}</div><div className="soft small">{label}</div></div>
);

const regChip = (s: string) => {
  const v = String(s || '').toUpperCase();
  if (v === 'APPROVED') return <Chip kind="g">Approved</Chip>;
  if (v === 'REJECTED') return <Chip kind="r">Rejected</Chip>;
  if (v === 'WAITLISTED') return <Chip kind="d">Waitlist</Chip>;
  return <Chip kind="d">Pending</Chip>;
};

function Registrations({ id, roster, onChange }: { id: string; roster: any; onChange: () => void }) {
  const { busy, error, run } = useAction();
  const groups: { key: string; title: string; members: any[] }[] = [
    ...(roster?.roster?.teams || []).map((t: any) => ({ key: t.team_id, title: t.team_name, members: t.members || [] })),
    ...((roster?.roster?.solos || []).length ? [{ key: 'solos', title: 'Solo builders', members: roster.roster.solos }] : []),
  ];
  const isPending = (m: any) => String(m.status).toUpperCase() === 'PENDING_APPROVAL';
  // Groups that need a decision come first
  groups.sort((a, b) => Number(b.members.some(isPending)) - Number(a.members.some(isPending)));
  const pending = groups.flatMap((g) => g.members).filter(isPending);
  const setStatus = (regId: string, status: string) => api.patch(`/api/v1/registration/events/${id}/participants/${regId}/status`, { status_update: status });
  if (!groups.length) return <Note kind="d">No registrations yet. Share the builder link from Overview.</Note>;
  return (
    <div className="stack lg">
      <div className="spread">
        <p className="soft">{pending.length ? `${pending.length} waiting for you.` : 'Everyone has been reviewed.'}</p>
        {pending.length > 0 && (
          <button className="btn g sm" disabled={busy} onClick={() => run(async () => { for (const m of pending) await setStatus(m._id, 'APPROVED'); onChange(); })}>
            {busy ? 'Approving…' : `Approve all ${pending.length}`}
          </button>
        )}
      </div>
      <ErrorNote error={error} />
      {groups.map((g) => (
        <div key={g.key} className="card">
          <Label>{g.title}</Label>
          <div className="reglist" style={{ marginTop: 8 }}>
            {g.members.map((m: any) => (
              <div key={m._id} className="regrow">
                <div><b>{m.name || m.profile_snapshot?.full_name}</b><div className="soft small" style={{ overflowWrap: 'anywhere' }}>{m.email}</div></div>
                <div className="small">{m.profile_snapshot?.college || '—'}</div>
                <div>{regChip(m.status)}</div>
                <div className="hrow" style={{ justifyContent: 'flex-end', gap: 8 }}>
                  {String(m.status).toUpperCase() !== 'APPROVED' && <button className="btn xs" disabled={busy} onClick={() => run(async () => { await setStatus(m._id, 'APPROVED'); onChange(); })}>Approve</button>}
                  {String(m.status).toUpperCase() !== 'REJECTED' && <button className="btn xs red" disabled={busy} onClick={() => run(async () => { await setStatus(m._id, 'REJECTED'); onChange(); })}>Reject</button>}
                </div>
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

function linkCell(v: any) {
  return typeof v === 'string' && /^https?:\/\//i.test(v)
    ? <a href={v} target="_blank" rel="noreferrer noopener">{v.replace(/^https?:\/\/(www\.)?/, '').slice(0, 40)}</a> : <span className="soft">—</span>;
}

function Submissions({ id, subs, teamNames }: { id: string; subs: any[]; teamNames: Record<string, string> }) {
  const { error, run } = useAction();
  if (!subs.length) return <Note kind="d">No submissions yet.</Note>;
  return (
    <div className="stack">
      <ErrorNote error={error} />
      <div className="scroll-x">
        <table className="tbl">
          <thead><tr><th>Project</th><th>Links</th><th className="hide-sm">Submitted</th><th>Judges</th></tr></thead>
          <tbody>
            {subs.map((s) => (
              <tr key={s._id}>
                <td><b>{s.data?.project_title || s.project_title || 'Untitled'}</b><div className="soft small">{s.team_name || teamNames[s.team_id] || ''}</div>
                  {s.data?.description && <div className="small" style={{ maxWidth: 380, marginTop: 4 }}>{String(s.data.description).slice(0, 160)}</div>}</td>
                <td className="small"><div>{linkCell(s.data?.repo)}</div><div>{linkCell(s.data?.demo)}</div>
                  {s.data?.deck && <button className="linkbtn small" onClick={() => run(() => openFile(`/api/v1/institution/events/${id}/stage-submissions/${s._id}/file/deck`, s.data.deck.filename || 'deck.pdf'))}>Open deck</button>}</td>
                <td className="hide-sm small">{fmtDate(s.last_updated_at || s.submitted_at)}</td>
                <td>{(s.assigned_judges || []).length ? <Chip kind="gs">{s.assigned_judges.length}</Chip> : <Chip kind="d">None</Chip>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function Judges({ id, judges, subs, onChange }: { id: string; judges: any[]; subs: any[]; onChange: () => void }) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [msg, setMsg] = useState<string | null>(null);
  const { busy, error, run } = useAction();
  const assignedTo = (jid: string) => subs.filter((s) => (s.assigned_judges || []).some((a: any) => String(a.judge_id) === jid)).length;
  return (
    <div className="grid2" style={{ alignItems: 'start' }}>
      <form className="card stack" onSubmit={(e) => {
        e.preventDefault();
        run(async () => {
          const r = await api.post(`/api/v1/institution/events/${id}/judges`, { name: name.trim(), email: email.trim().toLowerCase() });
          setMsg(r?.status === 'exists' ? `${email} is already a judge here.` : r?.email_sent === false
            ? `Saved. The email didn't go out; send them this link: ${r?.judge?.evaluation_url || ''}` : `Invitation emailed to ${email}.`);
          setName(''); setEmail(''); onChange();
        });
      }}>
        <Label>Invite a judge</Label>
        <Field label="Name"><input type="text" value={name} onChange={(e) => setName(e.target.value)} /></Field>
        <Field label="Email" hint="They sign in (or sign up as a judge) with this email."><input type="email" value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
        <div><button className="btn g sm" disabled={busy || !email.includes('@') || !name.trim()}>Send invitation</button></div>
        {msg && <Note kind="g">{msg}</Note>}
        <ErrorNote error={error} />
      </form>
      <div className="stack">
        {!judges.length && <Note kind="d">No judges yet.</Note>}
        {judges.map((j) => {
          const jid = String(j._id || j.id);
          const n = assignedTo(jid);
          const st = String(j.status || '').toUpperCase();
          return (
            <div key={jid} className="card stack">
              <div className="spread"><div><b>{j.name || j.email}</b><div className="soft small">{j.email}</div></div>
                <Chip kind={st === 'ACCEPTED' ? 'g' : st === 'DECLINED' ? 'r' : 'd'}>{st === 'ACCEPTED' ? 'Accepted' : st === 'DECLINED' ? 'Declined' : 'Invited'}</Chip></div>
              <div className="spread">
                <span className="soft small">{n} of {subs.length} submissions assigned</span>
                <button className="btn xs" disabled={busy || !subs.length || n === subs.length || st === 'DECLINED'}
                  onClick={() => run(async () => { await api.post('/api/judges/assign', { judge_id: jid, submission_ids: subs.map((s) => s._id) }); onChange(); })}>
                  Assign all submissions
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function Results({ id }: { id: string }) {
  const [data, setData] = useState<any>(null);
  const [off, setOff] = useState(false);
  const [limit, setLimit] = useState('');
  const [issued, setIssued] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const { busy, error, run } = useAction();
  const load = useCallback(() => {
    api.get(`/api/v1/organizer/events/${id}/results`).then(setData).catch((e) => { if (e instanceof ApiError && e.status === 404) setOff(true); else setData({ error: e }); });
  }, [id]);
  useEffect(() => { load(); }, [load]);
  const rows: any[] = useMemo(() => data?.rankings || [], [data]);
  const isScored = (r: any) => r.criteria_scores && Object.keys(r.criteria_scores).length > 0;
  const unscored = rows.filter((r) => !isScored(r)).length;
  if (off) return <Note kind="r">Publishing results is turned off on the server. Set ORGANIZER_PUBLISH_RESULTS=on (see DEPLOY.md).</Note>;
  if (!data) return <Loading />;
  if (data.error) return <ErrorNote error={data.error} />;
  const published = !!data.event?.published;
  return (
    <div className="stack lg">
      <div className="spread">
        <div className="stack">
          <h2 className="h2">{published ? 'Published.' : 'Review, then publish.'}</h2>
          <p className="soft">{rows.length - unscored} of {rows.length} entries scored. Publishing freezes the ranking and tells every participant.</p>
        </div>
        {published ? <Link className="btn" to={`/h/results/${id}`}>Open public results</Link>
          : confirming ? (
            <div className="hrow">
              <span className="small"><b>Publish now?</b> Everyone is notified and the ranking is frozen.{unscored > 0 && <> <span style={{ color: 'var(--red)' }}>{unscored} {unscored === 1 ? "entry hasn't" : "entries haven't"} been scored and will rank last.</span></>}</span>
              <button className="btn g" disabled={busy} onClick={() => run(async () => { await api.post(`/api/v1/organizer/events/${id}/results/publish`); setConfirming(false); load(); })}>
                {busy ? 'Publishing…' : 'Yes, publish'}
              </button>
              <button className="btn" disabled={busy} onClick={() => setConfirming(false)}>Not yet</button>
            </div>
          ) : (
            <button className="btn g" disabled={!data.can_publish || !rows.length} onClick={() => setConfirming(true)}>Publish results</button>
          )}
      </div>
      <ErrorNote error={error} />
      {!rows.length ? <Note kind="d">No scored entries yet. Assign judges and let them score first.</Note> : (
        <div className="scroll-x">
          <table className="tbl">
            <thead><tr><th>#</th><th>Entry</th><th className="hide-sm">Project</th><th style={{ textAlign: 'right' }}>Score</th></tr></thead>
            <tbody>{rows.map((r) => (
              <tr key={`${r.rank}-${r.name}`}>
                <td className="rank">{r.rank}</td>
                <td><b>{r.name}</b><div className="soft small">{r.lead_name}{r.college ? ` · ${r.college}` : ''}</div></td>
                <td className="hide-sm">{r.project_title || '—'}</td>
                <td style={{ textAlign: 'right' }}>{isScored(r) ? <span className="num">{Number(r.total_score || 0).toFixed(1)}</span> : <Chip kind="d">Not scored</Chip>}</td>
              </tr>))}</tbody>
          </table>
        </div>
      )}
      {published && (
        <div className="card stack">
          <Label>Certificates</Label>
          <p className="soft small">Issues a certificate to every member of the top entries. Each gets a public verification link.</p>
          <div className="hrow">
            <Field label="Top how many entries"><input type="number" min={1} placeholder={`All ${rows.length}`} value={limit} onChange={(e) => setLimit(e.target.value)} style={{ maxWidth: 160 }} /></Field>
            <button className="btn g sm" style={{ alignSelf: 'end' }} disabled={busy}
              onClick={() => run(async () => { const r = await api.post(`/api/v1/institution/events/${id}/certificates/issue-ranked`, { limit: Number(limit) || rows.length, send_email: true }); setIssued(`${r?.certificates_issued ?? 0} certificates issued.`); })}>
              Issue certificates
            </button>
          </div>
          {issued && <Note kind="g">{issued}</Note>}
          <div><button className="linkbtn small" onClick={() => run(() => openFile(`/api/v1/institution/leaderboard/${id}/export-pdf`, 'leaderboard.pdf'))}>Download leaderboard PDF</button></div>
        </div>
      )}
    </div>
  );
}
