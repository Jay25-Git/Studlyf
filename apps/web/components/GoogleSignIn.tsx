import React, { useEffect, useRef, useState } from 'react';
import { API_BASE_URL } from '../apiConfig';

/* "Continue with Google" via Google Identity Services. The button only appears when the backend has
   GOOGLE_CLIENT_ID set (GET /api/auth/google/config), so nothing breaks before Google is configured.
   On success the backend returns the same body as /api/auth/login and onSignedIn gets it. */

declare global {
  interface Window { google?: any }
}

let gsiScript: Promise<void> | null = null;
function loadGsi(): Promise<void> {
  if (window.google?.accounts?.id) return Promise.resolve();
  if (!gsiScript) {
    gsiScript = new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = 'https://accounts.google.com/gsi/client';
      s.async = true;
      s.defer = true;
      s.onload = () => resolve();
      s.onerror = () => { gsiScript = null; reject(new Error('Google script failed to load')); };
      document.head.appendChild(s);
    });
  }
  return gsiScript;
}

let configCache: Promise<{ enabled: boolean; client_id: string | null }> | null = null;
function googleConfig() {
  if (!configCache) {
    configCache = fetch(`${API_BASE_URL}/api/auth/google/config`)
      .then((r) => (r.ok ? r.json() : { enabled: false, client_id: null }))
      .catch(() => { configCache = null; return { enabled: false, client_id: null }; });
  }
  return configCache;
}

export default function GoogleSignIn({ onSignedIn, label = 'continue_with', dividerText = 'or' }: {
  onSignedIn: (data: any) => void;
  label?: 'continue_with' | 'signin_with' | 'signup_with';
  dividerText?: string;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [enabled, setEnabled] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const callbackRef = useRef(onSignedIn);
  callbackRef.current = onSignedIn;

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const cfg = await googleConfig();
      if (cancelled || !cfg.enabled || !cfg.client_id) return;
      setEnabled(true);
      try {
        await loadGsi();
      } catch {
        if (!cancelled) setError('Google sign-in could not load. Use email and password, or try again.');
        return;
      }
      if (cancelled || !box.current) return;
      window.google.accounts.id.initialize({
        client_id: cfg.client_id,
        ux_mode: 'popup',
        callback: async (resp: { credential?: string }) => {
          if (!resp?.credential) return;
          setBusy(true);
          setError(null);
          try {
            const r = await fetch(`${API_BASE_URL}/api/auth/google`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              credentials: 'include',
              body: JSON.stringify({ credential: resp.credential }),
            });
            const data = await r.json().catch(() => ({}));
            if (!r.ok) throw new Error(data.detail || 'Google sign-in failed. Please try again.');
            callbackRef.current(data);
          } catch (e: any) {
            setError(e?.message || 'Google sign-in failed. Please try again.');
          } finally {
            setBusy(false);
          }
        },
      });
      const width = Math.min(400, Math.max(220, box.current.offsetWidth || 320));
      window.google.accounts.id.renderButton(box.current, {
        type: 'standard', theme: 'outline', size: 'large', shape: 'pill', text: label, logo_alignment: 'center', width,
      });
    })();
    return () => { cancelled = true; };
  }, [label]);

  if (!enabled) return null;
  return (
    <div className="mt-5">
      <div className="flex items-center gap-3 text-[13px] text-[#6B6760]" aria-hidden="true">
        <span className="h-px flex-1 bg-[#121212]/15" />{dividerText}<span className="h-px flex-1 bg-[#121212]/15" />
      </div>
      <div ref={box} className="mt-4 flex min-h-[44px] w-full justify-center" aria-busy={busy} />
      {busy ? <p className="mt-2 text-center text-[13px] text-[#6B6760]" role="status">Signing you in…</p> : null}
      {error ? <p className="mt-2 text-center text-[13px] text-[#D13B29]" role="alert">{error}</p> : null}
    </div>
  );
}
