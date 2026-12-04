import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { API_BASE_URL } from '../apiConfig';
import { useAuth } from '../AuthContext';
import { api, appUrl, readAsDataUrl, Stage, StageField, stageEnd, STAGE_TYPES } from './api';
import {
  Chip, CopyButton, Countdown, ErrorNote, Field, fmtDate, Label, Loading, Note, parseDate, Row, Shell, useAction, useNow, parseStageDate, fmtStageDate } from './ui';
import { Item, Stamp } from '../components/receipt';
import { EventPass, Leaderboard, Podium, ProgressReceipt, ShareCert } from '../components/receipt/hack';
import { HostBadge } from './trust';

type TeamMe = { participant?: any; team?: any } | null;
type Sub = { status: string; data: Record<string, any> | null; submitted_at?: string; can_edit?: boolean } | null;

const MAX_FILE_MB = 10;

export default function BuilderHack() {
  const { id = '' } = useParams();
  const { search } = useLocation();
  const inviteCode = new URLSearchParams(search).get('code') || '';
  const { user, role } = useAuth() as any;
  const now = useNow(30_000);

  const [event, setEvent] = useState<any>(null);
  const [stages, setStages] = useState<Stage[]>([]);
  const [teamMe, setTeamMe] = useState<TeamMe>(null);
  const [sub, setSub] = useState<Sub>(null);
  const [results, setResults] = useState<any>(null);
  const [cert, setCert] = useState<any>(null);
  const [loadError, setLoadError] = useState<unknown>(null);
  const [loading, setLoading] = useState(true);

  const regStage = stages.find((s) => String(s.type).toUpperCase() === STAGE_TYPES.registration);
  const subStage = stages.find((s) => String(s.type).toUpperCase() === STAGE_TYPES.submission);
  const regEnd = parseStageDate(stageEnd(regStage) || event?.registrationDeadline);
  const subEnd = parseStageDate(stageEnd(subStage));
  const regOpen = !regEnd || regEnd.getTime() > now;
  const subOpen = !subEnd || subEnd.getTime() > now;

  // After logout, ignore the signed-in builder's team data still held in state
  const participant = (user && teamMe?.participant) || null;
  const team = (user && teamMe?.team) || null;
  const registered = !!participant;
  const approval = String(participant?.status || '').toLowerCase(); // pending | registered | rejected
  const approved = registered && !['pending', 'rejected', 'waitlisted'].includes(approval);
  const submitted = sub?.status === 'found' || sub?.status === 'submitted';
  const isOwner = role === 'institution' && event && String(user?.institution_id || '') === String(event.institution_id || '');

  const load = useCallback(async () => {
    setLoadError(null);
    try {
      const [ev, st] = await Promise.all([api.get(`/api/v1/events/${id}`), api.get(`/api/v1/stages/events/${id}/stages`)]);
      const list: Stage[] = (st?.stages || st || []).map((s: any, i: number) => {
        // Listed stages may omit config; take fields from the event document
        const raw = (ev?.stages || [])[i] || {};
        return { ...raw, ...s, config: s.config && Object.keys(s.config).length ? s.config : raw.config };
      });
      setEvent(ev);
      setStages(list);
      setResults(await api.maybe(`/api/results/${id}`));
      if (!user) {
        setTeamMe(null); setSub(null); setCert(null);
      } else {
        const tm = await api.maybe(`/api/teams/me?event_id=${encodeURIComponent(id)}`);
        setTeamMe(tm && (tm.participant || tm.team) ? tm : null);
        const s = list.find((x) => String(x.type).toUpperCase() === STAGE_TYPES.submission);
        if (tm?.participant && s) {
          const q = tm?.team?._id ? `?team_id=${encodeURIComponent(tm.team._id)}` : '';
          setSub(await api.maybe(`/api/v1/stages/events/${id}/stages/${s.id}/submission${q}`));
        }
        setCert(await api.maybe(`/api/v1/events/${id}/certificates/${encodeURIComponent(user.user_id)}`));
      }
    } catch (e) {
      setLoadError(e);
    } finally {
      setLoading(false);
    }
  }, [id, user]);

  useEffect(() => { load(); }, [load]);

  if (loading) return <Shell><div className="sec"><Loading lines={5} /></div></Shell>;
  if (loadError || !event) {
    return (
      <Shell wide={false}>
        <div className="center-page"><div className="stack" style={{ textAlign: 'center' }}>
          <h1 className="h2">Hackathon not found.</h1>
          <p className="lede">The link may be wrong, or the organizer hasn't published it yet.</p>
          <ErrorNote error={loadError} />
        </div></div>
      </Shell>
    );
  }

  const status = !registered ? null
    : approval === 'rejected' ? <Chip kind="r">Not accepted</Chip>
    : !approved ? <Chip kind="d">Awaiting approval</Chip>
    : submitted ? <Chip kind="g">Submitted</Chip>
    : <Chip kind="gs">Registered</Chip>;

  return (
    <Shell>
      <section className="grid gap-8 pt-8 pb-10 lg:grid-cols-[minmax(0,1.4fr)_minmax(300px,0.9fr)] lg:items-start lg:pt-12">
        <div className="min-w-0">
          <p className="r-eyebrow">Hackathon{event.organisation ? ` · ${event.organisation}` : ''}</p>
          <h1 className="r-display mt-4 text-[clamp(2.4rem,6.4vw,5.4rem)] [overflow-wrap:anywhere]">{event.title}</h1>
          <div className="mt-4"><HostBadge eventId={String(id)} organisation={event.organisation} /></div>
          {event.description && <p className="r-lede mt-5" style={{ whiteSpace: 'pre-line' }}>{event.description}</p>}
          <div className="mt-5 flex flex-wrap items-center gap-2">
            {status}
            {results && <Chip kind="g">Results are out</Chip>}
            {isOwner && <Link className="r-btn sm" to={`/h/host/${id}`}>Manage this hackathon</Link>}
            {results && <Link className="r-btn sm" to={`/h/results/${id}`}>Full results</Link>}
          </div>
        </div>
        <EventPass event={event} title={results ? 'Status' : subOpen ? 'Submissions close in' : 'Submissions'}>
          {results ? <span className="r-h2 r-proof text-[2rem]">Results are out</span>
            : subEnd ? (subOpen ? <Countdown to={subEnd} label="until submissions close" /> : <span className="r-h2 text-[2rem]" style={{ color: 'var(--r-claim)' }}>Closed</span>)
            : <span className="r-lede">No deadline set</span>}
          <div className="grid gap-1.5" style={{ fontFamily: 'var(--r-mono)', fontSize: 13.5 }}>
            <Item k="Deadline" v={fmtStageDate(stageEnd(subStage))} />
            <Item k="Registration closes" v={fmtStageDate(stageEnd(regStage) || event.registrationDeadline)} />
            <Item k="Team size" v={teamSizeText(event)} />
            {event.judging_criteria?.length ? <Item k="Judged on" v={event.judging_criteria.map((c: any) => c.name).join(', ')} /> : null}
          </div>
        </EventPass>
      </section>

      {results ? <ResultsBlock results={results} cert={cert} team={team} user={user} /> : null}

      <div className="r-event-grid pb-16">
      <section className="steps min-w-0" aria-label="Your progress">
        <Step n={1} title="Register" done={registered} >
          {!user ? (
            <SignInPrompt id={id} code={inviteCode} />
          ) : registered ? (
            <RegisteredNote approval={approval} approved={approved} event={event} />
          ) : !subOpen ? (
            <Note kind="r">This hackathon closed for submissions on {fmtStageDate(stageEnd(subStage))}. Registration is over.</Note>
          ) : !regOpen ? (
            <Note kind="r">Registration closed on {fmtStageDate(stageEnd(regStage) || event.registrationDeadline)}.</Note>
          ) : (
            <RegisterForm id={id} event={event} user={user} initialCode={inviteCode} onDone={load} />
          )}
        </Step>

        {event.participationType !== 'individual' && (
          <Step n={2} title="Team" done={!!team && (team.members?.length || 0) >= minTeam(event)} locked={!registered}>
            {!registered ? <p className="soft">Register first. You can create a team, join one with a code, or go solo.</p>
              : team ? <TeamPanel id={id} team={team} user={user} event={event} canInvite={regOpen && !results} regOpen={regOpen} />
              : <JoinLater id={id} onDone={load} initialCode={inviteCode} />}
          </Step>
        )}

        <Step n={event.participationType === 'individual' ? 2 : 3} title="Submit your project" done={submitted} locked={!approved}>
          {!registered ? <p className="soft">Register first.</p>
            : !approved ? <p className="soft">You can submit once the organizer approves your registration.</p>
            : !subStage ? <Note kind="d">The organizer hasn't opened submissions yet.</Note>
            : <SubmissionBlock id={id} stage={subStage} sub={sub} team={team} open={subOpen} deadline={stageEnd(subStage)} onDone={load} />}
        </Step>

        <Step n={event.participationType === 'individual' ? 3 : 4} title="Results" done={!!results} locked={!results}>
          {results ? <p>Results are published above{cert ? ', and your certificate is ready.' : '.'}</p>
            : <p className="soft">Judges score every project against the rubric. Results and certificates appear here once the organizer publishes them.</p>}
        </Step>
      </section>
      <div className="r-sticky hidden lg:block">
        <ProgressReceipt
          done={!!results && submitted}
          items={[
            { k: 'Registered', v: registered ? (approved ? '✓' : 'pending') : '—', ok: approved },
            ...(event.participationType !== 'individual' ? [{ k: 'Team', v: team ? `${team.members?.length || 1}/${team.size_max ?? event.maxTeamSize ?? '?'}` : registered ? 'solo' : '—', ok: !!team || (registered && event.participationType !== 'team') }] : []),
            { k: 'Project submitted', v: submitted ? '✓' : '—', ok: submitted },
            { k: 'Result', v: results ? (cert ? 'certificate ✓' : '✓') : 'awaiting', ok: !!results },
          ]}
        />
      </div>
      </div>
    </Shell>
  );
}

