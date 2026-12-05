/**
 * Writes one of the STUDLYF script words on screen like a pen: the stroke grows from the
 * first letter to the last with a hand-like ease (slow start, quick middle, soft finish).
 * Ink fades into STUDLYF green toward the end of the word.
 */
import React, { useId } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import type { Lettering } from './lettering';

type Props = {
  word: Lettering;
  /** Seconds the pen takes to write the whole word. */
  duration?: number;
  delay?: number;
  strokeWidth?: number;
  className?: string;
  onDone?: () => void;
};

export function Handwriting({ word, duration = 2.2, delay = 0.2, strokeWidth = 9, className = '', onDone }: Props) {
  const reduce = useReducedMotion();
  const gradient = `hw-ink-${useId().replace(/:/g, '')}`;

  return (
    <svg viewBox={word.viewBox} className={className} aria-hidden="true" fill="none">
      <defs>
        <linearGradient id={gradient} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#121212" />
          <stop offset="62%" stopColor="#121212" />
          <stop offset="100%" stopColor="#1F8A4C" />
        </linearGradient>
      </defs>
      <motion.path
        d={word.d}
        stroke={`url(#${gradient})`}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
        initial={reduce ? { pathLength: 1, opacity: 0 } : { pathLength: 0, opacity: 1 }}
        animate={{ pathLength: 1, opacity: 1 }}
        transition={
          reduce
            ? { duration: 0.3, delay }
            : { pathLength: { duration, delay, ease: [0.45, 0.05, 0.35, 1] }, opacity: { duration: 0 } }
        }
        onAnimationComplete={onDone}
      />
    </svg>
  );
}

export default Handwriting;
