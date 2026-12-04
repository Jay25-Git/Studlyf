/**
 * Run heavy, decorative work (WebGL scenes and the like) only once the visitor first moves
 * (scroll, mouse, touch, key) or after a few quiet seconds, whichever comes first, so it never
 * competes with the first paint. Returns a cancel function.
 */
const EVENTS = ['pointermove', 'pointerdown', 'wheel', 'touchstart', 'keydown', 'scroll'] as const;

let started = false;
const waiting = new Set<() => void>();
let timer: ReturnType<typeof setTimeout> | undefined;

function release() {
  if (started) return;
  started = true;
  EVENTS.forEach((e) => window.removeEventListener(e, release));
  if (timer) clearTimeout(timer);
  const w = window as any;
  const run = () => { waiting.forEach((fn) => fn()); waiting.clear(); };
  w.requestIdleCallback ? w.requestIdleCallback(run, { timeout: 600 }) : setTimeout(run, 50);
}

export function afterFirstInteraction(fn: () => void, maxWait = 4000): () => void {
  if (typeof window === 'undefined') return () => {};
  if (started) {
    let live = true;
    const w = window as any;
    w.requestIdleCallback ? w.requestIdleCallback(() => live && fn(), { timeout: 600 }) : setTimeout(() => live && fn(), 50);
    return () => { live = false; };
  }
  waiting.add(fn);
  if (waiting.size === 1 && !timer) {
    EVENTS.forEach((e) => window.addEventListener(e, release, { passive: true }));
    timer = setTimeout(release, maxWait);
  }
  return () => { waiting.delete(fn); };
}
