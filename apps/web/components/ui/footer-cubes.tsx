/**
 * Rippling isometric cubes behind a footer. The WebGL scene mounts only once the footer comes
 * near the screen and stops again once it's well out of view, so pages only pay for it at the bottom.
 * Put it inside a footer that is `relative isolate`; it sits behind the content (-z-10).
 */
import React, { Suspense, lazy, useEffect, useRef, useState } from 'react';
import type { IsometricCubesProps } from './background-cubes-grid';
// Loaded on demand: three.js stays out of the start-up bundle (the footer is on every page)
const BackgroundCubesGrid = lazy(() => import('./background-cubes-grid').then((m) => ({ default: m.BackgroundCubesGrid })));
import { cn } from '@/lib/utils';
import { afterFirstInteraction } from '@/lib/defer';

/* Dark footers (ink): cubes a shade above ink so text stays readable. Taller waves, stronger
   side contrast and a yellow glow that follows the cursor make the reaction easy to see. */
const DARK: IsometricCubesProps = {
  topColor: '#161616', leftColor: '#2c2c2c', rightColor: '#080808', glowColor: '#FFE24D', glow: 0.2,
  amplitude: 0.95, speed: 8,
};
/* Light footers: paper tones, with enough side contrast for the ripple to read. */
const LIGHT: IsometricCubesProps = {
  topColor: '#F4F1EA', leftColor: '#E4DFD3', rightColor: '#D6CFBF', glowColor: '#1F8A4C', glow: 0.3,
  amplitude: 1.1, speed: 8,
};

export function FooterCubes({ tone = 'dark', className, ...rest }: { tone?: 'dark' | 'light' } & IsometricCubesProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(false);
  const [ready, setReady] = useState(false);
  // the cubes are decoration: wait until the page has painted and the visitor starts moving
  useEffect(() => afterFirstInteraction(() => setReady(true)), []);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    // mount while the footer is near the screen, unmount once it is well out of view (frees the WebGL work)
    const io = new IntersectionObserver(([e]) => setNear(e.isIntersecting), { rootMargin: '300px 0px' });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return (
    <div ref={ref} aria-hidden className={cn('pointer-events-none absolute inset-0 -z-10 overflow-hidden', className)}>
      {near && ready && <Suspense fallback={null}><BackgroundCubesGrid {...(tone === 'dark' ? DARK : LIGHT)} {...rest} /></Suspense>}
    </div>
  );
}
