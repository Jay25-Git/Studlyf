/**
 * Scroll story 1, "The Claim Shredder": a resume is fed through a shredder (steps 1–3), then a
 * real profile rebuilds from proof (steps 4–8). The section is 900vh tall; its stage is pinned.
 * Step text changes via state; the continuous shred motion is written straight to the DOM.
 */
import React, { useEffect, useRef, useState } from 'react';
import { SHRED_STEPS, SHRED_STRIPS } from '../../data/shredder';
import { STEPS, StepCard, StoryHead, clamp, useScrollProgress } from './shared';

export function ShredderStory() {
  const story = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const resume = useRef<HTMLDivElement>(null);
  const meter = useRef<HTMLElement>(null);
  const pct = useRef<HTMLElement>(null);
  const strips = useRef<HTMLDivElement>(null);
  const [step, setStep] = useState(0);
  const [score, setScore] = useState(0);
  const stageH = useRef(0);      // measured on resize, not on every scroll frame
  const stripsDone = useRef(false);
  useEffect(() => {
    const st = stage.current;
    if (!st) return;
    const ro = new ResizeObserver(() => { stageH.current = st.clientHeight; stripsDone.current = false; });
    ro.observe(st);
    return () => ro.disconnect();
  }, []);

  useScrollProgress(story, (p) => {
    const f = p * STEPS;
    const k = Math.min(STEPS - 1, Math.floor(f));
    const sub = f - k;
    setStep(k); // React skips the render when k hasn't changed

    // how much of the resume has gone through: 0–8% while it waits, 8–100% while it feeds
    const s = k === 0 ? sub * 0.08 : k === 1 ? 0.08 + sub * 0.92 : 1;
    const shown = Math.round(s * 100);
    if (pct.current) pct.current.textContent = String(shown);
    if (meter.current) meter.current.style.width = `${shown}%`;
    if (resume.current) {
      resume.current.style.transform = `translate(-50%, ${s * 95}%)`;
      resume.current.style.clipPath = `inset(0 0 ${clamp(s * 100, 0, 100)}% 0)`;
      resume.current.style.opacity = s >= 1 ? '0' : '1';
    }
    const kids = strips.current?.children;
    // once the strips have fallen away (step 4+), they stay put: skip the per-frame writes
    const settled = k >= 3;
    if (kids && !(settled && stripsDone.current)) {
      stripsDone.current = settled;
      const maxH = (stageH.current || stage.current?.clientHeight || 0) * 0.42;
      Array.from(kids).forEach((node, i) => {
        const el = node as HTMLElement;
        el.style.height = `${k <= 1 ? s * maxH * (0.75 + 0.25 * ((i * 37) % 10) / 10) : maxH * 0.85}px`;
        if (k === 2) {
          el.style.transform = `translateY(${sub * 120}px) rotate(${(i % 2 ? 1 : -1) * sub * 18}deg)`;
          el.style.opacity = String(1 - sub * 0.8);
        } else if (k < 2) {
          el.style.transform = '';
          el.style.opacity = '1';
        }
      });
    }
  });

  // Judges' score counts up to 86 the first time step 6 is reached; scrolling back resets it.
  useEffect(() => {
    if (step < 5) { setScore(0); return; }
    if (score === 86) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) { setScore(86); return; }
    let raf = 0; let start = 0;
    const f = (ts: number) => {
      start = start || ts;
      const t = Math.min(1, (ts - start) / 700);
      setScore(Math.round(86 * t));
      if (t < 1) raf = requestAnimationFrame(f);
    };
    raf = requestAnimationFrame(f);
    return () => cancelAnimationFrame(raf);
  }, [step >= 5]); // eslint-disable-line react-hooks/exhaustive-deps

  const d = SHRED_STEPS[step];
  const verified = step >= 6;

  return (
    <section id="shredder" className="st-root st-dark" aria-labelledby="shredder-title">
      <StoryHead eyebrow="Part 1 · The shredder" tone="yellow"
        title={<span id="shredder-title">Shred the claims.<br />Keep the proof.</span>}
        lead="Scroll to feed a resume through the Claim Shredder and watch a real profile rebuild from what's left: actual work." />
      <div className="st-story" ref={story} style={{ height: '900vh' }}>
        <div className="st-pin">
          <div className="r-wrap st-grid">
            <StepCard label="Step" step={step} tag={d.tag} tone={d.tone} title={d.title} text={d.text} lock={d.lock}>
              <div className="st-meter-wrap" style={{ display: step < 3 ? 'block' : 'none' }}>
                <span className="r-mono">Shredded <b ref={pct}>0</b>%</span>
                <div className="st-meter"><b ref={meter} /></div>
              </div>
            </StepCard>

            <div ref={stage} className={`st-stage sh-stage ${step >= 3 ? 'rebuild' : ''}`} role="img" aria-label="Animated resume shredder">
              <div className="sh-layer" aria-hidden="true">
                <div className="sh-resume" ref={resume}>
                  <h4>Rahul V.</h4>
                  <div className="sub">B.Tech CSE · Hardworking team player</div>
                  <div className="hr" />
                  <p><b>Objective:</b> To work in a challenging environment.</p>
                  <p><b>Skills:</b> Python (Expert), ML, React, Leadership</p>
                  <p><b>Experience:</b> Led a team of 4</p>
                  <p><b>Achievements:</b> Hackathon finalist</p>
                  <p><b>Other:</b> MS Office, quick learner, passionate</p>
                </div>
                <div className={`sh-machine ${step === 1 ? 'on' : ''}`}><span>Claim Shredder</span><div className="lights"><i /><i /></div></div>
                <div className="sh-strips" ref={strips}>
                  {SHRED_STRIPS.map((s) => <div key={s.label} className={`s tone-${s.tone}`}>{s.label}</div>)}
                </div>
              </div>

              <div className={`sh-stamp ${step === 6 ? 'in' : ''}`} aria-hidden="true">Verified</div>

              <div className="sh-build" aria-hidden="true">
                <div className="pb in">
                  <div className="pf-head">
                    <div className="avatar">RV</div>
                    <div className="who"><h4>Rahul V.</h4><small>B.Tech CSE · Hyderabad</small></div>
                    <span className={`st-sticker vcount ${verified ? 'tone-green' : ''}`}>{verified ? '✓ 3 verified' : '0 verified'}</span>
                  </div>
                </div>
                <div className={`pb proj ${step >= 4 ? 'in' : ''}`}>
                  <span className="r-mono">Project</span>
                  <h5>CityPulse</h5>
                  <div className="desc">Civic issue tracker · repo linked · live demo linked · team lead</div>
                </div>
                <div className="pbrow">
                  <div className={`pb sk ${step >= 4 ? 'in' : ''}`}>
                    <span className="r-mono">Skills</span>
                    <div className="skill">Python <span className={`lvl ${verified ? 'ev' : 'self'}`}>{verified ? 'Evaluated' : 'Self'}</span></div>
                    <div className="skill">React <span className="lvl ed">Evidence</span></div>
                    <div className="skill">ML <span className="lvl self">Self</span></div>
                  </div>
                  <div className={`pb score ${step >= 5 ? 'in' : ''}`}>
                    <span className="r-mono">Judges' score</span>
                    <div className="big">{score}/100</div>
                    <div className="bars"><i><b style={{ right: '16%' }} /></i><i><b style={{ right: '9%' }} /></i><i><b style={{ right: '20%' }} /></i></div>
                  </div>
                </div>
                <div className={`pb invite ${step >= 7 ? 'in' : ''}`}>
                  <span className="ic">✉️</span>
                  <div><span className="r-mono">Hiring team search</span><div className="msg">Invited to interview: "Matches Python + evaluated project"</div></div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
