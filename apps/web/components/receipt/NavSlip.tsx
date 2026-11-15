/**
 * Hover menu for the top bar: a slip that tears off below the perforated line and shows the
 * section's features as sticker tiles. Opens on hover (with a short intent delay) or keyboard
 * focus; Esc, leaving the bar, or picking a link closes it. Desktop only — phones use ChalkMenu.
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import type { Section } from './index';

const OPEN_DELAY = 90;   // ms of hover before the slip opens (stops flicker when the pointer passes over)
const CLOSE_DELAY = 160; // ms of grace when the pointer leaves, so it can travel from the link to the slip

export function useNavSlip() {
  const [openId, setOpenIdState] = useState<string | null>(null);
  const current = useRef<string | null>(null);
  const setOpenId = (id: string | null) => { current.current = id; setOpenIdState(id); };
  const timer = useRef<number | undefined>(undefined);
  const clear = () => window.clearTimeout(timer.current);

  const hover = useCallback((id: string) => {
    clear();
    // Already open: switch at once. Closed: wait a beat so a passing pointer doesn't pop it open.
    if (current.current) setOpenId(id);
    else timer.current = window.setTimeout(() => setOpenId(id), OPEN_DELAY);
  }, []);
  const show = useCallback((id: string) => { clear(); setOpenId(id); }, []);
  const leave = useCallback(() => { clear(); timer.current = window.setTimeout(() => setOpenId(null), CLOSE_DELAY); }, []);
  const stay = useCallback(() => clear(), []);
  const close = useCallback(() => { clear(); setOpenId(null); }, []);

  useEffect(() => {
    if (!openId) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [openId, close]);
  useEffect(() => clear, []);

  return { openId, hover, show, leave, stay, close };
}

export function NavSlip({ section, onClose, onEnter, onLeave, prefetch }: {
  section: Section | null;
  onClose: () => void;
  onEnter: () => void;
  onLeave: () => void;
  prefetch: (to: string) => void;
}) {
  // Keep the last section rendered while the slip folds away, so it doesn't go blank mid-animation.
  const [shown, setShown] = useState<Section | null>(section);
  useEffect(() => { if (section) setShown(section); }, [section]);
  const s = section ?? shown;
  if (!s) return null;
  const single = s.links.length === 1;

  return (
    <>
    <div className={`r-slip-scrim ${section ? 'open' : ''}`} aria-hidden="true" />
    <div id="r-slip" className={`r-slip ${section ? 'open' : ''}`} style={{ ['--hl' as any]: s.hl }}
      onMouseEnter={onEnter} onMouseLeave={onLeave} aria-hidden={!section}>
      <div className="r-wrap r-slip-in" key={s.id}>
        <div className="r-slip-head">
          <span className="r-mono">{s.no} / {s.label}</span>
          <h3 style={{ ['--len' as any]: Math.max(s.label.length, 6) }}><mark>{s.label}</mark></h3>
          <p>{s.pitch}</p>
          <Link to={s.to} className="r-slip-go" onClick={onClose} tabIndex={section ? 0 : -1}>Open {s.label} <i aria-hidden="true">→</i></Link>
          {s.scribble && <span className="r-slip-scribble" aria-hidden="true">{s.scribble}</span>}
        </div>
        <ul className={`r-slip-grid ${single ? 'single' : ''}`}>
          {s.links.map((l, i) => (
            <li key={l.to} style={{ ['--i' as any]: i }}>
              <Link to={l.to} className="r-sticker" onMouseEnter={() => prefetch(l.to)} onFocus={() => prefetch(l.to)} onClick={onClose} tabIndex={section ? 0 : -1}>
                <span className="tag">{String.fromCharCode(65 + i)}</span>
                <b>{l.label}</b>
                <span className="note">{l.note}</span>
                <i className="arrow" aria-hidden="true">↗</i>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </div>
    </>
  );
}
