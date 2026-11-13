import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useAuth } from '../AuthContext';
import { api, Stage, stageEnd, STAGE_TYPES } from './api';
import { Chip, ErrorNote, fmtDate, Label, Loading, Note, parseDate, Row, Shell, Stamp, parseStageDate, fmtStageDate } from './ui';

/* ═══════════════ /h — hackathons ═══════════════ */

export function HackIndex() {
  const { role } = useAuth() as any;
  const nav = useNavigate();
  const [events, setEvents] = useState<any[] | null>(null);
  const [link, setLink] = useState('');
  useEffect(() => {
    api.get('/api/v1/events/?status=LIVE')
      .then((list) => setEvents((Array.isArray(list) ? list : []).filter((e) => /hackathon/i.test(e.opportunityType || e.category || ''))
        .sort((a, b) => String(b.created_at || '').localeCompare(String(a.created_at || ''))).slice(0, 12)))
      .catch(() => setEvents([]));
  }, []);
  const go = (e: React.FormEvent) => {
    e.preventDefault();
    const m = link.match(/\/h\/([a-f0-9]{24})/i) || link.match(/([a-f0-9]{24})/i);
    if (m) nav(`/h/${m[1]}${link.includes('code=') ? `?${link.split('?')[1]}` : ''}`);
  };
  return (
    <Shell>
      <section className="gridbg" style={{ paddingBlock: 'clamp(56px,10vw,120px)' }}>
        <div className="wrap stack lg">
          <Label>Hackathons</Label>
          <h1 className="h1" style={{ maxWidth: '12em' }}>Ship it. <span style={{ color: 'var(--green)' }}>Get the receipt.</span></h1>
          <p className="lede">Register, team up, submit before the deadline. Judges score the work, not the résumé, and every result comes with a certificate anyone can verify.</p>
          <div className="hrow">
            {role === 'institution' && <Link className="btn g" to="/h/host">Host a hackathon</Link>}
            {role === 'judge' && <Link className="btn g" to="/h/judge">Open judging</Link>}
          </div>
        </div>
      </section>
      <section className="sec grid2" style={{ alignItems: 'start' }}>
        <div className="stack">
          <h2 className="h2">Happening now</h2>
          {!events && <Loading />}
          {events && !events.length && <Note kind="d">No open hackathons right now.</Note>}
          <div className="stack">
            {events?.map((e) => {
              const sub = (e.stages || []).find((s: Stage) => String(s.type).toUpperCase() === STAGE_TYPES.submission);
              const end = parseStageDate(stageEnd(sub));
              const closed = end ? end.getTime() < Date.now() : false;
              return (
                <Link key={e._id} to={`/h/${e._id}`} className="card" style={{ textDecoration: 'none', display: 'grid', gap: 8 }}>
                  <div className="spread"><span className="mono soft">{e.organisation || 'Hackathon'}</span>{closed ? <Chip kind="r">Closed</Chip> : <Chip kind="g">Open</Chip>}</div>
                  <h3 className="h3">{e.title}</h3>
                  {end && <span className="soft small">Submissions close {fmtStageDate(stageEnd(sub))}</span>}
                </Link>
              );
            })}
          </div>
        </div>
        <form className="card stack" onSubmit={go}>
          <Label>Got a link from your organizer?</Label>
          <input type="text" placeholder="Paste the hackathon link" value={link} onChange={(e) => setLink(e.target.value)} aria-label="Hackathon link" />
          <div><button className="btn" disabled={!/[a-f0-9]{24}/i.test(link)}>Open hackathon</button></div>
        </form>
      </section>
    </Shell>
  );
}

/* ═══════════════ /h/results/:id ═══════════════ */

