/**
 * Profile button in the top bar: the user's photo (or initials) opens a small card with who they
 * are, their record on STUDLYF (hackathons joined, published results, applications, profile
 * strength) and the account links: profile, edit, certificates, settings, log out.
 * Stats load the first time the card opens. Closes on outside click, Escape or navigation.
 */
import React, { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../AuthContext';
import { API_BASE_URL, authHeaders } from '../../apiConfig';

type Stats = { hackathons: number | null; results: number | null; applications: number | null; strength: number | null };

const ROLE_LABEL: Record<string, string> = {
  student: 'Builder', learner: 'Builder', institution: 'Organizer', admin: 'Admin', super_admin: 'Admin', judge: 'Judge', recruiter: 'Recruiter', hr: 'Recruiter',
};

const initialsOf = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join('') || '?';

async function getJson(path: string) {
  const r = await fetch(`${API_BASE_URL}${path}`, { headers: { ...authHeaders() } });
  if (!r.ok) throw new Error(String(r.status));
  return r.json();
}

function Avatar({ name, photo, size }: { name: string; photo?: string | null; size: 'sm' | 'lg' }) {
  const [broken, setBroken] = useState(false);
  return (
    <span className={`pm-avatar ${size}`} aria-hidden="true">
      {photo && !broken ? <img src={photo} alt="" onError={() => setBroken(true)} /> : initialsOf(name)}
    </span>
  );
}

export function ProfileMenu() {
  const { user, role, logout } = useAuth() as any;
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  const [stats, setStats] = useState<Stats | null>(null);
  const wrap = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);

  const r = String(role || user?.role || '').toLowerCase();
  const isBuilder = !['institution', 'admin', 'super_admin', 'judge', 'recruiter', 'hr'].includes(r);
  const name = String(user?.full_name || user?.displayName || user?.name || user?.email || '').trim();
  const photo = user?.profilePhoto || user?.photoURL || null;

  // close on navigation
  useEffect(() => { setOpen(false); }, [pathname]);

  // outside click and Escape
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => { if (!wrap.current?.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { setOpen(false); button.current?.focus(); } };
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('pointerdown', onDown); document.removeEventListener('keydown', onKey); };
  }, [open]);

  // the student's record, loaded the first time the card opens
  useEffect(() => {
    if (!open || stats || !isBuilder) return;
    setStats({ hackathons: null, results: null, applications: null, strength: null });
    Promise.allSettled([getJson('/api/v1/events/my-registrations'), getJson('/api/v1/me/dashboard')]).then(([regs, dash]) => {
      const list = regs.status === 'fulfilled' && Array.isArray(regs.value) ? regs.value : [];
      const d = dash.status === 'fulfilled' ? dash.value : null;
      setStats({
        hackathons: regs.status === 'fulfilled' ? list.filter((e: any) => e.source !== 'opportunity').length : null,
        results: d ? (d.recent_evaluations_achievements || []).filter((e: any) => e.kind !== 'participation').length : null,
        applications: d ? d.applications_total ?? 0 : null,
        strength: d ? d.completeness?.score ?? 0 : null,
      });
    });
  }, [open, stats, isBuilder]);

  if (!user) return null;

  const profile = '/dashboard/profile?view=profile';
  const item = (to: string, label: string, note?: string) => (
    <Link to={to} role="menuitem" className="pm-item">
      <span>{label}</span>{note && <span className="pm-note">{note}</span>}
    </Link>
  );
  const fmt = (n: number | null) => (n === null ? '–' : n);

  return (
    <div className="pm" ref={wrap}>
      <button
        ref={button}
        type="button"
        className={`pm-btn ${open ? 'on' : ''}`}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`Your account: ${name || 'profile'}`}
        onClick={() => setOpen((o) => !o)}
      >
        <Avatar name={name} photo={photo} size="sm" />
      </button>

      {open && (
        <div className="pm-card" role="menu" aria-label="Your account">
          <div className="pm-head">
            <Avatar name={name} photo={photo} size="lg" />
            <div className="min-w-0">
              <p className="pm-name">{name || 'Your account'}</p>
              {user.email && <p className="pm-mail">{user.email}</p>}
              <div className="mt-2 flex flex-wrap gap-1.5">
                <span className="pm-role">{ROLE_LABEL[r] || 'Member'}</span>
                {(user.college_name || user.institution_name) && <span className="pm-role soft">{user.college_name || user.institution_name}</span>}
              </div>
            </div>
          </div>

          {isBuilder && (
            <>
              <dl className="pm-stats">
                <div><dt>Hackathons joined</dt><dd>{fmt(stats?.hackathons ?? null)}</dd></div>
                <div><dt>Results</dt><dd>{fmt(stats?.results ?? null)}</dd></div>
                <div><dt>Applications</dt><dd>{fmt(stats?.applications ?? null)}</dd></div>
              </dl>
              <Link to={profile} role="menuitem" className="pm-strength">
                <span className="flex items-center justify-between gap-3">
                  <span>Profile strength</span>
                  <b>{stats?.strength === null || stats?.strength === undefined ? '–' : `${stats.strength}%`}</b>
                </span>
                <span className="pm-bar" aria-hidden="true"><i style={{ width: `${stats?.strength ?? 0}%` }} /></span>
              </Link>
            </>
          )}

          <nav className="pm-list" aria-label="Account">
            {item(profile, 'My profile')}
            {item('/dashboard/profile?view=profile&section=about', 'Edit profile')}
            {isBuilder && item('/dashboard/learner', 'My dashboard', 'events & progress')}
            {isBuilder && item('/dashboard/profile?view=certificates', 'Certificates')}
            {isBuilder && item('/opportunities/my-applications', 'My applications')}
            {r === 'institution' && item('/institution-dashboard', 'Organizer dashboard')}
            {item('/h/host', 'Host a hackathon')}
            {r === 'judge' && item('/h/judge', 'Judging')}
            {item('/dashboard/profile?view=profile&section=preferences', 'Settings', 'privacy & preferences')}
          </nav>

          <button type="button" role="menuitem" className="pm-out" onClick={() => { setOpen(false); logout(); navigate('/'); }}>
            Log out
          </button>
        </div>
      )}
    </div>
  );
}
