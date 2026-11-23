/**
 * Scroll story 2, "Proof climbs. Claims slide.": a 6×5 snakes & ladders board where the green
 * Proof token climbs ladders and the orange Claims token slides down snakes, one move per
 * eighth of the 950vh section.
 *
 * The tokens are scrubbed by scroll, not fired on a timer: each move plays across the first
 * ~80% of its slice of the section (Proof first, then Claims), so scrolling back plays it in
 * reverse. A small easing loop chases the scroll position, which keeps the motion smooth on
 * wheels that jump. Tokens are moved by writing transforms directly (no React render per frame).
 */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { BOARD_MOVES, LADDERS, SNAKES, SPECIAL_SQUARES, squarePos, type Leg } from '../../data/board';
import { STEPS, StepCard, StoryHead, clamp, toStep, useScrollProgress } from './shared';

const W = 600, H = 500;            // board units
const TOKEN_Y = -4;                // tokens sit a touch above the square centre, clear of its label
const SHARE = 18;                  // tokens on the same square shuffle apart by this much each

type P = { x: number; y: number };

const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
const easeSine = (t: number) => -(Math.cos(Math.PI * t) - 1) / 2;
const centre = (n: number): P => { const s = squarePos(n); return { x: s.x, y: s.y }; };

/** Catmull-Rom through the waypoints → dense polyline, plus cumulative arc length. */
function spline(pts: [number, number][], per = 22) {
  const line: P[] = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[i], c = pts[i + 1], d = pts[Math.min(pts.length - 1, i + 2)];
    for (let j = 0; j < per; j++) {
      const t = j / per, t2 = t * t, t3 = t2 * t;
      const f = (p0: number, p1: number, p2: number, p3: number) =>
        0.5 * (2 * p1 + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3);
      line.push({ x: f(a[0], b[0], c[0], d[0]), y: f(a[1], b[1], c[1], d[1]) });
    }
  }
  const last = pts[pts.length - 1];
  line.push({ x: last[0], y: last[1] });
  const cum = [0];
  for (let i = 1; i < line.length; i++) cum.push(cum[i - 1] + Math.hypot(line[i].x - line[i - 1].x, line[i].y - line[i - 1].y));
  return { line, cum, len: cum[cum.length - 1] };
}
type Curve = ReturnType<typeof spline>;

function along(c: Curve, d: number): P {
  d = clamp(d, 0, c.len);
  let i = 1;
  while (i < c.cum.length - 1 && c.cum[i] < d) i++;
  const seg = c.cum[i] - c.cum[i - 1] || 1, f = (d - c.cum[i - 1]) / seg;
  return { x: c.line[i - 1].x + (c.line[i].x - c.line[i - 1].x) * f, y: c.line[i - 1].y + (c.line[i].y - c.line[i - 1].y) * f };
}

const SNAKE_CURVES = SNAKES.map((s) => spline(s.pts));

// ── token tracks ──────────────────────────────────────────────────────────────────────────

type Pose = { x: number; y: number; lift: number; tilt: number };
type Piece = { w: number; at: (u: number) => Pose };

function legEnd(start: number, leg: Leg) {
  return leg.kind === 'walk' ? leg.to : leg.kind === 'ladder' ? LADDERS[leg.i].to : SNAKES[leg.i].to;
}

function piece(start: number, leg: Leg): Piece {
  if (leg.kind === 'walk') {
    const dir = Math.sign(leg.to - start) || 1, k = Math.abs(leg.to - start);
    return {
      w: k,
      at: (u) => {
        const s = Math.min(k - 1, Math.floor(u * k)), f = u * k - s;
        const a = centre(start + dir * s), b = centre(start + dir * (s + 1)), e = easeInOut(f);
        const hop = Math.sin(Math.PI * f);
        return { x: a.x + (b.x - a.x) * e, y: a.y + (b.y - a.y) * e, lift: hop * 22, tilt: hop * Math.sign(b.x - a.x || 1) * 8 };
      },
    };
  }
  if (leg.kind === 'ladder') {
    const a = centre(LADDERS[leg.i].from), b = centre(LADDERS[leg.i].to);
    return { w: 2.6, at: (u) => { const e = easeInOut(u); return { x: a.x + (b.x - a.x) * e, y: a.y + (b.y - a.y) * e, lift: Math.sin(Math.PI * u) * 8, tilt: 0 }; } };
  }
  const c = SNAKE_CURVES[leg.i];
  return { w: c.len / 110, at: (u) => { const p = along(c, easeSine(u) * c.len); return { ...p, lift: 0, tilt: Math.sin(u * Math.PI * 4) * 10 * (1 - u) }; } };
}

