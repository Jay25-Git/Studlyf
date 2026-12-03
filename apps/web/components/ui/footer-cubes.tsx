/**
 * Rippling isometric cubes behind a footer. The WebGL scene mounts only once the footer comes
 * near the screen, so pages don't pay for it until someone scrolls down.
 * Put it inside a footer that is `relative isolate`; it sits behind the content (-z-10).
 */
import React, { useEffect, useRef, useState } from 'react';
import { BackgroundCubesGrid, type IsometricCubesProps } from './background-cubes-grid';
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
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setNear(true); io.disconnect(); } }, { rootMargin: '400px 0px' });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return (
    <div ref={ref} aria-hidden className={cn('pointer-events-none absolute inset-0 -z-10 overflow-hidden', className)}>
      {near && <BackgroundCubesGrid {...(tone === 'dark' ? DARK : LIGHT)} {...rest} />}
    </div>
  );
}
