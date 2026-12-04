/**
 * Host trust on STUDLYF: the badge participants see, the host's track record, faculty backing,
 * review before going live, and reporting. Server side: services/api/routes/student_host_routes.py.
 */
import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useAuth } from '../AuthContext';
import { api } from './api';
import { Chip, ErrorNote, Field, Label, Loading, NeedRole, Note, Shell, useAction } from './ui';
import { useHost } from './host-access';

const LEVEL_KIND: Record<string, 'g' | undefined> = { verified: 'g', backed: 'g', organisation: 'g' };

/** The trust badge as a chip. */
export function TrustChip({ badge }: { badge?: { level?: string; label?: string } | null }) {
  if (!badge?.label) return null;
  return <Chip kind={LEVEL_KIND[badge.level || ''] || undefined}>{badge.level === 'student' ? badge.label : `✓ ${badge.label}`}</Chip>;
}

const Record = ({ r }: { r?: { hackathons: number; results_published: number } }) =>
  r ? <span className="soft small">{r.hackathons} hackathon{r.hackathons === 1 ? '' : 's'} run · {r.results_published} with results published</span> : null;

/* ── Host home: where you stand and how to level up ─────────────────────── */
export function HostTrustPanel() {
  const host = useHost();
  if (!host.student || !host.me) return null;
  const me = host.me;
  return (
    <div className="card stack">
      <div className="spread" style={{ alignItems: 'center' }}>
        <div className="stack" style={{ gap: 6 }}>
          <Label>Your host level</Label>
          <div className="hrow" style={{ alignItems: 'center' }}><TrustChip badge={me.badge} /><Record r={me.record} /></div>
        </div>
        <span className="soft small">Up to {me.limits?.max_participants} participants · {me.limits?.cash_prizes ? 'cash prizes allowed' : 'no cash prizes'}</span>
      </div>
      {me.level === 'student' && <Note>Confirm a college email (.ac.in or .edu) to become a verified host: up to 2,000 participants and cash prizes.</Note>}
      {me.level !== 'backed' && <BackingForm />}
      {me.level === 'backed' && me.backed_by && <Note kind="g">Backed by {me.backed_by.name} ({me.backed_by.college}). Your hackathons go live without review.</Note>}
    </div>
  );
}

function BackingForm() {
  const host = useHost();
  const pending = host.me?.pending_endorsement;
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({ faculty_name: '', faculty_email: '', college: '' });
  const { busy, error, run } = useAction();
  const send = (e: React.FormEvent) => {
    e.preventDefault();
    run(async () => { await api.post('/api/v1/host/endorsement', f); await host.refresh(); setOpen(false); });
  };
  if (pending && !open) {
    return (
      <Note>
        Waiting for {pending.faculty_name} ({pending.faculty_email}) to back you. They got an email with a link.{' '}
        <button type="button" className="linkish" onClick={() => setOpen(true)}>Ask someone else</button>
      </Note>
    );
  }
  if (!open) {
    return (
      <div className="hrow" style={{ alignItems: 'center' }}>
        <button type="button" className="btn sm" onClick={() => setOpen(true)}>Get backed by your college</button>
        <span className="soft small">A faculty member confirms by email. Backed hosts get up to 5,000 participants, the college's name on the listing, and no review wait.</span>
      </div>
    );
  }
  return (
    <form className="stack" onSubmit={send}>
      <div className="grid2">
        <Field label="Faculty member's name"><input type="text" value={f.faculty_name} onChange={(e) => setF({ ...f, faculty_name: e.target.value })} maxLength={80} /></Field>
        <Field label="Their official college email" hint="Ends in .ac.in or .edu"><input type="email" value={f.faculty_email} onChange={(e) => setF({ ...f, faculty_email: e.target.value })} maxLength={120} /></Field>
      </div>
      <Field label="College name"><input type="text" value={f.college} onChange={(e) => setF({ ...f, college: e.target.value })} maxLength={120} placeholder="e.g. Indian Institute of Technology Bombay" /></Field>
      <ErrorNote error={error} />
      <div className="hrow">
        <button className="btn g sm" type="submit" disabled={busy || !f.faculty_name.trim() || !f.faculty_email.trim()}>{busy ? 'Sending…' : 'Send the request'}</button>
        <button className="btn sm" type="button" onClick={() => setOpen(false)}>Cancel</button>
      </div>
    </form>
  );
}

