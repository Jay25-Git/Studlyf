/**
 * Shown while a page's code downloads: a thin moving line at the top and a faded wordmark.
 * It fades in only after a short delay (CSS), so quick page switches show nothing at all.
 */
import React from 'react';

export function PageLoader() {
  return (
    <div className="page-loader" role="status" aria-live="polite" aria-label="Loading">
      <div className="page-loader-line" />
      <span className="page-loader-word" aria-hidden="true">studlyf</span>
    </div>
  );
}

export default PageLoader;
