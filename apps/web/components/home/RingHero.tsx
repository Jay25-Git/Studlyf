/**
 * Home hero: a ring of STUDLYF receipts turning in 3D around a giant running headline.
 * The headline sits inside the 3D stage at depth 0, so cards on the far side of the ring pass
 * behind the words and cards on the near side pass in front. The ring drifts on its own and
 * scrolling turns it faster. With reduced motion it stands still, front card facing you.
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

  useEffect(() => {
    const ring = ringRef.current;
    if (!ring) return;
    const cards = Array.from(ring.children) as HTMLElement[];
    const step = 360 / cards.length;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let raf = 0, last = performance.now(), drift = 0;

    const paint = (angle: number) => {
      ring.style.transform = `rotateY(${-angle}deg)`;
      cards.forEach((c, i) => {
        // facing = 1 when the card looks straight at you, -1 when it is at the back
        const facing = Math.cos(((i * step - angle) * Math.PI) / 180);
        c.style.setProperty('--face', facing.toFixed(3));
      });
    };

    if (reduce) { paint(0); return; }

    const tick = (now: number) => {
      const dt = Math.min(64, now - last); last = now;
      drift += dt * 0.006; // ~6deg a second
      const y = window.scrollY;
      paint(drift + y * 0.09);
      if (rowA.current) rowA.current.style.transform = `translateX(${-((drift * 2.2 + y * 0.35) % 50)}%)`;
      if (rowB.current) rowB.current.style.transform = `translateX(${-50 + ((drift * 1.6 + y * 0.25) % 50)}%)`;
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
    <section className="rg-hero" aria-labelledby="rg-title">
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
        <p className="r-mono text-[#4A4741]">Free for students · No credit card · Scroll to spin</p>
      </div>
    </section>
  );
}
