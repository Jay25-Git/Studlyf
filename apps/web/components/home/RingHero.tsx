/**
 * Home hero: a ring of STUDLYF receipts turning in 3D around a giant running headline.
 * The headline sits inside the 3D stage at depth 0, so cards on the far side of the ring pass
 * behind the words and cards on the near side pass in front. The ring is pinned while you scroll
 * past it and makes one full turn, so every receipt gets its moment in front. With reduced motion it stands still, front card facing you.
 */
import React, { useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import './ring.css';

type Tone = 'yellow' | 'green' | 'blue' | 'pink' | 'orange' | 'lilac' | 'ink' | 'slip';
interface Card { tone: Tone; tag: string; big: string; line: string; foot: string }

const CARDS: Card[] = [
  { tone: 'slip', tag: 'Receipt #2026-0114', big: 'Hireable', line: '4 skills with evidence · 3 projects shipped', foot: 'Total' },
  { tone: 'yellow', tag: 'Hackathon · Rank', big: '#2', line: 'Code for Campus 2026 · 214 teams', foot: 'Scored by 3 judges' },
  { tone: 'green', tag: 'Skill · Python', big: 'Evaluated', line: 'Moved up from self-reported', foot: 'Proof attached' },
  { tone: 'ink', tag: 'Résumé buzzwords', big: '0', line: '"Team player" "Passionate" shredded', foot: 'Claims removed' },
  { tone: 'blue', tag: 'Certificate', big: 'Verified', line: 'STUD-HACK-2026-0114', foot: 'Anyone can check' },
  { tone: 'pink', tag: 'Judge score', big: '92', line: 'Weighted rubric · out of 100', foot: 'Not your résumé' },
  { tone: 'orange', tag: 'Project shipped', big: 'Live', line: 'Repo + demo + your role', foot: 'Evidence for 3 skills' },
  { tone: 'lilac', tag: 'Hiring team', big: 'Invited', line: 'Matched on skills and evidence', foot: 'Found, not applied' },
];

const CLAIMS = ['Team player.', 'Passionate learner.', 'Strong communicator.', 'Quick learner.'];

export function RingHero() {
  const ringRef = useRef<HTMLDivElement>(null);
  const rowA = useRef<HTMLDivElement>(null);
  const rowB = useRef<HTMLDivElement>(null);
  const secRef = useRef<HTMLElement>(null);
  const countRef = useRef<HTMLSpanElement>(null);
  const pipsRef = useRef<HTMLSpanElement>(null);
  const barRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const ring = ringRef.current, sec = secRef.current;
    if (!ring || !sec) return;
    const cards = Array.from(ring.children) as HTMLElement[];
    const n = cards.length, step = 360 / n;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let raf = 0, last = performance.now(), drift = 0, angle = 0, shown = -1;

    const paint = (a: number, p: number) => {
      ring.style.transform = `rotateY(${-a}deg)`;
      cards.forEach((c, i) => {
        // facing = 1 when the card looks straight at you, -1 when it is at the back
        c.style.setProperty('--face', Math.cos(((i * step - a) * Math.PI) / 180).toFixed(3));
      });
      const front = ((Math.round(a / step) % n) + n) % n;
      if (front !== shown) {
        shown = front;
        if (countRef.current) countRef.current.textContent = `${String(front + 1).padStart(2, '0')} / ${String(n).padStart(2, '0')}`;
        pipsRef.current?.querySelectorAll('i').forEach((el, i) => el.classList.toggle('on', i <= front));
      }
      if (barRef.current) barRef.current.style.transform = `scaleX(${p.toFixed(4)})`;
    };

    // scroll progress through the pinned hero, 0 at the top, 1 when it lets go
    const progress = () => {
      const r = sec.getBoundingClientRect();
      const run = sec.offsetHeight - window.innerHeight;
      return run > 0 ? Math.min(1, Math.max(0, -r.top / run)) : 0;
    };

    if (reduce) { paint(0, 0); return; }

    const tick = (now: number) => {
      const dt = Math.min(64, now - last); last = now;
      drift += dt * 0.001;
      const p = progress();
      // one turn across the pin, landing on the last receipt; ease toward it so wheel steps glide
      const target = p * (360 - step) + Math.sin(drift * 0.8) * 4;
      angle += (target - angle) * Math.min(1, dt * 0.009);
      paint(angle, p);
      if (rowA.current) rowA.current.style.transform = `translateX(${-((drift * 1.2 + p * 60) % 50)}%)`;
      if (rowB.current) rowB.current.style.transform = `translateX(${-50 + ((drift * 0.9 + p * 45) % 50)}%)`;
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);

  const claimsRow = (
    <>{[0, 1].map((k) => (
      <span key={k} className="rg-run" aria-hidden={k === 1}>
        {CLAIMS.map((c) => <span key={c} className="rg-claim">{c}</span>)}
      </span>
    ))}</>
  );
  const proofRow = (
    <>{[0, 1].map((k) => (
      <span key={k} className="rg-run" aria-hidden="true">
        {['Show the receipt.', 'Claim less.', 'Prove more.'].map((c) => <span key={c} className="rg-proof">{c}</span>)}
      </span>
    ))}</>
  );

  return (
    <section ref={secRef} className="rg-hero" aria-labelledby="rg-title">
      <div className="rg-pin">
      <h1 id="rg-title" className="sr-only">Your résumé says team player, passionate learner, strong communicator. Show the receipt.</h1>
      <p className="r-eyebrow rg-eyebrow">Your résumé says</p>

      <div className="rg-stage">
        <div className="rg-scene">
          {/* the headline lives at depth 0 inside the scene */}
          <div className="rg-words" aria-hidden="true">
            <div className="rg-row" ref={rowA}>{claimsRow}</div>
            <div className="rg-row b" ref={rowB}>{proofRow}</div>
          </div>
          <div className="rg-ring" ref={ringRef}>
            {CARDS.map((c, i) => (
              <article key={c.tag} className={`rg-card tone-${c.tone}`} style={{ ['--i' as any]: i, ['--n' as any]: CARDS.length, ['--len' as any]: Math.max(3, c.big.length) }}>
                <header><span>STUDLYF</span><span>{String(i + 1).padStart(2, '0')}/{CARDS.length}</span></header>
                <p className="tag">{c.tag}</p>
                <p className="big">{c.big}</p>
                <p className="line">{c.line}</p>
                <div className="perf" />
                <footer><span>{c.foot}</span><span className="ok">✓</span></footer>
                <div className="bars" aria-hidden="true" />
              </article>
            ))}
          </div>
        </div>
      </div>

      <div className="r-wrap rg-copy">
        <p className="r-lede">
          STUDLYF turns what you actually do into proof: projects you ship, hackathons judges score.
          Every piece lands on one profile a recruiter can <span className="r-hl in">check in seconds</span>.
        </p>
        <div className="flex flex-wrap items-center justify-center gap-3">
          <Link to="/signup" className="r-btn proof">Start my receipt <span className="arr">→</span></Link>
          <Link to="/h" className="r-btn">See live hackathons</Link>
        </div>
        <p className="r-mono text-[#4A4741]">Free for students · No credit card</p>
      </div>

      <div className="rg-meter" aria-hidden="true">
        <span className="r-mono">Receipt <span ref={countRef}>01 / 08</span></span>
        <span className="rg-pips" ref={pipsRef}>{CARDS.map((c, i) => <i key={c.tag} className={i === 0 ? 'on' : ''} />)}</span>
        <span className="rg-bar"><span ref={barRef} /></span>
        <span className="r-mono">Keep scrolling</span>
      </div>
      </div>
    </section>
  );
}