function teamSizeText(ev: any) {
  if (ev.participationType === 'individual') return 'Solo only';
  const min = Number(ev.minTeamSize ?? ev.min_team_size ?? 1);
  const max = Number(ev.maxTeamSize ?? ev.max_team_size ?? 1);
  return min === max ? `${max}` : `${min}–${max} people`;
}
const minTeam = (ev: any) => Number(ev.minTeamSize ?? ev.min_team_size ?? 1);

function Step({ n, title, done, locked, children }: { n: number; title: string; done?: boolean; locked?: boolean; children: React.ReactNode }) {
  return (
    <div className={`step ${done ? 'done' : ''} ${locked && !done ? 'lock' : ''}`}>
      <div className="n" aria-hidden="true">{done ? '✓' : String(n).padStart(2, '0')}</div>
      <div className="stack">
        <h2 className="h3">{title}</h2>
        {children}
      </div>
    </div>
  );
}

function SignInPrompt({ id, code }: { id: string; code: string }) {
  const next = encodeURIComponent(`/h/${id}${code ? `?code=${code}` : ''}`);
  return (
    <div className="stack">
      <p>Create a STUDLYF account (or log in) to register. It takes a minute; you'll verify your email.</p>
      <div className="hrow">
        <Link className="btn g" to={`/signup?next=${next}`}>Sign up to register</Link>
        <Link className="btn" to={`/login?next=${next}`}>I have an account</Link>
      </div>
    </div>
  );
}

