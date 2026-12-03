/**
 * The STUDLYF wordmark: tight, bold lowercase "studlyf" ending in a small green square, the
 * "proof point". Size it with font-size; the letters take the surrounding text colour.
 */
import React from 'react';

export function Wordmark({ className = '' }: { className?: string }) {
  return (
    <span className={`sl-mark ${className}`} role="img" aria-label="STUDLYF">
      <span aria-hidden="true">studlyf</span>
      <i aria-hidden="true" />
    </span>
  );
}