/** A token's whole move as one 0–1 function, legs weighted by how far they travel. */
function track(start: number, legs: Leg[]) {
  const pieces: Piece[] = [];
  let at = start;
  for (const leg of legs) { pieces.push(piece(at, leg)); at = legEnd(at, leg); }
  const total = pieces.reduce((s, p) => s + p.w, 0);
  const rest = centre(start);
  return {
    end: at,
    at(t: number): Pose {
      if (!pieces.length) return { ...rest, lift: 0, tilt: 0 };
      let x = clamp(t, 0, 1) * total;
      for (const p of pieces) { if (x <= p.w) return p.at(x / p.w); x -= p.w; }
      return pieces[pieces.length - 1].at(1);
    },
  };
}

const TRACKS = (() => {
  let proof = 1, claims = 1;
  return BOARD_MOVES.map((m) => {
    const t = { proof: track(proof, m.proof), claims: track(claims, m.claims) };
    proof = t.proof.end; claims = t.claims.end;
    return t;
  });
})();

// ── board art ─────────────────────────────────────────────────────────────────────────────

function LadderArt({ i }: { i: number }) {
  const A = centre(LADDERS[i].from), B = centre(LADDERS[i].to);
  const dx = B.x - A.x, dy = B.y - A.y, len = Math.hypot(dx, dy), nx = (-dy / len) * 15, ny = (dx / len) * 15;
  // pull both ends in a little so the feet tuck under the tokens
  const ux = dx / len, uy = dy / len, a = { x: A.x + ux * 6, y: A.y + uy * 6 }, b = { x: B.x - ux * 6, y: B.y - uy * 6 };
  const rails = [1, -1].map((s) => ({ x1: a.x + nx * s, y1: a.y + ny * s, x2: b.x + nx * s, y2: b.y + ny * s }));
  const n = Math.max(3, Math.round(len / 30));
  const rungs = Array.from({ length: n - 1 }, (_, k) => {
    const t = (k + 1) / n, cx = a.x + (b.x - a.x) * t, cy = a.y + (b.y - a.y) * t;
    return { x1: cx + nx, y1: cy + ny, x2: cx - nx, y2: cy - ny };
  });
  return (
    <>
      <g className="bd-drop">{[...rails, ...rungs].map((l, k) => <line key={k} {...l} />)}</g>
      <g className="bd-rung-o">{rungs.map((l, k) => <line key={k} {...l} />)}</g>
      <g className="bd-rung">{rungs.map((l, k) => <line key={k} {...l} />)}</g>
      <g className="bd-rail-o">{rails.map((l, k) => <line key={k} {...l} />)}</g>
      <g className="bd-rail">{rails.map((l, k) => <line key={k} {...l} />)}</g>
    </>
  );
}

function SnakeArt({ i }: { i: number }) {
  const c = SNAKE_CURVES[i];
  const { body, spots, head, angle } = useMemo(() => {
    const L: P[] = [], R: P[] = [];
    const width = (s: number) => 1.6 + 10.4 * (1 - s ** 1.5);
    c.line.forEach((p, k) => {
      const q = c.line[Math.min(c.line.length - 1, k + 1)], o = c.line[Math.max(0, k - 1)];
      const tx = q.x - o.x, ty = q.y - o.y, tl = Math.hypot(tx, ty) || 1, w = width(c.cum[k] / c.len);
      L.push({ x: p.x - (ty / tl) * w, y: p.y + (tx / tl) * w });
      R.push({ x: p.x + (ty / tl) * w, y: p.y - (tx / tl) * w });
    });
    const f = (p: P) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
    const d = `M${L.map(f).join(' L')} L${R.reverse().map(f).join(' L')} Z`;
    const sp: { x: number; y: number; r: number }[] = [];
    for (let s = 30; s < c.len - 18; s += 19) { const p = along(c, s); sp.push({ ...p, r: width(s / c.len) * 0.36 }); }
    const h = c.line[0], nxt = along(c, 12);
    return { body: d, spots: sp, head: h, angle: (Math.atan2(h.y - nxt.y, h.x - nxt.x) * 180) / Math.PI };
  }, [c]);
  const tone = SNAKES[i].body;
  return (
    <>
      <path d={body} className="bd-drop-fill" transform="translate(4 5)" />
      <path d={body} className={`bd-snake ${tone}`} />
      <g className="bd-spots">{spots.map((s, k) => <circle key={k} cx={s.x} cy={s.y} r={s.r} />)}</g>
      <g transform={`translate(${head.x} ${head.y}) rotate(${angle})`}>
        <path d="M18,0 L29,0 M29,0 L34,-4 M29,0 L34,4" className="bd-tongue" />
        <ellipse cx={3} cy={4} rx={20} ry={16} className="bd-drop-fill" />
        <ellipse cx={0} cy={0} rx={20} ry={16} className={`bd-snake ${tone}`} />
        <circle cx={7} cy={-7} r={5} className="bd-eye" /><circle cx={7} cy={7} r={5} className="bd-eye" />
        <circle cx={8.5} cy={-7} r={2.2} className="bd-pupil" /><circle cx={8.5} cy={7} r={2.2} className="bd-pupil" />
      </g>
    </>
  );
}

