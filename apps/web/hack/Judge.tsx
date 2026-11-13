import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { api, Criterion, openFile } from './api';
import { Chip, ErrorNote, Field, fmtDate, Label, Loading, NeedRole, Note, Row, Shell, Stamp, useAction } from './ui';

export default function JudgePortal() {
  return <NeedRole role="judge"><JudgeInner /></NeedRole>;
}

type Assignment = {
  _id: string; event_id: string; team_name?: string; project_title?: string; data?: Record<string, any>;
  submitted_at?: string; last_updated_at?: string; existing_scores?: { scores: Record<string, number>; comments?: string; total_score?: number } | null;
};

function JudgeInner() {
  const [invites, setInvites] = useState<any[] | null>(null);
  const [items, setItems] = useState<Assignment[] | null>(null);
  const [titles, setTitles] = useState<Record<string, string>>({});
  const [open, setOpen] = useState<Assignment | null>(null);
  const [error, setError] = useState<unknown>(null);
  const { busy, error: actErr, run } = useAction();

  const load = useCallback(async () => {
    try {
      const [inv, asg] = await Promise.all([api.get('/api/v1/institution/judge/my-invitations'), api.get('/api/v1/institution/judge/my-assignments?limit=100')]);
      const list: Assignment[] = Array.isArray(asg) ? asg : asg?.assignments || asg?.submissions || [];
      setInvites((Array.isArray(inv) ? inv : []).filter((i) => String(i.status || '').toUpperCase() === 'INVITED'));
      setItems(list);
      const ids = Array.from(new Set(list.map((a) => a.event_id)));
      const pairs = await Promise.all(ids.map(async (eid) => [eid, (await api.maybe(`/api/v1/events/${eid}`))?.title || 'Hackathon'] as const));
      setTitles(Object.fromEntries(pairs));
    } catch (e) { setError(e); }
  }, []);
  useEffect(() => { load(); }, [load]);
  useEffect(() => { window.scrollTo({ top: 0 }); }, [open]);

  const groups = useMemo(() => {
    const m = new Map<string, Assignment[]>();
    (items || []).forEach((a) => m.set(a.event_id, [...(m.get(a.event_id) || []), a]));
    return Array.from(m.entries());
  }, [items]);

  if (open) return <Shell wide={false}><ScoreSheet a={open} title={titles[open.event_id]} onBack={() => { setOpen(null); load(); }} /></Shell>;

  return (
    <Shell>
      <section className="sec stack">
        <Label>Judging</Label>
        <h1 className="h1">Your queue</h1>
        <p className="lede">Open a project, check the links, score it on the rubric. You can change a score until the organizer publishes results.</p>
      </section>
      <section className="sec stack lg">
        <ErrorNote error={error || actErr} />
        {invites && invites.length > 0 && (
          <div className="stack">
            {invites.map((i) => (
              <div key={i._id} className="card spread">
                <div><Label>Invitation</Label><h2 className="h3" style={{ marginTop: 8 }}>{i.event_name || 'Hackathon'}</h2></div>
                <div className="hrow">
                  <button className="btn g sm" disabled={busy} onClick={() => run(async () => { await api.post('/api/v1/institution/judge/respond-invitation', { event_id: i.event_id, accept: true }); load(); })}>Accept</button>
                  <button className="btn sm" disabled={busy} onClick={() => run(async () => { await api.post('/api/v1/institution/judge/respond-invitation', { event_id: i.event_id, accept: false }); load(); })}>Decline</button>
                </div>
              </div>
            ))}
          </div>
        )}
        {!items && !error && <Loading />}
        {items && items.length === 0 && <Note kind="d">Nothing assigned yet. The organizer assigns projects to you once submissions are in.</Note>}
        {groups.map(([eid, list]) => {
          const done = list.filter((a) => a.existing_scores).length;
          return (
            <div key={eid} className="stack">
              <div className="spread"><h2 className="h2">{titles[eid] || 'Hackathon'}</h2><Chip kind={done === list.length ? 'g' : 'd'}>{done}/{list.length} scored</Chip></div>
              <div className="grid3">
                {list.map((a) => (
                  <button key={a._id} className="card" style={{ textAlign: 'left', cursor: 'pointer', font: 'inherit', color: 'inherit', display: 'grid', gap: 10 }} onClick={() => setOpen(a)}>
                    <div className="spread"><span className="mono soft">{a.team_name || 'Entry'}</span>{a.existing_scores ? <Chip kind="g">{Number(a.existing_scores.total_score || 0).toFixed(0)} pts</Chip> : <Chip kind="d">To score</Chip>}</div>
                    <h3 className="h3">{a.data?.project_title || 'Untitled project'}</h3>
                    {a.data?.description && <p className="soft small">{String(a.data.description).slice(0, 120)}{String(a.data.description).length > 120 ? '…' : ''}</p>}
                  </button>
                ))}
              </div>
            </div>
          );
        })}
      </section>
    </Shell>
  );
}