function RegisteredNote({ approval, approved, event }: { approval: string; approved: boolean; event: any }) {
  if (approval === 'rejected') return <Note kind="r">The organizer didn't accept this registration. Contact {event.organisation || 'the organizer'} if you think that's a mistake.</Note>;
  if (!approved) return <Note kind="d">You're registered. The organizer reviews every registration; you'll be able to submit once you're approved.</Note>;
  return <Note kind="g">You're in. Registration confirmed.</Note>;
}

function RegisterForm({ id, event, user, initialCode, onDone }: { id: string; event: any; user: any; initialCode: string; onDone: () => void }) {
  const soloOnly = event.participationType === 'individual';
  const teamOnly = event.participationType === 'team';
  const [mode, setMode] = useState<'solo' | 'create' | 'join'>(initialCode ? 'join' : soloOnly ? 'solo' : teamOnly ? 'create' : 'solo');
  const [form, setForm] = useState({ full_name: user.full_name || '', phone: '', college: user.college_name || '', graduation_year: user.graduation_year || '' });
  const [teamName, setTeamName] = useState('');
  const [code, setCode] = useState(initialCode);
  const [teamNote, setTeamNote] = useState<string | null>(null);
  const { busy, error, setError, run } = useAction();
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, [k]: e.target.value });

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.full_name.trim() || !form.phone.trim() || !form.college.trim()) { setError('Name, phone and college are required.'); return; }
    if (mode === 'create' && !teamName.trim()) { setError('Give your team a name.'); return; }
    if (mode === 'join' && !code.trim()) { setError('Enter the invite code your team leader shared.'); return; }
    run(async () => {
      const team = mode === 'solo' ? { team_action: 'INDIVIDUAL', team_payload: 'solo' }
        : mode === 'create' ? { team_action: 'CREATE', team_payload: teamName.trim() }
        : { team_action: 'JOIN', team_payload: code.trim() };
      const res = await api.post(`/api/v1/registration/events/${id}/apply`, {
        profile_data: { ...form, email: user.email }, custom_answers: {}, ...team,
      });
      if (res?.team_error) setTeamNote(`You're registered, but the team step didn't work: ${res.team_error}. You can try again below.`);
      onDone();
    });
  };

  const choices = [
    !teamOnly && { k: 'solo' as const, t: 'Solo', d: 'Build on your own.' },
    !soloOnly && { k: 'create' as const, t: 'Create team', d: "You lead; invite others with a code." },
    !soloOnly && { k: 'join' as const, t: 'Join team', d: 'Use the code your leader shared.' },
  ].filter(Boolean) as { k: 'solo' | 'create' | 'join'; t: string; d: string }[];

  return (
    <form className="stack lg" onSubmit={submit} noValidate>
      <div className="grid2">
        <Field label="Full name"><input type="text" value={form.full_name} onChange={set('full_name')} autoComplete="name" required /></Field>
        <Field label="Phone"><input type="tel" value={form.phone} onChange={set('phone')} autoComplete="tel" inputMode="tel" required /></Field>
        <Field label="College or company"><input type="text" value={form.college} onChange={set('college')} autoComplete="organization" required /></Field>
        <Field label="Graduation year" hint="Optional"><input type="number" value={form.graduation_year} onChange={set('graduation_year')} min={1980} max={2040} /></Field>
      </div>
      {choices.length > 1 && (
        <div className="seg" role="group" aria-label="How are you participating?">
          {choices.map((c) => (
            <button key={c.k} type="button" aria-pressed={mode === c.k} aria-label={`${c.t}: ${c.d}`} onClick={() => setMode(c.k)}><b>{c.t}</b><span>{c.d}</span></button>
          ))}
        </div>
      )}
      {mode === 'create' && <Field label="Team name"><input type="text" value={teamName} onChange={(e) => setTeamName(e.target.value)} maxLength={60} /></Field>}
      {mode === 'join' && <Field label="Invite code"><input type="text" className="code" value={code} onChange={(e) => setCode(e.target.value)} autoCapitalize="characters" /></Field>}
      {teamNote && <Note kind="r">{teamNote}</Note>}
      <ErrorNote error={error} />
      <div><button className="btn g" disabled={busy}>{busy ? 'Registering…' : 'Register'}</button></div>
    </form>
  );
}

