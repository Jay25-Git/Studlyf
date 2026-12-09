/**
 * The dark scroll scenes that follow the home hero:
 *  BeyondScene  - a particle ring turns around a sparkle while "Beyond / résumés" slides in.
 *                 The particles start scattered (claims, shredded) and pull into the ring (proof).
 *  ProofTiles   - big full-bleed tiles slide sideways while the frame stays pinned.
 *  FoundGallery - builder cards float up through the dark at different depths around one line.
 * The glow colour is one token (--af-glow) so the palette can change later in one place.
 * Reduced motion: nothing pins; scenes show as still sections.
 */
import React, { useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { useScrollProgress } from '../stories/shared';
import './after.css';

const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const span = (p: number, a: number, b: number) => clamp((p - a) / (b - a));
const ease = (t: number) => 1 - Math.pow(1 - t, 3);
const reduced = () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const Sparkle = ({ className = '' }: { className?: string }) => (
  <svg className={className} viewBox="0 0 40 40" aria-hidden="true"><path d="M20 0c1.6 10.4 9.6 18.4 20 20-10.4 1.6-18.4 9.6-20 20-1.6-10.4-9.6-18.4-20-20C10.4 18.4 18.4 10.4 20 0z" fill="currentColor" /></svg>
);

/* ── 1. Beyond résumés: particle ring ─────────────────────────────────── */
export function BeyondScene() {
  const sec = useRef<HTMLElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const prog = useRef(0);
  const live = useRef(false);
  useScrollProgress(sec, (p) => {
    prog.current = p;
    const el = sec.current;
    if (!el) return;
    el.style.setProperty('--a', ease(span(p, 0.05, 0.4)).toFixed(3));  // words in
    el.style.setProperty('--b', span(p, 0.72, 0.98).toFixed(3));       // scene out
  });

  useEffect(() => {
    const cv = canvas.current, el = sec.current;
    if (!cv || !el) return;
    const still = reduced();
    if (!still) { el.classList.add('af-live'); live.current = true; }
    const ctx = cv.getContext('2d');
    if (!ctx) return;
    const N = window.innerWidth < 700 ? 1200 : 3600;
    // torus coordinates + a scattered start position for each particle
    const pts = Array.from({ length: N }, () => ({
      u: Math.random() * Math.PI * 2,
      v: Math.random() * Math.PI * 2,
      j: (Math.random() - 0.5) * 0.5,
      sx: (Math.random() - 0.5) * 2.4, sy: (Math.random() - 0.5) * 2.4,
      c: Math.random(),
      s: Math.random() * 1.4 + (window.innerWidth < 700 ? 0.5 : 0.9),
    }));
    const css = getComputedStyle(el);
    const glow = css.getPropertyValue('--af-glow').trim() || '#3ddc84';
    const claim = css.getPropertyValue('--af-claim').trim() || '#ff6b57';
    let raf = 0, t = 0, last = performance.now();
    let visible = true;
    const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; }, { rootMargin: '150px 0px' });
    io.observe(el);
    // dots are grouped by colour and by one of 4 brightness levels, then each group is filled in one go
    const COLORS = [claim, glow, '#f4f1ea'], LEVELS = 4;
    const groups: number[][] = Array.from({ length: COLORS.length * LEVELS }, () => []);
    const draw = (now: number) => {
      if (!still) raf = requestAnimationFrame(draw);
      const dt = Math.min(64, now - last); last = now;
      if (!still && !visible) return; // off screen: skip the work
      t += still ? 0 : dt / 1000;
      const dpr = Math.min(1.5, window.devicePixelRatio || 1);
      const w = cv.clientWidth, h = cv.clientHeight;
      if (cv.width !== Math.round(w * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      const p = still ? 0.5 : prog.current;
      const gather = still ? 1 : ease(span(p, 0, 0.45));        // scattered → ring
      const burst = still ? 0 : span(p, 0.74, 1);                // ring → outward as the scene leaves
      const R = Math.min(w, h) * 0.32, r = R * 0.5;
      const rotY = t * 0.25 + p * 2.2, tiltX = 1.05;
      const cy = Math.cos(rotY), sy = Math.sin(rotY), cx = Math.cos(tiltX), sx = Math.sin(tiltX);
      for (const g of groups) g.length = 0;
      const fade = 1 - burst * 0.85;
      for (const q of pts) {
        const rr = r * (1 + q.j);
        let x = (R + rr * Math.cos(q.v)) * Math.cos(q.u);
        let y = rr * Math.sin(q.v);
        let z = (R + rr * Math.cos(q.v)) * Math.sin(q.u);
        const x1 = x * cy - z * sy; const z1 = x * sy + z * cy;            // turn
        const y2 = y * cx - z1 * sx; const z2 = y * sx + z1 * cx;          // tilt toward you
        const k = 900 / (900 + z2) * (1 + burst * 1.6);
        const tx = w / 2 + x1 * k, ty = h / 2 + y2 * k;
        const fx = w / 2 + q.sx * w * 0.5, fy = h / 2 + q.sy * h * 0.5;
        const px = fx + (tx - fx) * gather, py = fy + (ty - fy) * gather;
        const depth = clamp((z2 + R * 1.4) / (R * 2.8));
        const level = Math.min(LEVELS - 1, Math.floor((1 - depth) * LEVELS));
        const color = gather < 0.6 && q.c < 0.35 ? 0 : q.c < 0.55 ? 1 : 2;
        groups[color * LEVELS + level].push(px, py, q.s * k);
      }
      groups.forEach((g, gi) => {
        if (!g.length) return;
        const level = gi % LEVELS;
        ctx.globalAlpha = (0.25 + 0.75 * ((level + 0.5) / LEVELS)) * fade;
        ctx.fillStyle = COLORS[Math.floor(gi / LEVELS)];
        ctx.beginPath();
        for (let i = 0; i < g.length; i += 3) ctx.rect(g[i], g[i + 1], g[i + 2], g[i + 2]);
        ctx.fill();
      });
      ctx.globalAlpha = 1;
    };
    raf = requestAnimationFrame(draw);
    return () => { cancelAnimationFrame(raf); io.disconnect(); el.classList.remove('af-live'); };
  }, []);

  return (
    <section ref={sec} className="af af-beyond" aria-labelledby="af-beyond-t">
      <div className="af-pin">
        <canvas ref={canvas} className="af-canvas" aria-hidden="true" />
        <Sparkle className="af-spark" />
        <h2 id="af-beyond-t" className="af-giant no-display">
          <span className="w1">Why host</span>
          <span className="w2">with us</span>
        </h2>
        <div className="af-copy">
          <p>Run the whole hackathon in one place: registrations, teams, submissions, judging and results. Free for your college, with nothing to set up.</p>
          <p className="mute">Every winner gets a certificate signed with your college's name, and HR teams see the results, so a weekend hackathon turns into placements.</p>
        </div>
      </div>
    </section>
  );
}

/* ── 2. Proof tiles: pinned sideways track ────────────────────────────── */
const TILES = [
  { to: '/h/host', meta: ['Colleges', 'Free', 'Set up in minutes'], title: 'Host', art: 'rings' },
  { to: '/h', meta: ['Judges', 'One rubric', 'Scored online'], title: 'Judge', art: 'stack' },
  { to: '/verify/STUD-HACK-2026-0114', meta: ['Certificates', 'Signed', 'Verifiable forever'], title: 'Certify', art: 'seal' },
  { to: '/hire', meta: ['HR teams', 'From results', 'Invite to interview'], title: 'Hire', art: 'path' },
];

function TileArt({ kind }: { kind: string }) {
  if (kind === 'rings') return (
    <svg viewBox="0 0 400 400" className="af-art" aria-hidden="true">
      {Array.from({ length: 14 }, (_, i) => <ellipse key={i} cx="200" cy="215" rx={40 + i * 13} ry={70 + i * 17} fill="none" stroke="currentColor" strokeOpacity={0.9 - i * 0.055} strokeWidth="1.4" />)}
      <circle cx="200" cy="215" r="34" fill="#f4f1ea" opacity=".9" />
    </svg>
  );
  if (kind === 'stack') return (
    <svg viewBox="0 0 400 400" className="af-art" aria-hidden="true">
      {Array.from({ length: 9 }, (_, i) => <rect key={i} x={110 + i * 6} y={70 + i * 26} width="180" height="120" rx="14" fill="currentColor" fillOpacity={0.08 + i * 0.07} stroke="#f4f1ea" strokeOpacity={0.15 + i * 0.07} />)}
    </svg>
  );
  if (kind === 'seal') return (
    <svg viewBox="0 0 400 400" className="af-art" aria-hidden="true">
      {Array.from({ length: 48 }, (_, i) => { const a = (i / 48) * Math.PI * 2; return <line key={i} x1={200 + Math.cos(a) * 70} y1={200 + Math.sin(a) * 70} x2={200 + Math.cos(a) * (150 + (i % 3) * 18)} y2={200 + Math.sin(a) * (150 + (i % 3) * 18)} stroke="currentColor" strokeOpacity=".55" strokeWidth="1.3" />; })}
      <circle cx="200" cy="200" r="62" fill="none" stroke="#f4f1ea" strokeWidth="2" />
      <path d="M172 202l19 19 38-42" fill="none" stroke="#f4f1ea" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
  return (
    <svg viewBox="0 0 400 400" className="af-art" aria-hidden="true">
      <path d="M40 360 C 140 330, 90 230, 190 210 S 300 120, 360 40" fill="none" stroke="currentColor" strokeWidth="2.2" strokeDasharray="2 10" strokeLinecap="round" />
      {[[40, 360], [190, 210], [282, 128], [360, 40]].map(([x, y], i) => <circle key={i} cx={x} cy={y} r={i === 3 ? 14 : 8} fill={i === 3 ? '#f4f1ea' : 'currentColor'} />)}
    </svg>
  );
}

export function ProofTiles() {
  const sec = useRef<HTMLElement>(null);
  const track = useRef<HTMLDivElement>(null);
  useEffect(() => { if (!reduced()) sec.current?.classList.add('af-live'); }, []);
  useScrollProgress(sec, (p) => {
    const el = track.current;
    if (!el || reduced()) return;
    const max = el.scrollWidth - window.innerWidth + 32;
    el.style.transform = `translate3d(${-(ease(p) * max)}px, ${(1 - ease(span(p, 0, 0.12))) * 18}vh, 0)`;
  });
  return (
    <section ref={sec} className="af af-tiles" aria-label="How a hackathon on STUDLYF works">
      <div className="af-pin">
        <div className="af-track" ref={track}>
          {TILES.map((t, i) => (
            <Link key={t.title} to={t.to} className={`af-tile art-${t.art}`}>
              <div className="af-meta">{t.meta.map((m) => <span key={m}>{m}</span>)}</div>
              <TileArt kind={t.art} />
              <h3 className="af-tile-t">{t.title}</h3>
              <span className="af-tile-n">{String(i + 1).padStart(2, '0')}</span>
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ── 3. Found gallery: builder cards float through the dark ───────────── */
const PEOPLE = [
  { n: 'Arjun M.', s: 'Hackathon · #1', x: 8, y: 14, w: 15, z: 0.2, h: 330 },
  { n: 'Priya N.', s: 'Hackathon · #2', x: 70, y: 8, w: 12, z: 0.6, h: 140 },
  { n: 'Rohan D.', s: 'Invited · Frontend role', x: 80, y: 46, w: 17, z: 0.1, h: 25 },
  { n: 'Kavya R.', s: 'Certificate · Verified', x: 4, y: 62, w: 13, z: 0.5, h: 200 },
  { n: 'Ishaan G.', s: 'Judge score · 92', x: 38, y: 74, w: 11, z: 0.8, h: 95 },
  { n: 'Sneha P.', s: 'Hired · Data intern', x: 58, y: 70, w: 14, z: 0.3, h: 275 },
  { n: 'Vikram S.', s: 'Team lead · Byte Me', x: 30, y: 4, w: 10, z: 0.9, h: 50 },
  { n: 'Zara K.', s: 'Shortlisted · Backend', x: 88, y: 80, w: 9, z: 0.7, h: 165 },
];

export function FoundGallery({ onStart }: { onStart?: () => void } = {}) {
  const sec = useRef<HTMLElement>(null);
  const items = useRef<(HTMLDivElement | null)[]>([]);
  useEffect(() => { if (!reduced()) sec.current?.classList.add('af-live'); }, []);
  useScrollProgress(sec, (p) => {
    if (reduced()) return;
    items.current.forEach((el, i) => {
      if (!el) return;
      const d = PEOPLE[i].z;
      // nearer cards (small z) travel further, so the field has depth
      el.style.transform = `translate3d(0, ${(0.5 - p) * (90 + (1 - d) * 160)}vh, 0) scale(${1 + (1 - d) * p * 0.25})`;
    });
    sec.current?.style.setProperty('--t', ease(span(p, 0.2, 0.5)).toFixed(3));
  });
  return (
    <section ref={sec} className="af af-found" aria-labelledby="af-found-t">
      <div className="af-pin">
        {PEOPLE.map((p, i) => (
          <div key={p.n} ref={(el) => { items.current[i] = el; }} className="af-person" aria-hidden="true"
            style={{ left: `${p.x}%`, top: `${p.y}%`, width: `clamp(120px, ${p.w}vw, 260px)`, ['--hue' as any]: p.h, opacity: 0.55 + (1 - p.z) * 0.45 }}>
            <div className="ph"><span>{p.n.split(' ').map((s) => s[0]).join('')}</span></div>
            <p><b>{p.n}</b><span>{p.s}</span></p>
          </div>
        ))}
        <div className="af-found-copy">
          <Sparkle className="af-spark sm" />
          <h2 id="af-found-t" className="af-mid no-display">Hired for what<br />they <span>built.</span></h2>
          <p>HR teams post roles, look through hackathon results and invite the builders who did the best work to interview.</p>
          {onStart
            ? <button type="button" onClick={onStart} className="af-cta">Create free account <span aria-hidden="true">→</span></button>
            : <Link to="/signup" className="af-cta">Create free account <span aria-hidden="true">→</span></Link>}
        </div>
      </div>
    </section>
  );
}
