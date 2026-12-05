/**
 * First sign-in greeting: the page behind blurs, "welcome" is written in STUDLYF's script
 * and the person's first name settles in underneath. It leaves by itself after a few
 * seconds, or at once on a click or Escape.
 *
 * Shown once: LoginForm calls queueWelcome(name) (welcomeQueue.ts) when the API says this is the account's
 * first sign-in, and <WelcomeGate /> (mounted once in the app) picks it up.
 */
import React, { useCallback, useEffect, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { Handwriting } from './Handwriting';
import { WELCOME } from './lettering';
import { WELCOME_EVENT, takeQueuedWelcome } from './welcomeQueue';

const WRITE = 2.0;

function WelcomeOverlay({ name, onClose }: { name: string; onClose: () => void }) {
  const reduce = useReducedMotion();

  useEffect(() => {
    const t = window.setTimeout(onClose, reduce ? 2600 : (0.25 + WRITE + 2.0) * 1000);
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' || e.key === 'Enter') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => { window.clearTimeout(t); window.removeEventListener('keydown', onKey); };
  }, [onClose, reduce]);

  return (
    <motion.div
      role="dialog"
      aria-modal="true"
      aria-label={name ? `Welcome, ${name}` : 'Welcome'}
      onClick={onClose}
      className="fixed inset-0 z-[99998] flex cursor-pointer flex-col items-center justify-center px-6"
      style={{ WebkitBackdropFilter: 'blur(18px) saturate(1.1)', backdropFilter: 'blur(18px) saturate(1.1)' }}
      initial={{ opacity: 0, backgroundColor: 'rgba(244,241,234,0)' }}
      animate={{ opacity: 1, backgroundColor: 'rgba(244,241,234,0.62)' }}
      exit={{ opacity: 0, transition: { duration: reduce ? 0.15 : 0.45, ease: [0.4, 0, 0.2, 1] } }}
      transition={{ duration: reduce ? 0.15 : 0.4, ease: [0.23, 1, 0.32, 1] }}
    >
      <div className="relative w-[min(600px,84vw)]">
        <Handwriting word={WELCOME} duration={WRITE} delay={0.25} strokeWidth={8.5} className="block h-auto w-full" />
      </div>
      {name && (
        <motion.p
          className="relative mt-3 text-center font-['Manrope',sans-serif] text-[clamp(34px,6vw,64px)] font-extrabold leading-none tracking-[-0.05em] text-[#121212]"
          initial={{ opacity: 0, y: reduce ? 0 : 14, filter: reduce ? 'none' : 'blur(6px)' }}
          animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
          transition={{ delay: reduce ? 0.1 : 0.25 + WRITE - 0.3, duration: 0.6, ease: [0.23, 1, 0.32, 1] }}
        >
          {name}
          <span className="ml-[0.06em] inline-block size-[0.2em] rounded-[0.045em] bg-[#2FD47A] align-baseline" aria-hidden="true" />
        </motion.p>
      )}
      <motion.p
        className="relative mt-8 font-['JetBrains_Mono',monospace] text-[11px] uppercase tracking-[0.18em] text-[#6B665D]"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: reduce ? 0.3 : 0.25 + WRITE + 0.3, duration: 0.5 }}
      >
        Tap anywhere to start
      </motion.p>
    </motion.div>
  );
}

/** Mount once inside the app; shows the greeting when one has been queued. */
export function WelcomeGate() {
  const [name, setName] = useState<string | null>(null);

  useEffect(() => {
    const check = () => { const v = takeQueuedWelcome(); if (v !== null) setName(v); };
    check();
    window.addEventListener(WELCOME_EVENT, check);
    return () => window.removeEventListener(WELCOME_EVENT, check);
  }, []);

  const close = useCallback(() => setName(null), []);

  return <AnimatePresence>{name !== null && <WelcomeOverlay key="welcome" name={name} onClose={close} />}</AnimatePresence>;
}

export default WelcomeGate;
