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

/* Dark footers (ink): cubes a shade above ink so text stays readable; the ripple glows yellow. */
const DARK: IsometricCubesProps = {
  topColor: '#161616', leftColor: '#222222', rightColor: '#0d0d0d', glowColor: '#FFE24D', glow: 0.12,
};
/* Light footers: the source's stone look, pulled toward the paper colour so text stays readable. */
const LIGHT: IsometricCubesProps = {
  topColor: '#F4F1EA', leftColor: '#ECE8DF', rightColor: '#E3DED3', glowColor: '#cfc8b8', glow: 0.35,
};

export function FooterCubes({ tone = 'dark', className, ...rest }: { tone?: 'dark' | 'light' } & IsometricCubesProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(false);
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
      {near && <Suspense fallback={null}><BackgroundCubesGrid {...(tone === 'dark' ? DARK : LIGHT)} {...rest} /></Suspense>}
    </div>
  );
}