function JoinLater({ id, onDone, initialCode }: { id: string; onDone: () => void; initialCode: string }) {
  const [code, setCode] = useState(initialCode);
  const { busy, error, run } = useAction();
  return (
    <div className="stack">
      <p className="soft">You're registered without a team. Join one with an invite code, or keep going solo.</p>
      <form className="hrow" onSubmit={(e) => { e.preventDefault(); run(async () => { await api.post('/api/teams/join-by-invite', { code: code.trim() }); onDone(); }); }}>
        <input type="text" className="code" placeholder="INVITE CODE" value={code} onChange={(e) => setCode(e.target.value)} style={{ maxWidth: 260 }} aria-label="Invite code" />
        <button className="btn" disabled={busy || !code.trim()}>{busy ? 'Joining…' : 'Join team'}</button>
      </form>
      <ErrorNote error={error} />
    </div>
  );
}

function TeamPanel({ id, team, user, event, canInvite, regOpen }: { id: string; team: any; user: any; event: any; canInvite: boolean; regOpen: boolean }) {
  const code = team.invite_code || (team.invites || []).filter((i: any) => !i.revoked).slice(-1)[0]?.code || '';
  const link = appUrl(`/h/${id}?code=${code}`);
  const max = Number(team.size_max ?? event.maxTeamSize ?? 1);
  const members: any[] = team.members || [];
  const full = members.length >= max;
  const isLeader = String(team.team_leader_id || team.leader_id) === String(user.user_id);
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState<string | null>(null);
  const { busy, error, run } = useAction();
  return (
    <div className="grid2" style={{ alignItems: 'start' }}>
      <div className="card">
        <div className="spread"><Label>{team.team_name}</Label><Chip kind={full ? 'g' : 'd'}>{members.length}/{max}</Chip></div>
        <div className="rows" style={{ marginTop: 10 }}>
          {members.map((m) => (
            <Row key={m.user_id} k={m.role === 'LEADER' || String(m.user_id) === String(team.team_leader_id) ? 'Leader' : 'Member'} v={m.name || m.email || 'Teammate'} />
          ))}
        </div>
      </div>
      {!canInvite ? (
        <p className="soft">The team is locked now that {regOpen ? 'results are out' : 'registration has closed'}.</p>
      ) : !full ? (
        <div className="stack">
          <p><b>Invite teammates.</b> They register with this code (or open the link).</p>
          <div className="hrow"><span className="mono" style={{ fontSize: 20, letterSpacing: '.18em' }}>{code}</span><CopyButton text={code} label="Copy code" /><CopyButton text={link} label="Copy link" /></div>
          {isLeader && (
            <form className="hrow" onSubmit={(e) => { e.preventDefault(); run(async () => { await api.post('/api/teams/send-invite', { team_id: team._id, invite_email: email.trim(), event_id: id }); setSent(email.trim()); setEmail(''); }); }}>
              <input type="email" placeholder="teammate@email.com" value={email} onChange={(e) => setEmail(e.target.value)} style={{ maxWidth: 280 }} aria-label="Teammate email" />
              <button className="btn sm" disabled={busy || !email.includes('@')}>{busy ? 'Sending…' : 'Email invite'}</button>
            </form>
          )}
          {sent && <Note kind="g">Invite sent to {sent}.</Note>}
          <ErrorNote error={error} />
        </div>
      ) : (
        <Note kind="g">Your team is full. Time to build.</Note>
      )}
    </div>
  );
}

