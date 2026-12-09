/**
 * Login intro, "send your proof": a proof card prints as you type, folds into a paper plane,
 * circles a dotted globe on a glowing trail and lands with a hiring team, where a pin pops up.
 * Then "Explore STUDLYF" scrolls into the product story. The whole thing is scroll-driven: the frame
 * pins, and scrolling types the note, folds the card, flies the plane and turns the globe; scrolling
 * back rewinds it. The buttons just move the scroll. The globe can also be dragged.
 * Reduced motion: no pin, the finished state shows still.
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { getLenis } from '../receipt';
import type { Globe } from './proof-globe';
import { afterFirstInteraction } from '../../lib/defer';
import './proof-flight.css';

type Phase = 'typing' | 'ready' | 'folding' | 'flying' | 'landed';

const NOTE = 'Shipped a campus food-waste tracker in React + FastAPI. Ranked #2 of 214 teams at Code for Campus. Judged on the work, not the résumé.';
const DEST = { city: 'Bengaluru' };

const smooth = (t: number) => t * t * (3 - 2 * t);
const today = () => new Date().toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' }).toUpperCase();

const Sparkle = ({ className = '' }: { className?: string }) => (
  <svg className={className} viewBox="0 0 40 40" aria-hidden="true"><path d="M20 0c1.6 10.4 9.6 18.4 20 20-10.4 1.6-18.4 9.6-20 20-1.6-10.4-9.6-18.4-20-20C10.4 18.4 18.4 10.4 20 0z" fill="currentColor" /></svg>
);

/* scroll map, as fractions of the pinned section */
const P_TYPE: [number, number] = [0.02, 0.2];
const P_FOLD: [number, number] = [0.22, 0.34];
const P_LAUNCH: [number, number] = [0.33, 0.4];
const P_FLY: [number, number] = [0.38, 0.85];
const P_LAND = 0.86;
const span = (p: number, [a, b]: [number, number]) => Math.min(1, Math.max(0, (p - a) / (b - a)));
const easeIO = (t: number) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);

