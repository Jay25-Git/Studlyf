
import React from 'react';
import ReactDOM from 'react-dom/client';
import './styles.css';
import App from './App';

const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error("Could not find root element to mount to");
}

// Performance: images decode off the main thread, so big pictures don't stall scrolling. Images that already set these keep their own values.
const tuneImage = (img: HTMLImageElement) => {
  if (!img.hasAttribute('decoding')) img.decoding = 'async';
};
document.querySelectorAll('img').forEach((n) => tuneImage(n as HTMLImageElement));
new MutationObserver((records) => {
  for (const r of records) r.addedNodes.forEach((n) => {
    if (n instanceof HTMLImageElement) tuneImage(n);
    else if (n instanceof Element) n.querySelectorAll('img').forEach((i) => tuneImage(i as HTMLImageElement));
  });
}).observe(document.documentElement, { childList: true, subtree: true });

const root = ReactDOM.createRoot(rootElement);
root.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);

