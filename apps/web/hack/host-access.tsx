/**
 * Who may use the host pages: organizer accounts (their organization's workspace) and any student
 * who has switched on hosting (a personal workspace, with limits until their college email is
 * confirmed). A student who hasn't started yet sees a short screen with a "Start hosting" button.
 */
import React, { createContext, useContext, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../AuthContext';
import { api } from './api';
import { ErrorNote, Field, Label, Loading, NeedRole, Note, Shell, useAction } from './ui';

export type HostLimits = { tier: 'student' | 'verified' | 'backed' | 'organisation'; max_participants: number | null; cash_prizes: boolean };
export type HostInfo = {
  workspaceId: string;
  workspaceName: string;
  student: boolean;
  verified: boolean;
  limits: HostLimits | null;
  howToVerify?: string | null;
  /** full /api/v1/host/me answer (trust level, badge, record, backing, review rules) */
  me: any;
  refresh: () => Promise<void>;
};

const HostCtx = createContext<HostInfo | null>(null);
export const useHost = () => {
  const h = useContext(HostCtx);
  if (!h) throw new Error('useHost outside NeedHost');
  return h;
};

export function NeedHost({ children }: { children: React.ReactNode }) {
  return <NeedRole role="any"><HostGate>{children}</HostGate></NeedRole>;
}

function HostGate({ children }: { children: React.ReactNode }) {
  const { user, role } = useAuth() as any;
  const organizer = ['institution', 'admin', 'super_admin'].includes(String(role || '').toLowerCase());
  const [me, setMe] = useState<any>(null);
  const [failed, setFailed] = useState<string | null>(null);

  const refresh = async () => { try { setMe(await api.get('/api/v1/host/me')); } catch (e: any) { setFailed(e?.message || 'Could not load your hosting status.'); } };
  useEffect(() => { if (!organizer) refresh(); }, [organizer]); // eslint-disable-line react-hooks/exhaustive-deps

  if (organizer) {
    const info: HostInfo = { workspaceId: user.institution_id, workspaceName: user.institution_name || '', student: false, verified: true, limits: null, me: null, refresh: async () => {} };
    return <HostCtx.Provider value={info}>{children}</HostCtx.Provider>;
  }
  if (failed) return <Shell wide={false}><div className="sec"><ErrorNote error={failed} /></div></Shell>;
  if (!me) return <Shell><div className="sec"><Loading /></div></Shell>;
  if (!me.enabled) return <StartHosting defaultName={user.full_name || ''} limits={me.limits} howToVerify={me.how_to_verify} onDone={setMe} />;

  const info: HostInfo = {
    workspaceId: me.workspace_id, workspaceName: me.workspace_name || user.full_name || '', student: true,
    verified: !!me.verified, limits: me.limits, howToVerify: me.how_to_verify, me, refresh,
  };
  return <HostCtx.Provider value={info}>{children}</HostCtx.Provider>;
}

function StartHosting({ defaultName, limits, howToVerify, onDone }: { defaultName: string; limits: HostLimits; howToVerify?: string | null; onDone: (me: any) => void }) {
  const [name, setName] = useState(defaultName);
  const { busy, error, run } = useAction();
  const start = (e: React.FormEvent) => {
    e.preventDefault();
    run(async () => onDone(await api.post('/api/v1/host/activate', { name: name.trim() })));
  };
  return (
    <Shell wide={false}>
      <div className="center-page">
        <form className="stack lg" onSubmit={start} style={{ maxWidth: 560 }}>
          <div className="stack">
            <Label>Host on STUDLYF</Label>
            <h1 className="h1">Host your own hackathon.</h1>
            <p className="lede">Free for every student. Run registrations, teams, submissions and judging, and every result becomes verified proof on your participants' profiles.</p>
          </div>
          <div className="card stack">
            <b>What you get right away</b>
            <span>Up to {limits?.max_participants ?? 100} participants per hackathon, judges, a rubric, results and certificates.</span>
            {!limits?.cash_prizes && <span>Cash prizes unlock once you're verified. {howToVerify}</span>}
          </div>
          <Field label="Host name shown on your hackathons" hint="Your name, or your club's name. You can change it later.">
            <input type="text" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Coding Club, ABC College" maxLength={80} />
          </Field>
          <ErrorNote error={error} />
          <div className="hrow">
            <button className="btn g" type="submit" disabled={busy || !name.trim()}>{busy ? 'Starting…' : 'Start hosting'}</button>
            <Link className="btn" to="/h">See live hackathons</Link>
          </div>
        </form>
      </div>
    </Shell>
  );
}

/** A one-line reminder of a student host's limits, shown on the host pages. */
export function HostLimitsNote() {
  const host = useHost();
  if (!host.student || !host.limits) return null;
  const reviewFirst = host.me?.level !== 'backed' && host.me?.review_rules?.first_hackathon;
  return (
    <Note kind={host.verified ? 'g' : undefined}>
      {host.me?.badge?.label || 'Student host'} · up to {host.limits.max_participants} participants per hackathon
      {host.limits.cash_prizes ? ', cash prizes allowed.' : ', no cash prizes.'}
      {host.me?.level !== 'backed' && <> {reviewFirst ? 'Your first hackathon is checked by our team before it goes live, usually within a day.' : 'Cash prizes or more than 500 participants are checked by our team before going live.'}</>}
    </Note>
  );
}
