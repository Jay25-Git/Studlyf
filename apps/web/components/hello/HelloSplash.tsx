/**
 * Opening screen: "hello" is written across the paper in STUDLYF's own script, then the
 * studlyf. wordmark settles in underneath and the whole screen fades into the site.
 * Any click or key skips it. With reduced motion the words simply appear.
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { Handwriting } from './Handwriting';
import { HELLO } from './lettering';
import { Wordmark } from '../brand/Wordmark';

type Props = { onFinish: () => void };

const WRITE = 2.2; // seconds the pen takes
const HOLD = 1.1; // seconds the finished screen stays

export function HelloSplash({ onFinish }: Props) {
  const reduce = useReducedMotion();
  const [leaving, setLeaving] = useState(false);
  const done = useRef(false);

  const leave = useCallback(() => {
    if (done.current) return;
    done.current = true;
    setLeaving(true);
  }, []);

  useEffect(() => {
    const total = reduce ? 1400 : (0.2 + WRITE + HOLD) * 1000;
    const t = window.setTimeout(leave, total);
    const skip = () => leave();
    window.addEventListener('keydown', skip);
    return () => { window.clearTimeout(t); window.removeEventListener('keydown', skip); };
  }, [leave, reduce]);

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
            <Handwriting word={HELLO} duration={WRITE} className="block h-auto w-full" />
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