function SubmissionBlock({ id, stage, sub, team, open, deadline, onDone }: { id: string; stage: Stage; sub: Sub; team: any; open: boolean; deadline: string; onDone: () => void }) {
  const fields: StageField[] = useMemo(() => {
    const f = stage.config?.fields || [];
    return f.length ? f : [
      { id: 'repo', label: 'Repository link', type: 'url', required: true },
      { id: 'demo', label: 'Demo link', type: 'url', required: true },
      { id: 'description', label: 'Project description', type: 'textarea', required: true },
    ];
  }, [stage]);
  const existing = sub?.data || {};
  const submitted = sub?.status === 'found' || sub?.status === 'submitted';
  const [editing, setEditing] = useState(!submitted);
  const [values, setValues] = useState<Record<string, any>>(() => Object.fromEntries(fields.map((f) => [fid(f), typeof existing[fid(f)] === 'string' ? existing[fid(f)] : ''])));
  const [files, setFiles] = useState<Record<string, File | null>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const { busy, error, run } = useAction();

  const receiptRef = React.useRef<HTMLDivElement>(null);
  const justSaved = React.useRef(false);
  useEffect(() => { setEditing(!submitted); }, [submitted, sub?.submitted_at]);
  useEffect(() => {
    if (justSaved.current && !editing) {
      justSaved.current = false;
      receiptRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [editing, sub?.submitted_at]);

  if (submitted && !editing) {
    return (
      <div className="max-w-lg" aria-live="polite" ref={receiptRef}>
        <div className="r-receipt r-receipt-shadow">
          <h4>Submission receipt</h4>
          <p className="meta">{team ? team.team_name : 'Solo entry'} · {fmtDate(sub?.submitted_at)}</p>
          <hr />
          {fields.map((f) => <Item key={fid(f)} k={f.label} v={display(existing[fid(f)])} ok={!!existing[fid(f)]} />)}
          <hr />
          <div className="r-total"><span>Status</span><span className="r-proof">Received</span></div>
          <div className="r-barcode" aria-hidden="true" />
          <p className="meta">{String(sub?.submitted_at || '').replace(/\D/g, '').slice(0, 14)}</p>
          <Stamp show className="right-6 top-[44%]">Submitted</Stamp>
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          {open ? <button className="r-btn sm" onClick={() => setEditing(true)}>Update submission</button>
            : <span className="soft small">Submissions closed {fmtStageDate(deadline)}. This is what the judges see.</span>}
          {open && <span className="soft small">You can change it until {fmtStageDate(deadline)}.</span>}
        </div>
      </div>
    );
  }
  if (!open) {
    return <Note kind="r"><b>Submissions closed</b> on {fmtStageDate(deadline)}. Late submissions aren't accepted.</Note>;
  }

  const save = (e: React.FormEvent) => {
    e.preventDefault();
    const errs: Record<string, string> = {};
    for (const f of fields) {
      const k = fid(f);
      const v = f.type === 'file' ? files[k] || existing[k] : String(values[k] || '').trim();
      if (f.required && !v) errs[k] = 'Required';
      if (f.type === 'url' && v && !/^https?:\/\//i.test(String(v))) errs[k] = 'Start with https://';
      const file = files[k];
      if (file && file.size > MAX_FILE_MB * 1024 * 1024) errs[k] = `Max ${MAX_FILE_MB} MB`;
    }
    setErrors(errs);
    if (Object.keys(errs).length) return;
    run(async () => {
      const data: Record<string, any> = {};
      for (const f of fields) {
        const k = fid(f);
        if (f.type === 'file') {
          if (files[k]) data[k] = await readAsDataUrl(files[k]!);
          else if (existing[k]) data[k] = existing[k];
        } else data[k] = String(values[k] || '').trim();
      }
      await api.post(`/api/v1/stages/events/${id}/stages/${stage.id}/submit`, { data, team_id: team?._id || undefined });
      justSaved.current = true;
      onDone();
    });
  };

  return (
    <form className="stack lg" onSubmit={save} noValidate>
      {team && <p className="soft small">You're submitting for <b>{team.team_name}</b>. Anyone on the team can update it until the deadline.</p>}
      {fields.map((f) => {
        const k = fid(f);
        const err = errors[k];
        if (f.type === 'textarea') return <Field key={k} label={f.label} error={err}><textarea value={values[k]} onChange={(e) => setValues({ ...values, [k]: e.target.value })} maxLength={5000} /></Field>;
        if (f.type === 'file') {
          const cur = existing[k]?.filename;
          return (
            <Field key={k} label={`${f.label}${f.required ? '' : ' (optional)'}`} hint={cur ? `Current: ${cur}. Choose a file to replace it.` : `PDF, up to ${MAX_FILE_MB} MB`} error={err}>
              <input type="file" accept={(f.acceptTypes || []).join(',') || undefined} onChange={(e) => setFiles({ ...files, [k]: e.target.files?.[0] || null })} />
            </Field>
          );
        }
        return <Field key={k} label={`${f.label}${f.required ? '' : ' (optional)'}`} error={err}><input type={f.type === 'url' ? 'url' : 'text'} inputMode={f.type === 'url' ? 'url' : undefined} placeholder={f.type === 'url' ? 'https://' : undefined} value={values[k]} onChange={(e) => setValues({ ...values, [k]: e.target.value })} /></Field>;
      })}
      <ErrorNote error={error} />
      <div className="hrow">
        <button className="btn g" disabled={busy}>{busy ? 'Submitting…' : submitted ? 'Save changes' : 'Submit project'}</button>
        {submitted && <button type="button" className="btn" onClick={() => setEditing(false)}>Cancel</button>}
        <span className="soft small">Closes {fmtStageDate(deadline)}</span>
      </div>
    </form>
  );
}

const fid = (f: StageField) => f.id || f.field_id || f.label;

function display(v: any) {
  if (!v) return <span className="soft">—</span>;
  if (typeof v === 'object') return v.filename || 'File attached';
  if (/^https?:\/\//i.test(v)) return <a href={v} target="_blank" rel="noreferrer noopener">{v.replace(/^https?:\/\//, '')}</a>;
  return v.length > 140 ? `${v.slice(0, 140)}…` : v;
}

function ResultsBlock({ results, cert, team, user }: { results: any; cert: any; team: any; user: any }) {
  const rows: any[] = results.results || [];
  const mine = (r: any) => (team && r.team_name === team.team_name) || (!team && r.team_name === user?.full_name);
  const myRow = rows.find(mine);
  return (
    <section className="pb-12" aria-label="Results">
      <p className="r-eyebrow">Results · published {fmtDate(results.event?.published_at, false)}</p>
      <h2 className="r-h2 mt-3">{myRow ? <>You placed <span className="r-proof">#{myRow.rank}</span></> : 'Final standings'}</h2>
      <Podium rows={rows} isMine={mine} />
      <div className="grid gap-8 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] lg:items-start">
        <Leaderboard rows={rows} isMine={mine} limit={10} />
        {cert ? (
          <div className="r-receipt r-receipt-shadow r-cert">
            <h4>Your certificate</h4>
            <p className="meta">{cert.achievement_type || 'Participation'}</p>
            <hr />
            <p className="meta">Issued to</p>
            <p className="r-cert-name">{cert.participant_name}</p>
            <hr />
            <Item k="Certificate" v={cert.certificate_id} ok />
            <div className="r-barcode" aria-hidden="true" />
            <Stamp show className="right-5 top-20">Verified</Stamp>
            <div className="mt-5 grid gap-2">
              <a className="r-btn proof sm justify-center" href={`${API_BASE_URL}/api/v1/institution/download-certificate/${cert.certificate_id}`} target="_blank" rel="noreferrer">Download PDF</a>
              <ShareCert certId={cert.certificate_id} />
            </div>
          </div>
        ) : (
          <div className="r-empty">Certificates appear here once the organizer issues them.</div>
        )}
      </div>
    </section>
  );
}
