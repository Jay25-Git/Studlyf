import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useAuth } from '../AuthContext';
import { api } from './api';
import { ErrorNote, fmtDate, Loading, Shell } from './ui';
import { Item, Stamp } from '../components/receipt';
import { deadlineOf, HackEvent, HackTicket, Leaderboard, Podium, ShareCert } from '../components/receipt/hack';

/* ═══════════════ /h — hackathons ═══════════════ */

type Filter = 'open' | 'closed' | 'all';

export function HackIndex() {
  const { role } = useAuth() as any;
  const nav = useNavigate();
  const [events, setEvents] = useState<HackEvent[] | null>(null);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Filter>('open');
  const [link, setLink] = useState('');

  useEffect(() => {
    api.get('/api/v1/events/?status=LIVE')
      .then((list) => setEvents((Array.isArray(list) ? list : []).filter((e: HackEvent) => /hackathon/i.test(e.opportunityType || e.category || ''))))
      .catch(() => setEvents([]));
  }, []);

  const { open, closed } = useMemo(() => {
    const all = (events || []).map((e) => ({ e, d: deadlineOf(e) }));
    const q = query.trim().toLowerCase();
    const match = all.filter(({ e }) => !q || `${e.title} ${e.organisation || ''}`.toLowerCase().includes(q));
    // Open: closing soonest first. Closed: most recently closed first.
    const o = match.filter((x) => x.d.open).sort((a, b) => (a.d.end?.getTime() ?? Infinity) - (b.d.end?.getTime() ?? Infinity));
    const c = match.filter((x) => !x.d.open).sort((a, b) => (b.d.end?.getTime() ?? 0) - (a.d.end?.getTime() ?? 0));
    return { open: o.map((x) => x.e), closed: c.map((x) => x.e) };
  }, [events, query]);
  const shown = filter === 'open' ? open : filter === 'closed' ? closed : [...open, ...closed];

  const go = (e: React.FormEvent) => {
    e.preventDefault();
    const m = link.match(/\/h\/([a-f0-9]{24})/i) || link.match(/([a-f0-9]{24})/i);
    if (m) nav(`/h/${m[1]}${link.includes('code=') ? `?${link.split('?')[1]}` : ''}`);
  };

  return (
    <Shell>
      <section className="pt-10 pb-4 lg:pt-14">
        <p className="r-eyebrow">Hackathons</p>
        <div className="mt-4 grid gap-8 lg:grid-cols-[1.4fr_1fr] lg:items-end">
          <div>
            <h1 className="r-display text-[clamp(2.6rem,7vw,5.6rem)]">Grab a ticket.<br /><span className="r-proof">Ship the proof.</span></h1>
            <p className="r-lede mt-5">Register, team up and submit before the deadline. Judges score the work, not the résumé, and every result comes with a certificate anyone can verify.</p>
            <div className="mt-6 flex flex-wrap gap-3">
              {role === 'institution' && <Link className="r-btn proof" to="/h/host">Host a hackathon <span className="arr">→</span></Link>}
              {role === 'judge' && <Link className="r-btn proof" to="/h/judge">Open judging <span className="arr">→</span></Link>}
              <Link className="r-btn" to="/verify">Verify a certificate</Link>
            </div>
          </div>
          <div className="r-receipt r-receipt-shadow" aria-label="Today at a glance">
            <h4>Today</h4>
            <p className="meta">{new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' })}</p>
            <hr />
            <Item k="Open hackathons" v={events ? open.length : '…'} ok={!!open.length} />
            <Item k="Closing within 48h" v={events ? open.filter((e) => { const d = deadlineOf(e); return d.hoursLeft !== null && d.hoursLeft <= 48; }).length : '…'} />
            <Item k="Finished" v={events ? closed.length : '…'} />
          </div>
        </div>
      </section>

      <section className="pb-14">
        <div className="r-toolbar">
          <input className="r-search" type="search" placeholder="Search by name or organizer" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Search hackathons" />
          <div className="r-seg" role="group" aria-label="Show">
            {([['open', 'Open', open.length], ['closed', 'Closed', closed.length], ['all', 'All', open.length + closed.length]] as [Filter, string, number][]).map(([k, l, n]) => (
              <button key={k} type="button" aria-pressed={filter === k} onClick={() => setFilter(k)}>{l}<span>{events ? n : ''}</span></button>
            ))}
          </div>
        </div>

        {!events ? <Loading lines={4} />
          : shown.length ? <div className="r-tickets">{shown.map((e) => <HackTicket key={e._id} event={e} />)}</div>
          : (
            <div className="r-empty">
              {query ? <>No hackathons match “{query}”.</>
                : filter === 'open' ? <>No hackathons are open right now.{closed.length ? <> <button type="button" className="underline font-bold text-[#141414]" onClick={() => setFilter('closed')}>See {closed.length} finished</button>.</> : null}</>
                : <>Nothing here yet.</>}
            </div>
          )}

        <form className="mt-12 grid items-center gap-5 rounded-[18px] border-2 border-[#141414] bg-[#FFFEFA] p-6 sm:p-8 lg:grid-cols-[1fr_1.2fr]" onSubmit={go}>
          <div>
            <p className="r-eyebrow">Private hackathon?</p>
            <h2 className="r-h2 mt-2 text-[clamp(1.6rem,3vw,2.4rem)]">Got a link from your organizer?</h2>
          </div>
          <div className="r-verify">
            <input type="text" placeholder="Paste the hackathon link" value={link} onChange={(e) => setLink(e.target.value)} aria-label="Hackathon link" />
            <button className="r-btn ink" disabled={!/[a-f0-9]{24}/i.test(link)}>Open <span className="arr">→</span></button>
          </div>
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
  const rows: any[] = data?.results || [];
  return (
    <Shell>
      <section className="py-10 lg:py-14">
        {error ? <ErrorNote error={error} /> : data === undefined ? <Loading lines={6} /> : data === null ? (
          <div className="mx-auto max-w-xl py-16 text-center">
            <p className="r-eyebrow">Results</p>
            <h1 className="r-h2 mt-3">Not published yet.</h1>
            <p className="r-lede mx-auto mt-4">The organizer hasn't announced results. Check back soon.</p>
            <Link className="r-btn mt-6" to={`/h/${id}`}>Back to the hackathon</Link>
          </div>
        ) : (
          <>
            <p className="r-eyebrow">Results · published {fmtDate(data.event?.published_at, false)}</p>
            <h1 className="r-display mt-4 text-[clamp(2.2rem,6vw,4.6rem)]">{data.event?.title}</h1>
            <Podium rows={rows} />
            <div className="mx-auto max-w-2xl"><Leaderboard rows={rows} /></div>
            <div className="mt-8 text-center"><Link className="r-btn" to={`/h/${id}`}>Back to the hackathon</Link></div>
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
      <section className="mx-auto grid max-w-xl gap-7 py-10 lg:py-14">
        <div>
          <p className="r-eyebrow">Verify a certificate</p>
          <h1 className="r-display mt-3 text-[clamp(2.4rem,7vw,4.4rem)]">Don't trust. <span className="r-proof">Check.</span></h1>
        </div>
        <form className="r-verify" onSubmit={(e) => { e.preventDefault(); if (code.trim()) nav(`/verify/${encodeURIComponent(code.trim())}`); }}>
          <input type="text" value={code} onChange={(e) => setCode(e.target.value)} placeholder="STUD-HACK-2026-12345" aria-label="Certificate ID" />
          <button className="r-btn ink" disabled={!code.trim()}>Check it <span className="arr">→</span></button>
        </form>

        {id && cert === undefined && <Loading />}
        {id && cert === null && (
          <div className="r-receipt r-receipt-shadow r-cert">
            <h4>STUDLYF</h4>
            <p className="meta">Certificate check</p>
            <hr />
            <p className="r-cert-name void">{id}</p>
            <p className="meta" style={{ fontSize: 14 }}>No STUDLYF certificate has this ID. Check for typos; IDs look like STUD-HACK-2026-12345.</p>
            <Stamp show claim className="right-5 top-20">Not found</Stamp>
          </div>
        )}
        {cert && (
          <div className="r-receipt r-receipt-shadow r-cert">
            <h4>STUDLYF</h4>
            <p className="meta">{revoked ? 'This certificate was revoked' : 'Genuine STUDLYF certificate'}</p>
            <hr />
            <p className="meta">Issued to</p>
            <p className={`r-cert-name ${revoked ? 'void' : ''}`}>{cert.recipient_name}</p>
            <hr />
            <Item k="Event" v={cert.event_title} />
            <Item k="Issued by" v={cert.organization_name || cert.institution} />
            {cert.rank ? <Item k="Achievement" v={typeof cert.rank === 'number' ? `Rank #${cert.rank}` : cert.rank} ok={!revoked} /> : null}
            <Item k="Issued" v={fmtDate(String(cert.issued_date || '').replace(' ', 'T'), false)} />
            {revoked && cert.revoked_at && <Item k="Revoked" v={fmtDate(cert.revoked_at, false)} />}
            <div className="r-barcode" aria-hidden="true" />
            <p className="meta">{id}</p>
            {revoked ? <Stamp show claim className="right-5 top-24">Revoked</Stamp> : <Stamp show className="right-5 top-24">Verified</Stamp>}
            {!revoked && <div className="mt-5 flex justify-center"><ShareCert certId={id} /></div>}
          </div>
        )}
      </section>
    </Shell>
  );
}
