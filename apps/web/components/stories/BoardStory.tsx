/**
 * Scroll story 2, "Proof climbs. Claims slide.": a 6×5 snakes & ladders board where the green
 * Proof token climbs ladders and the orange Claims token slides down snakes, one move per
 * eighth of the 950vh section. Ladders/snakes are drawn from the square coordinates.
 */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { BOARD_MOVES, LADDERS, SNAKES, SQUARE_LABELS, squarePos } from '../../data/board';
import { StepCard, StoryHead, toStep, useScrollProgress } from './shared';

const TONES = ['yellow', 'pink', 'blue', 'green', 'orange', 'white'] as const;
const PROOF_OFF = -14; // tokens sit side by side on a shared square
const CLAIMS_OFF = 14;

const at = (n: number, off: number) => {
  const p = squarePos(n);
  return { left: `${((p.x + off) / 600) * 100}%`, top: `${(p.y / 500) * 100}%` };
};

/** The board art: squares + an SVG overlay with ladders, snakes and their labels. */
function BoardArt() {
  const cells = useMemo(() => {
    const out: { n: number; row: number; c: number }[] = [];
    for (let row = 4; row >= 0; row--) for (let c = 0; c < 6; c++) out.push({ n: row % 2 === 0 ? row * 6 + c + 1 : row * 6 + (5 - c) + 1, row, c });
    return out;
  }, []);

  const overlay = useMemo(() => {
    const parts: React.ReactNode[] = [];
    LADDERS.forEach(([a, b, label, lt], li) => {
      const A = squarePos(a), B = squarePos(b);
      const dx = B.x - A.x, dy = B.y - A.y, len = Math.hypot(dx, dy), nx = (-dy / len) * 13, ny = (dx / len) * 13;
      parts.push(<line key={`l${li}a`} x1={A.x + nx} y1={A.y + ny} x2={B.x + nx} y2={B.y + ny} className="bd-rail" />);
      parts.push(<line key={`l${li}b`} x1={A.x - nx} y1={A.y - ny} x2={B.x - nx} y2={B.y - ny} className="bd-rail" />);
      const steps = Math.floor(len / 26);
      for (let i = 1; i < steps; i++) {
        const t = i / steps;
        parts.push(<line key={`l${li}r${i}`} x1={A.x + dx * t + nx} y1={A.y + dy * t + ny} x2={A.x + dx * t - nx} y2={A.y + dy * t - ny} className="bd-rung" />);
      }
      const w = 156, mx = Math.max(w / 2 + 4, Math.min(600 - w / 2 - 4, A.x + dx * lt)), my = A.y + dy * lt;
      parts.push(<g key={`l${li}t`} transform={`translate(${mx},${my})`}><rect x={-w / 2} y={-12} width={w} height={24} rx={5} className="bd-tag up" /><text textAnchor="middle" y={5} className="bd-lbl">{label}</text></g>);
    });
    SNAKES.forEach(([a, b, label, lt], si) => {
      const A = squarePos(a), B = squarePos(b);
      const dx = B.x - A.x, dy = B.y - A.y, nx = -dy * 0.25, ny = dx * 0.25;
      const d = `M${A.x},${A.y} C${A.x + dx * 0.33 + nx},${A.y + dy * 0.33 + ny} ${A.x + dx * 0.66 - nx},${A.y + dy * 0.66 - ny} ${B.x},${B.y}`;
      const body = si === 1 ? 'pink' : 'red';
      parts.push(<path key={`s${si}o`} d={d} className="bd-snake-out" />);
      parts.push(<path key={`s${si}b`} d={d} className={`bd-snake ${body}`} />);
      parts.push(<path key={`s${si}d`} d={d} className="bd-snake-dots" />);
      parts.push(<circle key={`s${si}h`} cx={A.x} cy={A.y} r={19} className={`bd-head ${body}`} />);
      parts.push(<circle key={`s${si}e1`} cx={A.x - 7} cy={A.y - 4} r={5} className="bd-eye" />);
      parts.push(<circle key={`s${si}e2`} cx={A.x + 7} cy={A.y - 4} r={5} className="bd-eye" />);
      const w = label.length * 8.4 + 20, mx = Math.max(w / 2 + 4, Math.min(600 - w / 2 - 4, A.x + dx * lt)), my = A.y + dy * lt + (si === 0 ? 22 : 0);
      parts.push(<g key={`s${si}t`} transform={`translate(${mx},${my})`}><rect x={-w / 2} y={-12} width={w} height={24} rx={5} className="bd-tag down" /><text textAnchor="middle" y={5} className="bd-lbl light">{label}</text></g>);
    });
    return parts;
  }, []);

  return (
    <>
      <div className="bd-grid" aria-hidden="true">
        {cells.map(({ n, row, c }) => (
          <div key={n} className={`sq ${n === 30 ? 'goal' : `tone-${TONES[(n * 7 + row) % 6]}`}`}
            style={{ borderRight: c === 5 ? 'none' : undefined, borderBottom: row === 0 ? 'none' : undefined }}>
            <span className="n">{n}</span>
            {SQUARE_LABELS[n] && <span className="lab">{SQUARE_LABELS[n]}</span>}
          </div>
        ))}
      </div>
      <svg className="bd-over" viewBox="0 0 600 500" preserveAspectRatio="none" aria-hidden="true">{overlay}</svg>
    </>
  );
}

export function BoardStory() {
  const story = useRef<HTMLDivElement>(null);
  const [step, setStep] = useState(0);
  const [proofAt, setProofAt] = useState(1);
  const [claimsAt, setClaimsAt] = useState(1);
  const last = useRef(0);

  useScrollProgress(story, (p) => setStep(toStep(p)));

  // Walk the tokens when the move changes. Forwards: climb the ladder from its foot, step through
  // every square of a slide. Backwards: jump straight to that move's resting squares.
  useEffect(() => {
    const prev = last.current;
    last.current = step;
    if (prev === step) return;
    const m = BOARD_MOVES[step];
    const fwd = step > prev;
    const timers: number[] = [];
    const later = (ms: number, fn: () => void) => timers.push(window.setTimeout(fn, ms));

    if (fwd && m.ladder) { setProofAt(m.ladder[0]); later(420, () => setProofAt(m.ladder![1])); }
    else setProofAt(m.proof[m.proof.length - 1]);

    if (fwd && m.claims.length > 1) m.claims.forEach((n, i) => later(i * 480, () => setClaimsAt(n)));
    else setClaimsAt(m.claims[m.claims.length - 1]);

    return () => timers.forEach(window.clearTimeout);
  }, [step]);

  const m = BOARD_MOVES[step];
  return (
    <section id="journey" className="st-root st-cream" aria-labelledby="journey-title">
      <StoryHead eyebrow="Part 2 · The game" tone="pink"
        title={<span id="journey-title">Proof climbs.<br />Claims slide.</span>}
        lead="Two players start on square one. Green builds real proof on STUDLYF. Orange just keeps adding claims. Scroll to play from first project to first offer.">
        <div className="bd-legend">
          <span className="st-sticker tone-green">● Green = builder with proof</span>
          <span className="st-sticker tone-orange">● Orange = resume claims</span>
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
            <div className="bd-board" role="img" aria-label="Snakes and ladders board showing the STUDLYF journey">
              <BoardArt />
              <div className="bd-token claims" style={at(claimsAt, CLAIMS_OFF)} aria-hidden="true"><em>Claims</em></div>
              <div className="bd-token proof" style={at(proofAt, PROOF_OFF)} aria-hidden="true"><em>Proof</em></div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
