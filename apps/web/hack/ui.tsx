import React, { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../AuthContext';
import './hack.css';

/* ── Formatting ───────────────────────────────────────── */

/** Server timestamps without a timezone are UTC (MongoDB). */
export function parseDate(v?: string | null, naiveIsIst = false): Date | null {
  if (!v) return null;
  const hasTz = /[zZ]|[+-]\d\d:?\d\d$/.test(v);
  const d = new Date(hasTz ? v : `${v}${naiveIsIst ? '+05:30' : 'Z'}`);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** Stage dates saved by the older organizer form are IST wall-clock times without a timezone
 *  (the backend's deadline check reads them as IST); the new form sends full ISO timestamps. */
export const parseStageDate = (v?: string | null) => parseDate(v, true);

export function fmtDate(v?: string | null, withTime = true, naiveIsIst = false): string {
  const d = parseDate(v, naiveIsIst);
  if (!d) return '—';
  return d.toLocaleString('en-IN', {
    day: 'numeric', month: 'short', year: 'numeric',
    ...(withTime ? { hour: 'numeric', minute: '2-digit' } : {}),
  });
}
export const fmtStageDate = (v?: string | null) => fmtDate(v, true, true);

export function useNow(intervalMs = 1000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(t);
  }, [intervalMs]);
  return now;
}

/* ── Shell ────────────────────────────────────────────── */

export function Shell({ children, wide = true }: { children: React.ReactNode; wide?: boolean }) {
  const { role } = useAuth() as any;
  const { pathname } = useLocation();
  // The site-wide Gazette masthead and footer frame these pages; this bar only adds role shortcuts
  const links: [string, string][] = [['/h', 'All hackathons']];
  if (role === 'institution') links.push(['/h/host', 'Host']);
  if (role === 'judge') links.push(['/h/judge', 'Judging']);
  return (
    <div className="sl r-under-bar">
      <div className="wrap sl-subnav" aria-label="Hackathons">
        <span className="sl-section">Hackathons</span>
        <nav>
          {links.map(([to, label]) => (
            <Link key={to} to={to} className={(to === '/h' ? pathname === '/h' : pathname.startsWith(to)) ? 'on' : ''}>{label}</Link>
          ))}
          <Link to="/verify" className={pathname.startsWith('/verify') ? 'on' : ''}>Verify</Link>
        </nav>
      </div>
      <main className={wide ? 'wrap' : 'narrow'}>{children}</main>
    </div>
  );
}

/* ── Small building blocks ────────────────────────────── */

export const Label = ({ children }: { children: React.ReactNode }) => <span className="label">{children}</span>;

type ChipKind = 'g' | 'gs' | 'd' | 'r' | 'o';
export const Chip = ({ kind = 'o', children }: { kind?: ChipKind; children: React.ReactNode }) => (
  <span className={`chip ${kind === 'o' ? '' : kind}`}>{children}</span>
);

export const Stamp = ({ kind = 'g', children }: { kind?: 'g' | 'r'; children: React.ReactNode }) => (
  <span className={`stamp ${kind}`} aria-label={String(children)}>{children}</span>
);

export const Row = ({ k, v, tone }: { k: React.ReactNode; v: React.ReactNode; tone?: 'red' | 'green' }) => (
  <div className={`row ${tone || ''}`}><span>{k}</span><span>{v}</span></div>
);

export function Field({ label, hint, error, children }: { label: string; hint?: string; error?: string | null; children: React.ReactNode }) {
  return (
    <label className={`field ${error ? 'err' : ''}`}>
      <span>{label}</span>
      {children}
      {hint && !error && <small>{hint}</small>}
      {error && <span className="msg">{error}</span>}
    </label>
  );
}

export function Toggle({ label, hint, checked, onChange }: { label: string; hint?: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <div className="sw">
      <b>{label}</b>
      {hint && <p>{hint}</p>}
      <button type="button" role="switch" aria-checked={checked} aria-label={label} onClick={() => onChange(!checked)} />
    </div>
  );
}

export const Note = ({ kind, children }: { kind?: 'g' | 'r' | 'd'; children: React.ReactNode }) => (
  <div className={`note ${kind || ''}`} role={kind === 'r' ? 'alert' : undefined}>{children}</div>
);

export function Countdown({ to, label = 'left' }: { to: Date; label?: string }) {
  const now = useNow();
  const ms = to.getTime() - now;
  if (ms <= 0) return <span className="chip r">Closed</span>;
  const s = Math.floor(ms / 1000);
  const parts: [number, string][] = [[Math.floor(s / 86400), 'days'], [Math.floor((s % 86400) / 3600), 'hrs'],
    [Math.floor((s % 3600) / 60), 'min'], [s % 60, 'sec']];
  const shown = parts[0][0] > 0 ? parts.slice(0, 3) : parts.slice(1);
  return (
    <div className={`count-big ${ms < 3600_000 ? 'urgent' : ''}`} role="timer" aria-label={`${shown.map(([n, u]) => `${n} ${u}`).join(' ')} ${label}`}>
      {shown.map(([n, u]) => (
        <div key={u}><b>{String(n).padStart(2, '0')}</b><span>{u}</span></div>
      ))}
    </div>
  );
}

export function Loading({ lines = 3 }: { lines?: number }) {
  return (
    <div className="stack" aria-busy="true" aria-label="Loading">
      {Array.from({ length: lines }).map((_, i) => <div key={i} className="skeleton" style={{ height: i === 0 ? 48 : 18, width: `${90 - i * 12}%` }} />)}
    </div>
  );
}

export function ErrorNote({ error }: { error: unknown }) {
  if (!error) return null;
  const msg = error instanceof Error ? error.message : String(error);
  return <Note kind="r">{msg}</Note>;
}

/** Small hook for async actions with a busy flag and an error message. */
export function useAction() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = async <T,>(fn: () => Promise<T>): Promise<T | undefined> => {
    setBusy(true);
    setError(null);
    try {
      return await fn();
    } catch (e: any) {
      setError(e?.message || 'Something went wrong');
      return undefined;
    } finally {
      setBusy(false);
    }
  };
  return { busy, error, setError, run };
}