/* ── Manage page: review state ───────────────────────────────────────────── */
const REASON_TEXT: Record<string, string> = {
  first_hackathon: 'your first hackathon', cash_prizes: 'cash prizes', over_participants: 'more than 500 participants',
};
export function ReviewBanner({ ev }: { ev: any }) {
  const review = ev?.review;
  if (String(ev?.status || '').toUpperCase() === 'IN_REVIEW') {
    const why = (review?.reasons || []).map((r: string) => REASON_TEXT[r] || r).join(', ');
    return <Note>In review. Our team checks {why || 'this hackathon'} before it goes live, usually within a day. It isn't public yet; you can keep setting it up.</Note>;
  }
  if (review?.state === 'rejected') return <Note kind="r">Needs changes before it can go live: {review.note}. Fix it, then publish again.</Note>;
  return null;
}

/* ── Public hackathon page: who's hosting, and report ───────────────────── */
export function HostBadge({ eventId, organisation }: { eventId: string; organisation?: string }) {
  const { user } = useAuth() as any;
  const [trust, setTrust] = useState<any>(null);
  const [reporting, setReporting] = useState(false);
  useEffect(() => { api.get(`/api/v1/hackathons/${eventId}/host-trust`).then(setTrust).catch(() => setTrust(null)); }, [eventId]);
  if (!trust) return null;
  return (
    <div className="stack" style={{ gap: 8 }}>
      <div className="hrow" style={{ alignItems: 'center', flexWrap: 'wrap' }}>
        <span className="soft small">Hosted by {trust.host_name || organisation || 'the organizer'}</span>
        <TrustChip badge={trust} />
        <Record r={trust.record} />
        {user && !reporting && <button type="button" className="linkish small" onClick={() => setReporting(true)}>Report</button>}
      </div>
      {reporting && <ReportForm eventId={eventId} onClose={() => setReporting(false)} />}
    </div>
  );
}

const REASONS: [string, string][] = [
  ['fake_prizes', 'Prizes look fake or unpaid'], ['misleading', 'Misleading details'], ['spam', 'Spam'],
  ['copied', 'Copied from another event'], ['unsafe', 'Unsafe or abusive'], ['other', 'Something else'],
];
function ReportForm({ eventId, onClose }: { eventId: string; onClose: () => void }) {
  const [reason, setReason] = useState('');
  const [details, setDetails] = useState('');
  const [done, setDone] = useState(false);
  const { busy, error, run } = useAction();
  if (done) return <Note kind="g">Thanks. Our team will look into it.</Note>;
  return (
    <form className="card stack" onSubmit={(e) => { e.preventDefault(); run(async () => { await api.post(`/api/v1/hackathons/${eventId}/report`, { reason, details }); setDone(true); }); }}>
      <Field label="What's wrong?">
        <select value={reason} onChange={(e) => setReason(e.target.value)}>
          <option value="">Choose a reason</option>
          {REASONS.map(([k, t]) => <option key={k} value={k}>{t}</option>)}
        </select>
      </Field>
      <Field label="Details (optional)"><textarea value={details} onChange={(e) => setDetails(e.target.value)} maxLength={1000} /></Field>
      <ErrorNote error={error} />
      <div className="hrow">
        <button className="btn g sm" type="submit" disabled={busy || !reason}>{busy ? 'Sending…' : 'Send report'}</button>
        <button className="btn sm" type="button" onClick={onClose}>Cancel</button>
      </div>
    </form>
  );
}

