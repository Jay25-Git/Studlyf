/**
 * The chalkboard menu: a circle grows out of the hamburger until the blackboard fills the screen.
 * Sections are "written" in chalk; hovering one draws a chalk circle and shows its pages.
 * Closing shrinks the circle back into the button. Esc closes; focus stays inside.
 */
import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link, useLocation } from 'react-router-dom';
import { useAuth } from '../../AuthContext';
import { SECTIONS, prefetch, getLenis } from './index';
import { Wordmark } from '../brand/Wordmark';

const ROLES = [
  { no: '01', title: 'I build', text: 'Students who join hackathons and want proof of their work', to: '/h' },
  { no: '02', title: 'I host', text: 'Colleges, communities and companies that run hackathons', to: '/h/host' },
  { no: '03', title: 'I hire', text: 'Teams who want to hire from proof, not claims', to: '/verify' },
];

/** A hand-drawn loop, drawn by animating its stroke (pathLength = 1). */
const ChalkCircle = () => (
  <svg className="ch-circle" viewBox="0 0 200 80" preserveAspectRatio="none" aria-hidden="true">
    <path pathLength={1} d="M30 18 C 70 4, 160 6, 186 30 C 204 50, 160 76, 98 76 C 40 76, 6 62, 10 40 C 13 22, 42 13, 74 11" />
  </svg>
);

type Phase = 'closed' | 'open' | 'closing';

export function useChalkMenu() {
  const [phase, setPhase] = useState<Phase>('closed');
  const open = useCallback(() => setPhase('open'), []);
  const close = useCallback(() => setPhase((p) => (p === 'open' ? 'closing' : p)), []);
  const closed = useCallback(() => setPhase((p) => (p === 'closing' ? 'closed' : p)), []);
  return { phase, open, close, closed, toggle: () => (phase === 'open' ? close() : open()) };
}

const EASE = 'cubic-bezier(.76, 0, .24, 1)';

/** Where the circle starts (the burger's centre) and how big it must grow to cover the screen. */
function circleOrigin() {
  const b = document.querySelector('.ch-burger')?.getBoundingClientRect();
  const cx = b ? b.left + b.width / 2 : window.innerWidth - 40;
  const cy = b ? b.top + b.height / 2 : 35;
  const r = Math.ceil(Math.hypot(Math.max(cx, window.innerWidth - cx), Math.max(cy, window.innerHeight - cy))) + 24;
  return { cx, cy, r };
}

export function Burger({ open, onClick }: { open: boolean; onClick: () => void }) {
  return (
    <button type="button" className="ch-burger" aria-label={open ? 'Close menu' : 'Open menu'} aria-expanded={open} aria-controls="chalk-menu" onClick={onClick}>
      <span /><span /><span />
    </button>
  );
}

