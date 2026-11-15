/**
 * STUDOTT opening: an "admit one" ticket rises onto a dark screen, a NOW PLAYING stamp lands,
 * the stub tears off and the screen rolls up to reveal the page. ~2.6s, skippable with any
 * click or key, and skipped outright for reduced motion. Styles: .r-ott-* in receipt.css.
 */
import React, { useEffect, useRef, useState } from 'react';

const ROLL_AT = 2000; // ms when the screen starts rolling up
const ROLL_MS = 650;  // how long the roll-up takes (matches .r-ott.roll in receipt.css)

export function StudottIntro({ onDone }: { onDone: () => void }) {
  const [rolling, setRolling] = useState(false);
  const skipRef = useRef<() => void>(() => {});
  const onDoneRef = useRef(onDone);
  onDoneRef.current = onDone;

  useEffect(() => {
    let finished = false;
    const finish = () => { if (!finished) { finished = true; onDoneRef.current(); } };
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) { finish(); return; }

    const timers: number[] = [];
    const rollUp = (delay: number) => {
      timers.forEach(window.clearTimeout); timers.length = 0;
      timers.push(window.setTimeout(() => setRolling(true), delay));
      timers.push(window.setTimeout(finish, delay + ROLL_MS));
    };
    rollUp(ROLL_AT);
    let skipped = false;
    const skip = () => { if (!skipped) { skipped = true; rollUp(0); } };
    skipRef.current = skip;
    window.addEventListener('keydown', skip);
    return () => { timers.forEach(window.clearTimeout); window.removeEventListener('keydown', skip); };
  }, []);

  return (
    <div className={`r-ott ${rolling ? 'roll' : ''}`} role="presentation" onClick={() => skipRef.current()}>
      <div className="r-ott-beam" aria-hidden="true" />
      <div className="r-ott-ticket" aria-hidden="true">
        <div className="main">
          <span className="r-mono pre">STUDLYF presents</span>
          <b className="name">STUDOTT</b>
          <span className="tag">Talks worth your evening</span>
          <span className="r-mono row"><span>Screen 01</span><span>Row S</span><span>Seat 26</span></span>
          <span className="code" />
          <span className="r-ott-stamp">Now playing</span>
        </div>
        <div className="stub">
          <span className="r-mono">Admit one</span>
          <b>No. 0001</b>
        </div>
      </div>
      <button type="button" className="r-ott-skip r-mono" onClick={(e) => { e.stopPropagation(); skipRef.current(); }}>Skip intro ↵</button>
    </div>
  );
}
