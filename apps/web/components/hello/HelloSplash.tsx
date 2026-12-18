/**
 * Opening screen: "hello" is written across the paper in Kalam (the chalk-menu hand-lettering), then the
 * studlyf. wordmark settles in underneath and the whole screen fades into the site.
 * Any click or key skips it. With reduced motion the words simply appear.
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { Wordmark } from '../brand/Wordmark';

type Props = { onFinish: () => void };

const WRITE = 2.2; // seconds the pen takes
const HOLD = 1.1; // seconds the finished screen stays

export function HelloSplash({ onFinish }: Props) {
  const reduce = useReducedMotion();
  const [leaving, setLeaving] = useState(false);
  // wait (briefly) for Kalam so "hello" never flashes in a fallback font
  const [fontReady, setFontReady] = useState(false);
  const done = useRef(false);

  useEffect(() => {
    let alive = true;
    const ready = () => { if (alive) setFontReady(true); };
    const t = window.setTimeout(ready, 700);
    (document as any).fonts?.load?.('700 100px Kalam').then(ready, ready) ?? ready();
    return () => { alive = false; window.clearTimeout(t); };
  }, []);

  const leave = useCallback(() => {
    if (done.current) return;
    done.current = true;
    setLeaving(true);
  }, []);

  useEffect(() => {
    const skip = () => leave();
    window.addEventListener('keydown', skip);
    return () => window.removeEventListener('keydown', skip);
  }, [leave]);

  useEffect(() => {
    if (!fontReady) return;
    const t = window.setTimeout(leave, reduce ? 1400 : (0.2 + WRITE + HOLD) * 1000);
    return () => window.clearTimeout(t);
  }, [fontReady, leave, reduce]);

  return (
    <AnimatePresence onExitComplete={onFinish}>
      {!leaving && (
        <motion.div
          key="hello"
          role="status"
          aria-label="Hello. STUDLYF is opening"
          onClick={leave}
          className="fixed inset-0 z-[99999] flex cursor-pointer flex-col items-center justify-center bg-[#F4F1EA] px-6"
          initial={{ opacity: 1 }}
          exit={{ opacity: 0, transition: { duration: reduce ? 0.15 : 0.55, ease: [0.4, 0, 0.2, 1] } }}
        >
          <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-[radial-gradient(60%_50%_at_50%_45%,rgba(31,138,76,0.07),transparent_70%)]" />
          <motion.div
            className="relative w-[min(560px,82vw)]"
            exit={reduce ? undefined : { scale: 1.04, transition: { duration: 0.55, ease: [0.4, 0, 0.2, 1] } }}
          >
            <motion.span
              aria-hidden="true"
              className="block pb-[0.12em] text-center leading-none"
              style={{
                fontFamily: 'Kalam, cursive', fontWeight: 700, fontSize: 'min(190px, 30vw)', letterSpacing: '-0.01em',
                background: 'linear-gradient(90deg, #121212 0%, #121212 58%, #1F8A4C 100%)',
                WebkitBackgroundClip: 'text', backgroundClip: 'text', color: 'transparent',
              }}
              initial={reduce ? { opacity: 0 } : { clipPath: 'inset(-10% 100% -10% 0)' }}
              animate={fontReady ? (reduce ? { opacity: 1 } : { clipPath: 'inset(-10% 0% -10% 0)' }) : undefined}
              transition={reduce ? { duration: 0.4 } : { delay: 0.2, duration: WRITE, ease: [0.45, 0.05, 0.25, 1] }}
            >
              hello
            </motion.span>
          </motion.div>
          <motion.div
            className="relative mt-6 text-[26px] text-[#121212] sm:text-[30px]"
            initial={{ opacity: 0, y: reduce ? 0 : 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: reduce ? 0.2 : 0.2 + WRITE - 0.25, duration: 0.5, ease: [0.23, 1, 0.32, 1] }}
          >
            <Wordmark className="!text-[34px] sm:!text-[40px]" />
          </motion.div>
          <span className="sr-only">Press any key to skip</span>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export default HelloSplash;
