/**
 * The STUDLYF wordmark: the original logo, redrawn in the site colours. The whole mark takes the
 * surrounding text colour (black on paper, white on dark); pass `accent` (or set --sl-mark-accent)
 * to colour the T-U-D separately. Size it with font-size, like text. Files for other uses: public/brand/*.svg
 */
import React from 'react';
import { MARK_PATH, MARK_VIEWBOX, WORDMARK_ACCENT, WORDMARK_INK, WORDMARK_VIEWBOX } from './logoPaths';

export function Wordmark({ className = '', accent = 'var(--sl-mark-accent, currentColor)' }: { className?: string; accent?: string }) {
  return (
    <span className={`sl-mark ${className}`} role="img" aria-label="STUDLYF">
      <svg viewBox={WORDMARK_VIEWBOX} aria-hidden="true" focusable="false">
        <path fill="currentColor" d={WORDMARK_INK} />
        <path fill={accent} d={WORDMARK_ACCENT} />
      </svg>
    </span>
  );
}

/** The S mark on its own (app icon, favicon, tight spaces). */
export function LogoMark({ className = '', size = '1em', color = '#1F8A4C' }: { className?: string; size?: string; color?: string }) {
  return (
    <svg className={className} viewBox={MARK_VIEWBOX} width={size} height={size} role="img" aria-label="STUDLYF" focusable="false">
      <path fill={color} d={MARK_PATH} />
    </svg>
  );
}