export function ProofFlight({ onExplore }: { onExplore?: () => void }) {
  const wrap = useRef<HTMLElement>(null);
  const mount = useRef<HTMLDivElement>(null);
  const pinRef = useRef<HTMLDivElement>(null);
  const [typed, setTyped] = useState(0);
  const [phase, setPhase] = useState<Phase>('typing');
  const reduce = typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* scroll progress drives the DOM story at once; the three.js globe joins when it has loaded */
  useEffect(() => {
    const host = mount.current, sec = wrap.current;
    if (!host || !sec) return;
    let globe: Globe | null = null, dead = false;
    const cancelStart = afterFirstInteraction(() => {
      if (dead) return;
      import('./proof-globe')
        .then(({ createGlobe }) => createGlobe(host, getComputedStyle(sec).getPropertyValue('--pf-glow').trim()))
        .then((g) => { if (dead) g?.dispose(); else globe = g; })
        .catch(() => {});
    });

    let visible = true;
    const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; }, { threshold: 0 });
    io.observe(sec);

    let raf = 0, last = performance.now(), sp = -1, lastTyped = -1, lastPhase = '';
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      const dt = Math.min(64, now - last); last = now;
      if (!visible) return;

      // scroll progress through the pinned section, eased so wheel steps glide
      let target = 1;
      if (!reduce) {
        const r = sec.getBoundingClientRect();
        const run = sec.offsetHeight - window.innerHeight;
        target = run > 0 ? Math.min(1, Math.max(0, -r.top / run)) : 0;
      }
      sp = sp < 0 ? target : sp + (target - sp) * Math.min(1, dt * 0.01);
      const p = sp;

      // DOM side: typing, fold, launch, status
      const t = Math.round(span(p, P_TYPE) * NOTE.length);
      if (t !== lastTyped) { lastTyped = t; setTyped(t); }
      const ph: Phase = p >= P_LAND ? 'landed' : p >= P_FLY[0] ? 'flying' : p >= P_FOLD[0] ? 'folding' : p >= P_TYPE[1] ? 'ready' : 'typing';
      if (ph !== lastPhase) { lastPhase = ph; setPhase(ph); }
      sec.style.setProperty('--fold', easeIO(span(p, P_FOLD)).toFixed(3));
      sec.style.setProperty('--launch', easeIO(span(p, P_LAUNCH)).toFixed(3));
      sec.style.setProperty('--reveal', (0.45 + 0.55 * span(p, [0.16, 0.38])).toFixed(3));
      sec.style.setProperty('--prog', p.toFixed(4));

      if (!globe) return;
      // globe turns with scroll; during the flight it swings round to the destination
      const yawTo = globe.yawTo;
      const yawIdle = (q: number) => yawTo + 1.7 - q * 1.6;
      const e = easeIO(span(p, P_FLY));
      let yaw: number;
      if (p < P_FLY[0]) yaw = yawIdle(p);
      else if (p < P_LAND) {
        let from = yawIdle(P_FLY[0]);
        while (from - yawTo > Math.PI) from -= Math.PI * 2;
        while (yawTo - from > Math.PI) from += Math.PI * 2;
        yaw = from + (yawTo - from) * smooth(Math.min(1, e / 0.7));
      } else yaw = yawTo - (p - P_LAND) * 0.9;
      globe.render({ p, e, flyStart: P_FLY[0], flyEnd: P_FLY[1], land: P_LAND, yaw, now });

      // pin follows the destination on screen
      const pin = pinRef.current;
      if (pin) {
        pin.classList.toggle('show', p >= P_LAND);
        const d = globe.destOnScreen();
        pin.style.transform = `translate(${d.x}px, ${d.y}px)`;
        pin.style.opacity = d.facing ? '' : '0';
      }
    };
    raf = requestAnimationFrame(loop);

    return () => {
      dead = true; cancelStart();
      cancelAnimationFrame(raf); io.disconnect();
      globe?.dispose();
    };
  }, [reduce]);

  /* buttons move the scroll, so the story plays forward (or rewinds) */
  const scrollToProgress = useCallback((p: number, duration = 2.6) => {
    const sec = wrap.current;
    if (!sec) return;
    const y = sec.getBoundingClientRect().top + window.scrollY + p * (sec.offsetHeight - window.innerHeight);
    const lenis = getLenis();
    if (lenis) lenis.scrollTo(y, { duration }); else window.scrollTo({ top: y, behavior: 'smooth' });
  }, []);
  const explore = () => {
    if (onExplore) return onExplore();
    const nextEl = wrap.current?.nextElementSibling as HTMLElement | null;
    if (!nextEl) return;
    const lenis = getLenis();
    if (lenis) lenis.scrollTo(nextEl, { duration: 1.6 }); else nextEl.scrollIntoView({ behavior: 'smooth' });
  };

  const text = NOTE.slice(0, typed);
  const status = phase === 'landed' ? `Landed in ${DEST.city} · 3 hiring teams opened it`
    : phase === 'flying' ? `On its way to hiring teams in ${DEST.city}`
      : phase === 'folding' ? 'Folding your proof…'
        : phase === 'ready' ? 'Your proof, printed and checked' : 'Keep scrolling to write it';

  return (
    <section ref={wrap} className={`pf phase-${phase}${reduce ? '' : ' pf-live'}`} aria-labelledby="pf-title">
      <div className="pf-frame">
        <div className="pf-stage" ref={mount}>
          <div className="pf-pin" ref={pinRef} aria-hidden="true"><span className="stem" /><span className="tag"><Sparkle className="s" />Landed in {DEST.city}</span></div>
        </div>

        <div className="pf-headline">
          <h2 id="pf-title" className="pf-h">Host the hackathon.<br /><span>Get the winners hired.</span></h2>
          <p>Colleges run their hackathons on STUDLYF for free. Judges score every team, winners get signed certificates, and HR teams hire straight from the results.</p>
        </div>

        <div className="pf-card" aria-hidden="true">
          <div className="pf-paper">
            <div className="pf-paper-top">
              <span className="date">{today()}</span>
              <span className="stampbox"><Sparkle className="s" /></span>
              <svg className="mark" viewBox="0 0 90 40" aria-hidden="true">{[8, 16, 24, 32].map((y) => <path key={y} d={`M0 ${y} q 11 -6 22 0 t 22 0 t 22 0 t 22 0`} fill="none" stroke="currentColor" strokeWidth="1.2" />)}<circle cx="62" cy="20" r="15" fill="none" stroke="currentColor" strokeWidth="1.2" /></svg>
            </div>
            <p className="pf-note">{text}<span className="caret" /></p>
            <p className="pf-sign">— You, builder · STUD-HACK-2026-0114</p>
          </div>
          <span className="flap l" /><span className="flap r" />
        </div>

        <div className="pf-compose">
          <div className="pf-to"><span>To</span><span className="chip"><span className="dots"><i /><i /><i /></span>Hiring teams · {DEST.city}</span></div>
          <p className="pf-typed" aria-live="off">{text || <span className="ph">What did you build?</span>}</p>
          <div className="pf-row">
            <span className="pf-status" aria-live="polite">{status}</span>
            {phase === 'landed'
              ? <button type="button" className="pf-send done" onClick={() => scrollToProgress(0, 2)}>Send again</button>
              : <button type="button" className="pf-send" onClick={() => scrollToProgress(P_LAND + 0.01, 4.2)} disabled={phase === 'folding' || phase === 'flying'}>
                {phase === 'folding' || phase === 'flying' ? <>Sending<span className="spin" /></> : <>Send my proof<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M3 11l18-8-8 18-2-8-8-2z" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" /></svg></>}
              </button>}
          </div>
        </div>

        <button type="button" className="pf-explore" onClick={explore}>Explore STUDLYF <span aria-hidden="true">↓</span></button>
        <div className="pf-progress" aria-hidden="true"><span /></div>
      </div>
    </section>
  );
}