export function CopyButton({ text, label = 'Copy' }: { text: string; label?: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      className="btn xs"
      onClick={async () => {
        try { await navigator.clipboard.writeText(text); } catch { /* older browsers: user can still select the text */ }
        setDone(true);
        setTimeout(() => setDone(false), 1600);
      }}
    >
      {done ? 'Copied' : label}
    </button>
  );
}

/** Role gate for the hackathon area: sends visitors to log in and come back. */
export function NeedRole({ role: need, children }: { role: 'institution' | 'judge' | 'any'; children: React.ReactNode }) {
  const { user, role, loading, logout } = useAuth() as any;
  const { pathname } = useLocation();
  const navigate = useNavigate();
  if (loading) return <Shell><div className="sec"><Loading /></div></Shell>;
  if (!user) {
    return (
      <Shell wide={false}>
        <div className="center-page">
          <div className="stack lg" style={{ textAlign: 'center', justifyItems: 'center' }}>
            <h1 className="h2">Log in first.</h1>
            <p className="lede">This page needs your STUDLYF account.</p>
            <div className="hrow" style={{ justifyContent: 'center' }}>
              <Link className="btn g" to={`/login?next=${encodeURIComponent(pathname)}`}>Log in</Link>
              <Link className="btn" to={`/signup?next=${encodeURIComponent(pathname)}`}>Create an account</Link>
            </div>
          </div>
        </div>
      </Shell>
    );
  }
  if (need !== 'any' && role !== need) {
    return (
      <Shell wide={false}>
        <div className="center-page">
          <div className="stack" style={{ textAlign: 'center', justifyItems: 'center' }}>
            <h1 className="h2">Not for this account.</h1>
            <p className="lede">
              {need === 'institution'
                ? 'Hosting needs an organizer account. Builder accounts take part in hackathons; organizer accounts create and run them.'
                : 'The judging portal opens from the invite an organizer sends you.'}
              {' '}You're signed in as {user.email}.
            </p>
            <div className="hrow" style={{ justifyContent: 'center' }}>
              {need === 'institution' && (
                <button className="btn g" type="button" onClick={async () => { await logout(); navigate('/signup?role=institution'); }}>
                  Create an organizer account
                </button>
              )}
              <Link className="btn" to="/h">See live hackathons</Link>
            </div>
          </div>
        </div>
      </Shell>
    );
  }
  return <>{children}</>;
}