export function PublicResults() {
  const { id = '' } = useParams();
  const [data, setData] = useState<any>(undefined);
  const [error, setError] = useState<unknown>(null);
  useEffect(() => { api.maybe(`/api/results/${id}`).then(setData).catch(setError); }, [id]);
  return (
    <Shell>
      <section className="sec stack lg">
        {error ? <ErrorNote error={error} /> : data === undefined ? <Loading lines={6} /> : data === null ? (
          <div className="center-page" style={{ minHeight: '50vh' }}><div className="stack" style={{ textAlign: 'center', justifyItems: 'center' }}>
            <h1 className="h2">Not published yet.</h1>
            <p className="lede">The organizer hasn't announced results. Check back soon.</p>
            <Link className="btn" to={`/h/${id}`}>Back to the hackathon</Link>
          </div></div>
        ) : (
          <>
            <div className="stack">
              <Label>Results · {fmtDate(data.event?.published_at, false)}</Label>
              <h1 className="h1">{data.event?.title}</h1>
            </div>
            {(data.results || []).length >= 3 && (
              <div className="grid3">
                {data.results.slice(0, 3).map((r: any, i: number) => (
                  <div key={r.team_id} className={`card ${i === 0 ? 'green' : ''}`} style={{ minHeight: i === 0 ? 220 : 190 }}>
                    <div className="num" style={{ fontSize: '4rem', lineHeight: 1 }}>#{r.rank}</div>
                    <h2 className="h3" style={{ marginTop: 10 }}>{r.team_name}</h2>
                    <p className={i === 0 ? '' : 'soft'}>{r.project_name || ''}</p>
                    {i === 0 && <div className="corner"><Stamp>Winner</Stamp></div>}
                  </div>
                ))}
              </div>
            )}
            <div className="scroll-x">
              <table className="tbl">
                <thead><tr><th>#</th><th>Team</th><th className="hide-sm">Project</th><th className="hide-sm">From</th></tr></thead>
                <tbody>{(data.results || []).map((r: any) => (
                  <tr key={r.team_id}><td className="rank">{r.rank}</td><td><b>{r.team_name}</b>{r.lead_name && <div className="soft small">{r.lead_name}</div>}</td>
                    <td className="hide-sm">{r.project_name || '—'}</td><td className="hide-sm">{r.organization || '—'}</td></tr>
                ))}</tbody>
              </table>
            </div>
          </>
        )}
      </section>
    </Shell>
  );
}

/* ═══════════════ /verify/:id ═══════════════ */

export function VerifyCertificate() {
  const { id = '' } = useParams();
  const [cert, setCert] = useState<any>(undefined);
  const [code, setCode] = useState(id);
  const nav = useNavigate();
  useEffect(() => { setCert(undefined); setCode(id); if (id) api.maybe(`/api/v1/institution/verify-certificate/${encodeURIComponent(id)}`).then(setCert).catch(() => setCert(null)); }, [id]);
  const revoked = cert && (cert.valid === false || String(cert.status).toUpperCase() === 'REVOKED');
  return (
    <Shell wide={false}>
      <section className="center-page">
        <div className="stack lg" style={{ width: '100%' }}>
          <div className="stack">
            <Label>Verify a certificate</Label>
            <h1 className="h1">Don't trust. <span style={{ color: 'var(--green)' }}>Check.</span></h1>
          </div>
          <form className="hrow" onSubmit={(e) => { e.preventDefault(); if (code.trim()) nav(`/verify/${encodeURIComponent(code.trim())}`); }}>
            <input type="text" className="code" value={code} onChange={(e) => setCode(e.target.value)} placeholder="STUD-HACK-2026-12345" aria-label="Certificate ID" style={{ flex: '1 1 240px' }} />
            <button className="btn ink">Check</button>
          </form>
          {id && cert === undefined && <Loading />}
          {id && cert === null && (
            <div className="card fade-up" style={{ borderColor: 'var(--red)' }}>
              <div className="corner"><Stamp kind="r">Not found</Stamp></div>
              <h2 className="h3"><span className="strike">{id}</span></h2>
              <p className="soft" style={{ marginTop: 10 }}>No STUDLYF certificate has this ID. Check for typos; IDs look like STUD-HACK-2026-12345.</p>
            </div>
          )}
          {cert && (
            <div className={`card fade-up ${revoked ? '' : 'green'}`} style={revoked ? { borderColor: 'var(--red)' } : undefined}>
              <div className="corner">{revoked ? <Stamp kind="r">Revoked</Stamp> : <Stamp>Verified</Stamp>}</div>
              <Label>{revoked ? 'This certificate was revoked' : 'Genuine STUDLYF certificate'}</Label>
              <h2 className="h2" style={{ marginTop: 12 }}>{revoked ? <span className="strike">{cert.recipient_name}</span> : cert.recipient_name}</h2>
              <div className="rows" style={{ marginTop: 14 }}>
                <Row k="Event" v={cert.event_title} />
                <Row k="Issued by" v={cert.organization_name || cert.institution} />
                {cert.rank ? <Row k="Achievement" v={typeof cert.rank === 'number' ? `Rank #${cert.rank}` : cert.rank} /> : null}
                <Row k="Issued" v={fmtDate(String(cert.issued_date || '').replace(' ', 'T'), false)} />
                {revoked && cert.revoked_at && <Row k="Revoked" v={fmtDate(cert.revoked_at, false)} tone="red" />}
                <Row k="ID" v={<span className="mono">{id}</span>} />
              </div>
            </div>
          )}
        </div>
      </section>
    </Shell>
  );
}
