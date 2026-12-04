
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
// Form fields without an id or name: give them a name from their label so browser autofill works
// (no form on the site collects fields via the DOM, so the extra attribute changes nothing else).
const slug = (t: string) => t.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);
const tuneField = (el: HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement) => {
  if (el.id || el.getAttribute('name')) return;
  const label = el.getAttribute('aria-label') || el.getAttribute('placeholder') || el.closest('label')?.textContent || el.getAttribute('type') || el.tagName;
  el.setAttribute('name', slug(String(label)) || 'field');
};
const FIELDS = 'input,select,textarea';
document.querySelectorAll('img').forEach((n) => tuneImage(n as HTMLImageElement));
document.querySelectorAll<HTMLInputElement>(FIELDS).forEach(tuneField);
new MutationObserver((records) => {
  for (const r of records) r.addedNodes.forEach((n) => {
    if (n instanceof HTMLImageElement) tuneImage(n);
    else if (n instanceof HTMLInputElement || n instanceof HTMLSelectElement || n instanceof HTMLTextAreaElement) tuneField(n);
    else if (n instanceof Element) {
      n.querySelectorAll('img').forEach((i) => tuneImage(i as HTMLImageElement));
      n.querySelectorAll<HTMLInputElement>(FIELDS).forEach(tuneField);
    }
  });
}).observe(document.documentElement, { childList: true, subtree: true });

const root = ReactDOM.createRoot(rootElement);
root.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);

