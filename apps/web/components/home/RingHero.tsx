/**
 * Home hero, scroll-driven in two acts while the frame stays pinned:
 *  1. A full-width hero panel (headline + buttons) tilts and shrinks into the front card of a prism.
 *  2. The prism of tall feature cards turns, one card at a time, while a single line of large text
 *     runs behind it. The text sits at the prism's centre depth, so side cards pass behind the words
 *     and the front card covers them.
 * Reduced motion: no pin, the hero panel shows as a plain section.
 */
import React, { useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import './ring.css';

type Tone = 'ink' | 'yellow' | 'green' | 'blue' | 'pink' | 'lilac';
interface Card { tone: Tone; tag: string; visual: React.ReactNode; lead: string; bold: string }

const Arrow = () => (
  <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" /></svg>
);

const Sparkle = ({ className = '' }: { className?: string }) => (
  <svg className={className} viewBox="0 0 40 40" aria-hidden="true"><path d="M20 0c1.6 10.4 9.6 18.4 20 20-10.4 1.6-18.4 9.6-20 20-1.6-10.4-9.6-18.4-20-20C10.4 18.4 18.4 10.4 20 0z" fill="currentColor" /></svg>
);

const CARDS: Card[] = [
  { tone: 'ink', tag: 'For colleges', visual: <Sparkle className="rg-star" />, lead: 'Host for free —', bold: 'registrations, teams and judging in one place.' },
  { tone: 'yellow', tag: 'Hackathons', visual: <span className="rg-num">214<small>teams, one event</small></span>, lead: 'Run events of any size —', bold: 'no spreadsheets, no forms.' },
  { tone: 'green', tag: 'Judging', visual: <span className="rg-num">92<small>/100</small></span>, lead: 'Judges score online —', bold: 'on one shared rubric.' },
  { tone: 'blue', tag: 'Certificates', visual: <span className="rg-field"><span className="plus">+</span><span className="ph">STUD-HACK-2026-0114</span><span className="go"><Arrow /></span></span>, lead: 'Signed with your college name —', bold: 'anyone can verify them.' },
  { tone: 'pink', tag: 'Placements', visual: <span className="rg-num">#1<small>seen by hiring teams</small></span>, lead: 'Your top teams —', bold: 'in front of recruiters.' },
  { tone: 'lilac', tag: 'HR hiring', visual: <span className="rg-num">Invited<small>to interview</small></span>, lead: 'HR teams hire —', bold: 'straight from the results.' },
];

const WORDS = ['Host hackathons', 'Judge the work', 'Hire from results', 'Built for colleges'];

const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const span = (p: number, a: number, b: number) => clamp((p - a) / (b - a));

export function RingHero({ onStart }: { onStart?: (mode: 'login' | 'signup') => void } = {}) {
  const secRef = useRef<HTMLElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const ringRef = useRef<HTMLDivElement>(null);
  const wordsRef = useRef<HTMLDivElement>(null);
  const rowRef = useRef<HTMLDivElement>(null);
  const hintRef = useRef<HTMLParagraphElement>(null);

  useEffect(() => {
    const sec = secRef.current, stage = stageRef.current, panel = panelRef.current, ring = ringRef.current;
    if (!sec || !stage || !panel || !ring) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    sec.classList.add('rg-live');
    const cards = Array.from(ring.children) as HTMLElement[];
    const n = cards.length, step = 360 / n;
    let raf = 0, last = performance.now(), t = 0, sp = -1;
    // measured once per resize, not on every frame
    let cw = 0, ch = 0, persp = 1600, sw = 0, sh = 0, R = 0;
    const measure = () => {
      const cs = getComputedStyle(stage);
      cw = parseFloat(cs.getPropertyValue('--card-w')); ch = parseFloat(cs.getPropertyValue('--card-h'));
      persp = parseFloat(cs.perspective) || 1600;
      R = cw / (2 * Math.tan(Math.PI / n));
      ring.style.setProperty('--ring-r', `${R}px`);
      sw = stage.clientWidth; sh = stage.clientHeight;
    };
    measure();
    const ro = new ResizeObserver(measure); ro.observe(stage);
    let visible = true;
    const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; }, { rootMargin: '200px 0px' });
    io.observe(sec);

    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      const dt = Math.min(64, now - last); last = now;
      if (!visible) return; // nothing to draw while the hero is off screen
      t += dt / 1000;
      const r = sec.getBoundingClientRect();
      const run = sec.offsetHeight - window.innerHeight;
      const target = run > 0 ? clamp(-r.top / run) : 0;
      sp = sp < 0 ? target : sp + (target - sp) * Math.min(1, dt * 0.012); // glide between wheel steps
      const p = sp;

      const front = persp / (persp - R); // how much bigger the front card looks

      // act 1: panel shrinks and tilts into the front card
      const a = ease(span(p, 0.02, 0.24));
      const w0 = sw, h0 = sh; // starts edge to edge, filling the screen
      const w = w0 + (cw * front - w0) * a, h = h0 + (ch * front - h0) * a;
      const tilt = Math.sin(a * Math.PI);
      panel.style.width = `${w}px`; panel.style.height = `${h}px`;
      panel.style.borderRadius = `${a * 30}px`;
      panel.style.transform = `translate(-50%, -50%) rotateX(${tilt * 16}deg) rotateZ(${-tilt * 7}deg)`;
      panel.style.setProperty('--copy', String(1 - span(p, 0.03, 0.12)));
      panel.style.opacity = String(1 - span(p, 0.22, 0.26));
      panel.style.pointerEvents = p < 0.08 ? 'auto' : 'none';
      if (hintRef.current) hintRef.current.style.opacity = String(1 - span(p, 0, 0.05));

      // act 2: the prism turns, ending on the last card
      const angle = ease(span(p, 0.27, 0.98)) * (360 - step);
      ring.style.transform = `rotateY(${-angle}deg)`;
      const reveal = span(p, 0.16, 0.26);
      cards.forEach((c, i) => {
        c.style.setProperty('--face', Math.cos(((i * step - angle) * Math.PI) / 180).toFixed(3));
        c.style.opacity = String(i === 0 ? span(p, 0.21, 0.25) : reveal);
      });
      if (wordsRef.current) wordsRef.current.style.opacity = String(span(p, 0.14, 0.26));
      if (rowRef.current) rowRef.current.style.transform = `translateX(${-((t * 1.1 + p * 70) % 50)}%)`;
    };
    raf = requestAnimationFrame(tick);
    return () => { cancelAnimationFrame(raf); ro.disconnect(); io.disconnect(); sec.classList.remove('rg-live'); };
  }, []);

  const run = (k: number) => (
    <span key={k} className="rg-run" aria-hidden={k === 1}>
      {WORDS.map((w) => <span key={w} className="rg-word">{w}<i className="rg-sep" /></span>)}
    </span>
  );

  return (
    <section ref={secRef} className="rg-hero" aria-labelledby="rg-title">
      <div className="rg-pin">
        <div className="rg-stage" ref={stageRef}>
          <div className="rg-scene">
            <div className="rg-words" ref={wordsRef} aria-hidden="true">
              <div className="rg-row" ref={rowRef}>{run(0)}{run(1)}</div>
            </div>
            <div className="rg-ring" ref={ringRef}>
              {CARDS.map((c, i) => (
                <article key={c.tag} className={`rg-card tone-${c.tone}`} style={{ ['--i' as any]: i, ['--n' as any]: CARDS.length }}>
                  <header><span className="pill">{c.tag}</span><span className="site">studlyf.in</span></header>
                  <div className="visual">{c.visual}</div>
                  <p className="say">{c.lead} <b>{c.bold}</b></p>
                </article>
              ))}
            </div>
          </div>

          {/* act 1: the hero panel, which becomes the front card */}
          <div className="rg-panel" ref={panelRef}>
            <div className="rg-panel-copy">
              <p className="rg-kicker">STUDLYF · hackathons and hiring</p>
              <h1 id="rg-title" className="rg-h1 no-display">Your hackathon,<br /><span>their next hire.</span></h1>
              <p className="rg-lede">
                Colleges host hackathons on STUDLYF. Judges score the work, results are published, and
                HR teams invite the best builders to interview.
              </p>
              <div className="flex flex-wrap gap-3">
                {onStart
                  ? <button type="button" onClick={() => onStart('signup')} className="rg-btn">Host a hackathon</button>
                  : <Link to="/h/host" className="rg-btn">Host a hackathon</Link>}
                <Link to="/h" className="rg-btn ghost">See live hackathons</Link>
              </div>
              <p className="rg-fine">Free for colleges and students · No credit card</p>
            </div>
            <div className="rg-panel-art" aria-hidden="true"><Sparkle className="rg-star big" /></div>
          </div>
        </div>
        <p className="rg-hint r-mono" ref={hintRef} aria-hidden="true">Scroll ↓</p>
      </div>
    </section>
  );
}