const CELLS = Array.from({ length: 30 }, (_, k) => {
  const n = k + 1, p = squarePos(n);
  return { n, ...p, special: SPECIAL_SQUARES[n] };
});

function BoardArt({ hazard }: { hazard?: { kind: 'ladder' | 'snake'; i: number } }) {
  const cls = (kind: 'ladder' | 'snake', i: number) => `bd-hz${hazard ? (hazard.kind === kind && hazard.i === i ? ' on' : ' dim') : ''}`;
  const cellArt = useMemo(() => (
    <>
      {CELLS.map(({ n, x, y, col, row, special }) => (
        <rect key={n} x={x - 50} y={y - 50} width={100} height={100}
          className={`bd-cell ${special ? `t-${special.tone}` : (col + row) % 2 ? 'a' : 'b'}`} />
      ))}
      {[1, 2, 3, 4, 5].map((c) => <line key={`v${c}`} x1={c * 100} y1={0} x2={c * 100} y2={H} className="bd-gridline" />)}
      {[1, 2, 3, 4].map((r) => <line key={`h${r}`} x1={0} y1={r * 100} x2={W} y2={r * 100} className="bd-gridline" />)}
      <path className="bd-star" transform="translate(550 46)"
        d="M0,-24 L6.5,-8 L23,-7.5 L10.5,3 L14.5,19.5 L0,10 L-14.5,19.5 L-10.5,3 L-23,-7.5 L-6.5,-8 Z" />
    </>
  ), []);
  return (
    <svg className="bd-svg" viewBox={`0 0 ${W} ${H}`} aria-hidden="true">
      {cellArt}
      {LADDERS.map((_, i) => <g key={`l${i}`} className={cls('ladder', i)}><LadderArt i={i} /></g>)}
      {SNAKES.map((_, i) => <g key={`s${i}`} className={cls('snake', i)}><SnakeArt i={i} /></g>)}
    </svg>
  );
}

const pct = (v: number, of: number) => `${(v / of) * 100}%`;
const CONFETTI = Array.from({ length: 14 }, (_, k) => ({ a: (k / 14) * 360 + (k % 2) * 11, d: 46 + (k % 3) * 16, c: ['yellow', 'pink', 'blue', 'green'][k % 4] }));

// ── story ─────────────────────────────────────────────────────────────────────────────────

