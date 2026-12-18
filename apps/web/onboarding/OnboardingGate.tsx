import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../AuthContext';
import { api } from '../hack/api';

/* Sends a builder who hasn't finished setup to /onboarding once per browser session.
   "Finish later" or finishing stops the redirect for the rest of the session. */
const SKIP_PREFIXES = ['/onboarding', '/card/', '/login', '/signup', '/verify', '/reset', '/forgot', '/terms', '/privacy', '/auth'];
const NON_BUILDER = ['recruiter', 'institution', 'judge', 'admin', 'super_admin'];

export function OnboardingGate({ pathname }: { pathname: string }) {
  const { user, role, loading } = useAuth() as any;
  const nav = useNavigate();
  useEffect(() => {
    if (loading || !user || (role && NON_BUILDER.includes(role))) return;
    if (SKIP_PREFIXES.some((p) => pathname.startsWith(p))) return;
    const key = `studlyf_onb_${user.user_id}`;
    try { if (sessionStorage.getItem(key)) return; } catch { return; }
    let cancelled = false;
    api.get<{ required: boolean }>('/api/v1/me/onboarding').then((s) => {
      if (cancelled) return;
      if (s.required) nav(`/onboarding`, { replace: true });
      else { try { sessionStorage.setItem(key, 'done'); } catch { /* storage blocked */ } }
    }).catch(() => { /* never block the site on this check */ });
    return () => { cancelled = true; };
  }, [user, role, loading, pathname]); // eslint-disable-line react-hooks/exhaustive-deps
  return null;
}