/* ── Faculty confirmation page (opened from the emailed link, no account needed) ── */
export function EndorsePage() {
  const { token = '' } = useParams();
  const [e, setE] = useState<any>(null);
  const [err, setErr] = useState<unknown>(null);
  const [result, setResult] = useState<string | null>(null);
  const { busy, error, run } = useAction();
  useEffect(() => { api.get(`/api/v1/host/endorse/${token}`).then(setE).catch(setErr); }, [token]);
  const decide = (decision: 'confirm' | 'decline') => run(async () => setResult((await api.post(`/api/v1/host/endorse/${token}`, { decision }))?.status));
  const status = result || e?.status;
  return (
    <Shell wide={false}>
      <div className="center-page">
        <div className="stack lg" style={{ maxWidth: 560 }}>
          <ErrorNote error={err} />
          {!e && !err && <Loading />}
          {e && status === 'pending' && (
            <>
              <div className="stack">
                <Label>Back a student host</Label>
                <h1 className="h1">Do you back {e.host_name}?</h1>
                <p className="lede">
                  {e.host_name} ({e.host_email}) hosts hackathons on STUDLYF and asked you, {e.faculty_name}, to confirm you know them
                  and back their events for {e.college}. Their hackathons will show “Backed by {e.college}”.
                </p>
              </div>
              <ErrorNote error={error} />
              <div className="hrow">
                <button className="btn g" type="button" disabled={busy} onClick={() => decide('confirm')}>Yes, I back this host</button>
                <button className="btn" type="button" disabled={busy} onClick={() => decide('decline')}>I don't back this host</button>
              </div>
            </>
          )}
          {status === 'confirmed' && <><h1 className="h1">Thank you.</h1><p className="lede">{e?.host_name} is now backed by {e?.college} on STUDLYF.</p></>}
          {status === 'declined' && <><h1 className="h1">Got it.</h1><p className="lede">You didn't back this host. Nothing changes for your college.</p></>}
          {status && !['pending', 'confirmed', 'declined'].includes(status) && <p className="lede">This request is no longer open.</p>}
          <Link className="btn" to="/">Go to STUDLYF</Link>
        </div>
      </div>
    </Shell>
  );
}

/* ── Admin: hackathons waiting for review ───────────────────────────────── */
export function AdminReviews() {
  return <NeedRole role="any"><AdminReviewsInner /></NeedRole>;
}
function AdminReviewsInner() {
  const { role } = useAuth() as any;
  const isAdmin = ['admin', 'super_admin'].includes(String(role || '').toLowerCase());
  const [rows, setRows] = useState<any[] | null>(null);
  const [reports, setReports] = useState<any[]>([]);
  const [err, setErr] = useState<unknown>(null);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const { busy, error, run } = useAction();
  const load = () => Promise.all([api.get('/api/v1/admin/hackathon-reviews'), api.get('/api/v1/admin/hackathon-reports')])
    .then(([r, p]) => { setRows(r); setReports(p); }).catch(setErr);
  useEffect(() => { if (isAdmin) load(); }, [isAdmin]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!isAdmin) return <Shell wide={false}><div className="sec"><Note kind="r">Admins only.</Note></div></Shell>;
  const decide = (id: string, decision: 'approve' | 'reject') =>
    run(async () => { await api.post(`/api/v1/admin/hackathon-reviews/${id}`, { decision, note: notes[id] || '' }); await load(); });
  return (
    <Shell>
      <section className="sec stack">
        <Label>Admin</Label><h1 className="h1">Hackathon reviews</h1>
        <ErrorNote error={err || error} />
        {!rows && !err && <Loading />}
        {rows && rows.length === 0 && <Note kind="g">Nothing waiting for review.</Note>}
        {rows?.map((r) => (
          <div key={r.id} className="card stack">
            <div className="spread"><b>{r.title}</b><Link className="btn sm" to={`/h/host/${r.id}`}>Open</Link></div>
            <span className="soft small">{r.host} · {r.badge} · up to {r.max_participants} participants · checking: {(r.reasons || []).map((x: string) => REASON_TEXT[x] || x).join(', ')}</span>
            <Field label="Note to the host (required to reject)"><input type="text" value={notes[r.id] || ''} onChange={(e) => setNotes({ ...notes, [r.id]: e.target.value })} maxLength={500} /></Field>
            <div className="hrow">
              <button className="btn g sm" type="button" disabled={busy} onClick={() => decide(r.id, 'approve')}>Approve and go live</button>
              <button className="btn sm" type="button" disabled={busy || !(notes[r.id] || '').trim()} onClick={() => decide(r.id, 'reject')}>Send back with note</button>
            </div>
          </div>
        ))}
      </section>
      <section className="sec stack">
        <h2 className="h2">Open reports</h2>
        {reports.length === 0 ? <Note>No open reports.</Note> : reports.map((p, i) => (
          <div key={i} className="card stack"><b>{p.title}</b><span className="soft small">{p.reason}{p.details ? ` · ${p.details}` : ''}</span><Link className="btn sm" to={`/h/${p.event_id}`}>Open hackathon</Link></div>
        ))}
      </section>
    </Shell>
  );
}