export function BoardStory() {
  const story = useRef<HTMLDivElement>(null);
  const board = useRef<HTMLDivElement>(null);
  const proofEl = useRef<HTMLDivElement>(null);
  const claimsEl = useRef<HTMLDivElement>(null);
  const [step, setStep] = useState(0);
  const target = useRef(0), shown = useRef(0), raf = useRef(0), last = useRef(0), size = useRef({ w: 0, h: 0 });
  const reduced = useRef(false);

  const paint = (p: number) => {
    const { w: bw, h: bh } = size.current;
    if (!bw || !proofEl.current || !claimsEl.current || !board.current) return;
    const s = Math.min(STEPS - 1, Math.floor(p * STEPS));
    const w = reduced.current ? 1 : clamp(p * STEPS - s, 0, 1);
    const t = TRACKS[s];
    const pt = clamp((w - 0.05) / 0.38, 0, 1), ct = clamp((w - 0.42) / 0.4, 0, 1);
    const a = t.proof.at(pt), b = t.claims.at(ct);
    const near = clamp(1 - Math.hypot(a.x - b.x, a.y - b.y) / 60, 0, 1) * SHARE;
    const put = (el: HTMLDivElement, q: Pose, dx: number) => {
      el.style.transform = `translate(${((q.x + dx) / W) * bw}px, ${((q.y + TOKEN_Y) / H) * bh}px)`;
      el.style.setProperty('--lift', `${(-q.lift / W) * bw}px`);
      el.style.setProperty('--tilt', `${q.tilt}deg`);
      el.style.setProperty('--shade', `${1 - q.lift / 40}`);
    };
    put(proofEl.current, a, -near);
    put(claimsEl.current, b, near);
    board.current.classList.toggle('won', s === STEPS - 1 && pt >= 1);
  };

  // ease toward the scroll position at the same speed on any refresh rate (~110ms time constant)
  const frame = (now: number) => {
    raf.current = 0;
    const dt = Math.min(64, last.current ? now - last.current : 16);
    last.current = now;
    const d = target.current - shown.current;
    shown.current = reduced.current || Math.abs(d) < 0.0004 ? target.current : shown.current + d * (1 - Math.exp(-dt / 110));
    paint(shown.current);
    if (shown.current !== target.current) raf.current = requestAnimationFrame(frame);
    else last.current = 0;
  };
  const kick = () => { if (!raf.current) raf.current = requestAnimationFrame(frame); };

  useScrollProgress(story, (p) => { target.current = p; setStep(toStep(p)); kick(); });

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const sync = () => { reduced.current = mq.matches; kick(); };
    sync();
    mq.addEventListener('change', sync);
    const el = board.current;
    const ro = new ResizeObserver(() => { if (el) size.current = { w: el.clientWidth, h: el.clientHeight }; paint(shown.current); });
    if (el) ro.observe(el);
    return () => { mq.removeEventListener('change', sync); ro.disconnect(); cancelAnimationFrame(raf.current); raf.current = 0; };
    // paint/kick only read refs
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const m = BOARD_MOVES[step];
  const goal = squarePos(30);
  return (
    <section id="journey" className="st-root st-cream" aria-labelledby="journey-title">
      <StoryHead eyebrow="Part 2 · The game" tone="pink"
        title={<span id="journey-title">Proof climbs.<br />Claims slide.</span>}
        lead="Two players start on square one. Green builds real proof on STUDLYF. Orange just keeps adding claims. Scroll to play from first project to first offer.">
        <div className="bd-legend">
          <span className="st-sticker tone-green"><i className="bd-dot proof" /> Green = builder with proof</span>
          <span className="st-sticker tone-orange"><i className="bd-dot claims" /> Orange = resume claims</span>
        </div>
      </StoryHead>
      <div className="st-story" ref={story} style={{ height: '950vh' }}>
        <div className="st-pin">
          <div className="r-wrap st-grid">
            <StepCard label="Move" step={step} tag={m.tag} tone={m.tone} title={m.title} text={m.text} lock={m.lock}>
              <div className="bd-chips">
                {m.chips.map((c) => <span key={c.text} className={`st-sticker ${c.kind === 'up' ? 'tone-green' : c.kind === 'down' ? 'tone-claim' : ''}`}>{c.text}</span>)}
              </div>
            </StepCard>
            <div className="bd-board" ref={board} role="img" aria-label={`Snakes and ladders board, move ${step + 1} of ${STEPS}: ${m.title}`}>
              <BoardArt hazard={m.hazard} />
              <div className="bd-marks" aria-hidden="true">
                {CELLS.map(({ n, x, y, special }) => (
                  <React.Fragment key={n}>
                    <span className={`bd-n${n === 30 ? ' goal' : ''}`} style={{ left: pct(x - 45, W), top: pct(y - 45, H) }}>{n}</span>
                    {special && <span className={`bd-lab t-${special.tone}`} style={{ left: pct(x, W), top: pct(y + 35, H) }}>{special.label}</span>}
                  </React.Fragment>
                ))}
                {LADDERS.map((l, i) => (
                  <span key={`lc${i}`} className={`bd-call up${m.hazard?.kind === 'ladder' && m.hazard.i === i ? ' on' : ''}`}
                    style={{ left: pct(l.callout[0], W), top: pct(l.callout[1], H) }}>↑ {l.label}</span>
                ))}
                {SNAKES.map((s, i) => (
                  <span key={`sc${i}`} className={`bd-call down${m.hazard?.kind === 'snake' && m.hazard.i === i ? ' on' : ''}`}
                    style={{ left: pct(s.callout[0], W), top: pct(s.callout[1], H) }}>↓ {s.label}</span>
                ))}
                <div className="bd-confetti" style={{ left: pct(goal.x, W), top: pct(goal.y, H) }}>
                  {CONFETTI.map((c, k) => <i key={k} className={`tone-${c.c}`} style={{ '--a': `${c.a}deg`, '--d': `${c.d}px`, '--k': k } as React.CSSProperties} />)}
                </div>
              </div>
              <div className="bd-token claims" ref={claimsEl} aria-hidden="true"><span className="sh" /><span className="bd-body"><em>Claims</em></span></div>
              <div className="bd-token proof" ref={proofEl} aria-hidden="true"><span className="sh" /><span className="bd-body"><em>Proof</em></span></div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
