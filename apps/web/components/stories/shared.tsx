/**
 * Shared bits for the pinned scroll stories (Claim Shredder, Snakes & Ladders):
 * the scroll-progress hook and the step card shown beside each stage.
 */
import React, { useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import type { StoryTone } from '../../data/shredder';
import './stories.css';

export const STEPS = 8;
export const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

/**
 * Calls onFrame(progress 0–1) while the tall story section scrolls past, at most once per
 * animation frame. progress = how far the section has scrolled under its pinned stage.
 */
export function useScrollProgress(ref: React.RefObject<HTMLElement | null>, onFrame: (p: number) => void) {
  const cb = useRef(onFrame);
  cb.current = onFrame;
  useEffect(() => {
    let raf = 0, last = -1;
    const run = () => {
      raf = 0;
      const el = ref.current;
      if (!el) return;
      const r = el.getBoundingClientRect();
      const total = el.offsetHeight - window.innerHeight;
      const p = total > 0 ? clamp(-r.top / total, 0, 1) : 0;
      // an off-screen story sits at 0 or 1: don't redo its DOM work on every scroll event
      if (p === last) return;
      last = p;
      cb.current(p);
    };
    const tick = () => { if (!raf) raf = requestAnimationFrame(run); };
    window.addEventListener('scroll', tick, { passive: true });
    const onResize = () => { last = -1; tick(); };
    window.addEventListener('resize', onResize);
    run();
    return () => { window.removeEventListener('scroll', tick); window.removeEventListener('resize', onResize); cancelAnimationFrame(raf); };
  }, [ref]);
}

export const toStep = (p: number) => Math.min(STEPS - 1, Math.floor(p * STEPS));

export function Pips({ step }: { step: number }) {
  return (
    <div className="st-pips" aria-hidden="true">
      {Array.from({ length: STEPS }, (_, i) => <i key={i} className={i <= step ? 'on' : ''} />)}
    </div>
  );
}

export function StepCard({ label, step, tag, tone, title, text, lock, children }: {
  label: 'Step' | 'Move'; step: number; tag: string; tone: StoryTone; title: string; text: string; lock: string; children?: React.ReactNode;
}) {
  return (
    <div className="st-card" aria-live="polite">
      <div className="st-card-top">
        <span className="r-mono">{label} {step + 1} of {STEPS}</span>
        <span className={`st-sticker tone-${tone}`}>{tag}</span>
      </div>
      {/* keyed by step so each move's copy slides in instead of snapping */}
      <div key={step} className="st-swap">
        <h3>{title}</h3>
        <p>{text}</p>
        {children}
      </div>
      <div className="st-card-foot">
        <Pips step={step} />
        <span className="r-mono">Keep scrolling</span>
      </div>
      <Link to="/signup" className="st-lock r-mono"><span aria-hidden="true">🔒</span> {lock}</Link>
    </div>
  );
}

export function StoryHead({ eyebrow, tone, title, lead, children }: { eyebrow: string; tone: StoryTone; title: React.ReactNode; lead: string; children?: React.ReactNode }) {
  return (
    <div className="r-wrap st-head">
      <span className={`st-sticker tone-${tone}`}>{eyebrow}</span>
      <h2 className="r-h2 mt-4">{title}</h2>
      <p className="r-lede mt-4 max-w-[38em]">{lead}</p>
      {children}
    </div>
  );
}
