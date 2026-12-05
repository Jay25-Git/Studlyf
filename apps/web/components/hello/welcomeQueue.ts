/** Hands the first-sign-in greeting from LoginForm to <WelcomeGate />, without loading the overlay early. */
export const WELCOME_KEY = 'studlyf_welcome_name';
export const WELCOME_EVENT = 'studlyf:welcome';

export function queueWelcome(fullName: string) {
  const first = String(fullName || '').trim().split(/\s+/)[0] || '';
  try { sessionStorage.setItem(WELCOME_KEY, first); } catch { /* private mode: skip the greeting */ }
  window.dispatchEvent(new Event(WELCOME_EVENT));
}

export function takeQueuedWelcome(): string | null {
  try {
    const v = sessionStorage.getItem(WELCOME_KEY);
    if (v === null) return null;
    sessionStorage.removeItem(WELCOME_KEY);
    return v;
  } catch {
    return null;
  }
}
