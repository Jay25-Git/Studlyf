/**
 * STUDOTT logo: a tiny "admit one" ticket with a play button, plus the wordmark.
 * Matches the STUDOTT intro (StudottIntro.tsx). `compact` hides the wordmark (narrow sidebar).
 * Styles: .r-ottmark in receipt.css.
 */
import React from 'react';

export function StudottMark({ compact = false, size = 'md' }: { compact?: boolean; size?: 'sm' | 'md' }) {
  return (
    <span className={`r-ottmark ${size}`} aria-label="STUDOTT">
      {/* outer span casts the hard shadow; inner span is the notched ticket (a mask would clip its own shadow) */}
      <span className="tixw" aria-hidden="true">
        <span className="tix">
          <svg viewBox="0 0 20 20"><path d="M7 5.2v9.6L15 10z" fill="currentColor" /></svg>
        </span>
      </span>
      {!compact && (
        <span className="word" aria-hidden="true">
          <b>STUDOTT</b>
          <small>by STUDLYF</small>
        </span>
      )}
    </span>
  );
}