function ScoreSheet({ a, title, onBack }: { a: Assignment; title?: string; onBack: () => void }) {
  const [criteria, setCriteria] = useState<Criterion[] | null>(null);
  const [scores, setScores] = useState<Record<string, number>>({});
  const [comments, setComments] = useState(a.existing_scores?.comments || '');
  const [saved, setSaved] = useState(!!a.existing_scores);
  const { busy, error, run } = useAction();

  useEffect(() => {
    api.get(`/api/v1/institution/judge/criteria/${a.event_id}`).then((list: Criterion[]) => {
      setCriteria(list);
      const prev = a.existing_scores?.scores || {};
      setScores(Object.fromEntries(list.map((c) => [c.name, Number(prev[c.name] ?? 0)])));
    }).catch(() => setCriteria([]));
  }, [a]);

  const total = Object.values(scores).reduce((x, y) => x + (Number(y) || 0), 0);
  const max = (criteria || []).reduce((x, c) => x + Number(c.max_points), 0);
  const d = a.data || {};
  const link = (v: any) => (typeof v === 'string' && /^https?:\/\//i.test(v) ? <a href={v} target="_blank" rel="noreferrer noopener">{v.replace(/^https?:\/\//, '')}</a> : <span className="soft">—</span>);

  return (
    <div className="sec stack lg">
      <button className="linkbtn" onClick={onBack} style={{ justifySelf: 'start' }}>← Back to queue</button>
      <div className="stack">
        <Label>{title || 'Hackathon'} · {a.team_name || 'Entry'}</Label>
        <h1 className="h2">{d.project_title || 'Untitled project'}</h1>
        {d.description && <p style={{ whiteSpace: 'pre-line' }}>{d.description}</p>}
      </div>
      <div className="card">
        <div className="rows">
          <Row k="Repository" v={link(d.repo)} />
          <Row k="Demo" v={link(d.demo)} />
          <Row k="Deck" v={d.deck ? <button className="linkbtn" onClick={() => run(() => openFile(`/api/v1/institution/judge/submissions/${a._id}/file/deck`, d.deck.filename || 'deck.pdf'))}>Open {d.deck.filename || 'deck'}</button> : <span className="soft">—</span>} />
          <Row k="Submitted" v={fmtDate(a.last_updated_at || a.submitted_at)} />
        </div>
      </div>
      {!criteria ? <Loading /> : criteria.length === 0 ? <Note kind="r">This hackathon has no rubric yet. Ask the organizer to add one.</Note> : (
        <form className="card stack lg" onSubmit={(e) => {
          e.preventDefault();
          run(async () => {
            await api.post('/api/v1/institution/judge/score', { submission_id: a._id, event_id: a.event_id, team_id: (a as any).team_id || '', scores, comments });
            setSaved(true);
          });
        }}>
          <div className="spread"><Label>Score</Label>{saved && <Stamp>Scored</Stamp>}</div>
          {criteria.map((c) => (
            <div key={c.name} className="stack" style={{ gap: 8 }}>
              <div className="spread"><b>{c.name}</b><span className="mono">{scores[c.name] ?? 0} / {c.max_points}</span></div>
              <div className="hrow" style={{ flexWrap: 'nowrap' }}>
                <input type="range" min={0} max={c.max_points} step={1} value={scores[c.name] ?? 0} aria-label={`${c.name} score`}
                  onChange={(e) => { setSaved(false); setScores({ ...scores, [c.name]: Number(e.target.value) }); }} />
                <input type="number" min={0} max={c.max_points} value={scores[c.name] ?? 0} style={{ maxWidth: 90 }} aria-label={`${c.name} points`}
                  onChange={(e) => { setSaved(false); setScores({ ...scores, [c.name]: Math.max(0, Math.min(Number(c.max_points), Number(e.target.value) || 0)) }); }} />
              </div>
            </div>
          ))}
          <Field label="Notes for the organizer" hint="Optional. Not shown to builders."><textarea value={comments} onChange={(e) => { setSaved(false); setComments(e.target.value); }} /></Field>
          <div className="spread">
            <div><span className="num" style={{ fontSize: '2.6rem', lineHeight: 1 }}>{total}</span><span className="soft"> / {max}</span></div>
            <button className="btn g" disabled={busy}>{busy ? 'Saving…' : saved ? 'Saved — update' : 'Save score'}</button>
          </div>
          <ErrorNote error={error} />
        </form>
      )}
    </div>
  );
}
