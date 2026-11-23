/**
 * Hackathon pieces in the "Receipt" language: admission tickets, the event pass,
 * the progress receipt, the podium + leaderboard, and certificate receipts.
 */
import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Stage, stageEnd, STAGE_TYPES } from '../../hack/api';
import { fmtStageDate, parseStageDate, useNow } from '../../hack/ui';
import { Item, Stamp } from './index';

export type HackEvent = {
  _id: string; title: string; organisation?: string; description?: string; stages?: Stage[];
  created_at?: string; opportunityType?: string; category?: string;
  participationType?: string; minTeamSize?: any; maxTeamSize?: any; judging_criteria?: { name: string }[];
};

/** Submission deadline of an event, and whether it is still open. */
export function deadlineOf(e: HackEvent, now = Date.now()) {
  const sub = (e.stages || []).find((s) => String(s.type).toUpperCase() === STAGE_TYPES.submission);
  const end = parseStageDate(stageEnd(sub));
  const open = !end || end.getTime() > now;
  const daysLeft = end ? Math.max(0, Math.ceil((end.getTime() - now) / 86_400_000)) : null;
  const hoursLeft = end ? Math.max(0, Math.ceil((end.getTime() - now) / 3_600_000)) : null;
  return { end, open, daysLeft, hoursLeft, label: fmtStageDate(stageEnd(sub)) };
}

/** Admission-ticket card for one hackathon. */
export function HackTicket({ event }: { event: HackEvent }) {
  const { end, open, daysLeft, hoursLeft, label } = deadlineOf(event);
  const urgent = open && hoursLeft !== null && hoursLeft <= 48;
  return (
    <Link to={`/h/${event._id}`} className={`r-ticket ${open ? '' : 'closed'} ${urgent ? 'urgent' : ''}`}>
      <div className="main">
        <span className="r-mono text-[#4A4741]">Admit one · Hackathon</span>
        <h4>{event.title}</h4>
        <span className="org">{event.organisation || 'STUDLYF'}{end ? ` · ${open ? 'closes' : 'closed'} ${label}` : ''}</span>
      </div>
      <div className="stub">
        {!open ? <><b>—</b><span>closed</span></>
          : daysLeft === null ? <><b>OPEN</b><span>no deadline</span></>
          : hoursLeft !== null && hoursLeft <= 24 ? <><b>{hoursLeft}</b><span>{hoursLeft === 1 ? 'hour left' : 'hours left'}</span></>
          : <><b>{daysLeft}</b><span>{daysLeft === 1 ? 'day left' : 'days left'}</span></>}
      </div>
    </Link>
  );
}

/** Ticket-shaped "event pass" with the live countdown and key facts. */
export function EventPass({ event, title, children }: { event: HackEvent; title: React.ReactNode; children: React.ReactNode }) {
  return (
    <aside className="r-pass" aria-label="Key dates">
      <div className="r-pass-head">
        <span className="r-mono">Admit one</span>
        <span className="r-mono">{event.organisation || 'STUDLYF'}</span>
      </div>
      <div className="r-pass-body">
        <span className="r-eyebrow">{title}</span>
        {children}
      </div>
      <div className="r-pass-foot" aria-hidden="true">
        <div className="r-barcode" />
        <span className="r-mono">{String(event._id).slice(-12).toUpperCase()}</span>
      </div>
    </aside>
  );
}

/** "Your receipt": the builder's progress, ticked off item by item. */
export function ProgressReceipt({ items, done }: { items: { k: string; v: React.ReactNode; ok: boolean }[]; done: boolean }) {
  const count = items.filter((i) => i.ok).length;
  return (
    <div className="r-receipt r-receipt-shadow r-progress" aria-label="Your progress">
      <h4>Your receipt</h4>
      <p className="meta">{count} of {items.length} done</p>
      <hr />
      {items.map((i) => <Item key={i.k} k={i.k} v={i.v} ok={i.ok} />)}
      <hr />
      <div className="r-total"><span>Status</span><span className={done ? 'r-proof' : ''}>{done ? 'Complete' : 'In progress'}</span></div>
      {done && <Stamp show className="right-4 top-16" delay={0.2}>Done</Stamp>}
    </div>
  );
}

/** Podium for the top three: 2nd · 1st · 3rd. */
export function Podium({ rows, isMine }: { rows: any[]; isMine?: (r: any) => boolean }) {
  const top = rows.slice(0, 3);
  if (top.length < 2) return null;
  const order = top.length === 2 ? [top[1], top[0]] : [top[1], top[0], top[2]];
  return (
    <div className="r-podium" style={{ gridTemplateColumns: `repeat(${order.length}, minmax(0, 1fr))`, maxWidth: order.length === 2 ? 640 : undefined }} aria-label={`Top ${order.length}`}>
      {order.map((r, i) => {
        const place = r === top[0] ? 1 : r === top[1] ? 2 : 3;
        return (
          <div key={r.team_id || place} className={`r-place p${place} ${isMine?.(r) ? 'mine' : ''}`}>
            <div className="who">
              <b>{r.team_name}</b>
              <span>{r.project_name || r.organization || ''}</span>
            </div>
            <div className="block">
              <span className="n">{place}</span>
              {place === 1 && <Stamp show className="right-3 bottom-4" style={{ color: '#fff', mixBlendMode: 'normal' }} delay={0.4}>Winner</Stamp>}
            </div>
          </div>
        );
      })}
    </div>
  );
}

/** The full standings as an itemised receipt. */
export function Leaderboard({ rows, isMine, limit = 50 }: { rows: any[]; isMine?: (r: any) => boolean; limit?: number }) {
  const [all, setAll] = useState(false);
  const shown = all ? rows : rows.slice(0, limit);
  return (
    <div className="r-receipt r-board">
      <h4>Final standings</h4>
      <p className="meta">{rows.length} {rows.length === 1 ? 'entry' : 'entries'} · scored by the judges</p>
      <hr />
      <ol>
        {shown.map((r) => (
          <li key={r.team_id || r.rank} className={isMine?.(r) ? 'mine' : ''}>
            <span className="rk">#{r.rank}</span>
            <span className="tm"><b>{r.team_name}</b>{r.project_name ? <i>{r.project_name}</i> : null}</span>
            <span className="dots" />
            <span className="org">{r.organization || r.lead_name || ''}</span>
          </li>
        ))}
      </ol>
      {rows.length > limit && !all && <button type="button" className="r-btn sm mt-3" onClick={() => setAll(true)}>Show all {rows.length}</button>}
    </div>
  );
}

/** Share / copy controls for a verifiable certificate. */
export function ShareCert({ certId, title }: { certId: string; title?: string }) {
  const [copied, setCopied] = useState(false);
  const url = `${window.location.origin}${window.location.pathname}#/verify/${encodeURIComponent(certId)}`;
  const li = `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(url)}`;
  return (
    <div className="flex flex-wrap gap-2">
      <a className="r-btn sm ink" href={li} target="_blank" rel="noreferrer">Share on LinkedIn</a>
      <button type="button" className="r-btn sm" onClick={() => { navigator.clipboard?.writeText(url).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1800); }); }}>
        {copied ? 'Link copied ✓' : 'Copy verify link'}
      </button>
      {title ? <span className="sr-only">{title}</span> : null}
    </div>
  );
}

/** Ticks once a minute so countdown text stays current. */
export const useMinute = () => useNow(60_000);