export function ChalkMenu({ phase, onClose, onClosed }: { phase: Phase; onClose: () => void; onClosed: () => void }) {
  const { user, role, logout } = useAuth() as any;
  const { pathname } = useLocation();
  const boardRef = useRef<HTMLDivElement | null>(null);
  const [written, setWritten] = useState(false);
  const anim = useRef<Animation | null>(null);

  // Drive the circle with the Web Animations API: it always starts from the board's current shape,
  // so it can't skip the first frame (the old class toggle did when the page was busy), and
  // reopening mid-close reverses smoothly from wherever the circle is.
  useLayoutEffect(() => {
    const board = boardRef.current;
    if (!board || phase === 'closed') return;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const { cx, cy, r } = circleOrigin();
    const shut = `circle(0px at ${cx}px ${cy}px)`;
    const full = `circle(${r}px at ${cx}px ${cy}px)`;
    const from = anim.current ? getComputedStyle(board).clipPath : shut;
    anim.current?.cancel();
    if (phase === 'open') {
      board.style.clipPath = from;
      void board.offsetWidth; // commit the starting shape before the chalk starts writing
      setWritten(true);
      if (reduce) { board.style.clipPath = 'none'; anim.current = null; return; }
      anim.current = board.animate([{ clipPath: from }, { clipPath: full }], { duration: 850, easing: EASE, fill: 'forwards' });
      anim.current.onfinish = () => { board.style.clipPath = 'none'; };
    } else {
      if (reduce) { onClosed(); return; }
      const a = board.animate([{ clipPath: from === 'none' ? full : from }, { clipPath: shut }], { duration: 750, easing: EASE, fill: 'forwards' });
      anim.current = a;
      let done = false;
      const finish = () => { if (done || anim.current !== a) return; done = true; anim.current = null; onClosed(); };
      a.onfinish = finish;
      // Safety net: throttled tabs can delay 'finish'; never leave the board stuck on screen
      const t = setTimeout(() => { a.finish(); finish(); }, 1100);
      return () => clearTimeout(t);
    }
  }, [phase]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (phase === 'closed') { setWritten(false); anim.current = null; } }, [phase]);

  // Close when the route changes (a link was used)
  const first = useRef(true);
  useEffect(() => { if (first.current) { first.current = false; return; } onClose(); }, [pathname]); // eslint-disable-line react-hooks/exhaustive-deps

  // Lock page scroll, Esc to close, keep focus inside the board
  useEffect(() => {
    if (phase === 'closed') return;
    const lenis = getLenis();
    lenis?.stop();
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const prevFocus = document.activeElement as HTMLElement | null;
    setTimeout(() => boardRef.current?.querySelector<HTMLElement>('.ch-close')?.focus(), 60);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.preventDefault(); onClose(); }
      if (e.key === 'Tab' && boardRef.current) {
        const items = [...boardRef.current.querySelectorAll<HTMLElement>('a[href], button:not([disabled])')].filter((el) => el.offsetParent !== null);
        if (!items.length) return;
        const firstEl = items[0], last = items[items.length - 1];
        if (e.shiftKey && document.activeElement === firstEl) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); firstEl.focus(); }
      }
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prevOverflow;
      lenis?.start();
      prevFocus?.focus?.();
    };
  }, [phase === 'closed']); // eslint-disable-line react-hooks/exhaustive-deps

  if (phase === 'closed') return null;
  const cls = phase === 'closing' ? 'open closing' : written ? 'open' : '';
  const dashboard = role === 'institution' ? '/h/host' : role === 'judge' ? '/h/judge' : role === 'admin' || role === 'super_admin' ? '/admin' : '/dashboard/learner';
  let i = 0;

  return createPortal(
    <div id="chalk-menu" ref={boardRef} className={`ch-board ${cls}`} role="dialog" aria-modal="true" aria-label="Menu">
      <div className="r-wrap ch-top">
        <Link to="/" className="ch-logo" aria-label="STUDLYF home"><Wordmark /></Link>
        <button type="button" className="ch-close" aria-label="Close menu" onClick={onClose}>✕</button>
      </div>

      <div className="r-wrap ch-body" data-lenis-prevent>
        <section>
          <p className="ch-kicker ch-write" style={{ ['--i' as any]: i++ }}>Pick your side</p>
          <h2 className="ch-title ch-write" style={{ ['--i' as any]: i++ }}>Where to<em>?</em></h2>
          <div className="ch-roles">
            {ROLES.map((r) => (
              <Link key={r.no} to={r.to} className="ch-role ch-write" style={{ ['--i' as any]: i++ }} onMouseEnter={() => prefetch(r.to)}>
                <span className="n">{r.no}</span>
                <span><b>{r.title}</b><span className="d">{r.text}</span></span>
                <span className="ar" aria-hidden="true">→</span>
              </Link>
            ))}
          </div>
        </section>

        <nav className="ch-links" aria-label="Sections">
          {SECTIONS.map((s) => (
            <div key={s.id} className="ch-item">
              <Link to={s.to} className="ch-link ch-write" style={{ ['--i' as any]: i++ }} onMouseEnter={() => prefetch(s.to)}>
                <span className="no">{s.no}</span>
                <span className="t">{s.label}<ChalkCircle /></span>
              </Link>
              {s.links.length > 1 && (
                <div className="ch-subs">
                  {s.links.map((l) => <Link key={l.to} to={l.to} onMouseEnter={() => prefetch(l.to)}>{l.label}</Link>)}
                </div>
              )}
            </div>
          ))}
        </nav>
      </div>

      <div className="ch-foot">
        <div className="r-wrap ch-foot-in">
          <div>
            {user ? (
              <>
                <Link to={dashboard}>Dashboard</Link>
                <Link to="/dashboard/profile">My profile</Link>
                <a href="#logout" onClick={(e) => { e.preventDefault(); logout(); onClose(); }}>Log out</a>
              </>
            ) : (
              <>
                <Link to="/login">Log in</Link>
                <Link to="/signup">Create a free account</Link>
              </>
            )}
            <Link to="/verify">Verify a certificate</Link>
          </div>
          <div>
            <a href="https://www.instagram.com/studlyf.in/" target="_blank" rel="noreferrer">Instagram</a>
            <a href="https://whatsapp.com/channel/0029VbCHsjAHVvTRqLfOau24/113" target="_blank" rel="noreferrer">WhatsApp</a>
            <a href="mailto:support@studlyf.com">Email</a>
          </div>
        </div>
        <div className="ch-ledge" aria-hidden="true">
          <span className="ch-chalkstick" />
          <span className="ch-duster" />
        </div>
      </div>
    </div>,
    document.body,
  );
}
