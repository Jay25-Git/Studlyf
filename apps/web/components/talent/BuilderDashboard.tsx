/**
 * The signed-in student's dashboard, in the Receipt language: a dark welcome band with profile
 * strength, then cards for what to do next, matching opportunities, the profile checklist,
 * applications with deadlines, and published results with recruiter interest.
 */
import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { API_BASE_URL, authHeaders } from '../../apiConfig';
import { useAuth } from '../../AuthContext';
import type { Completeness } from './CompletenessRing';
import './dashboard.css';

type NextAction = { key: string; kind: 'invitation' | 'deadline' | 'profile'; title: string; detail: string; href: string };
type Recommended = { opportunity_id: string; title: string; organization: string | null; type: string | null; deadline: string | null; days_left: number | null; matched_skills: string[]; reason: string };
type Application = { application_id: string; opportunity_id: string; title: string; organization: string | null; status: string; current_stage: string | null; applied_at: string | null };
type Deadline = { opportunity_id: string; title: string; next_label: string; next_deadline: string; days_left: number };
type Evaluation = { evaluation_id: string; kind: 'evaluation' | 'submission' | 'award' | 'participation'; opportunity_title: string; organization_name: string | null; project_title: string | null; evaluated_at: string | null; final_status: string; result: string | null };
type Discovery = { recruiter_visible: boolean; hr_invitations_total: number; hr_invitations_pending: number; hr_invitations_accepted: number; last_invitation_at: string | null };
type Dashboard = {
  completeness: Completeness;
  next_actions: NextAction[];
  recommended_opportunities: Recommended[];
  active_applications: Application[];
  applications_total: number;
  upcoming_deadlines: Deadline[];
  recent_evaluations_achievements: Evaluation[];
  discovery: Discovery;
};

const KIND_LABEL: Record<NextAction['kind'], string> = { invitation: 'Invite', deadline: 'Deadline', profile: 'Profile' };

const humanize = (value: string) => value.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
const formatDate = (value?: string | null) => {
  if (!value) return '';
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
};

type Tone = 'ok' | 'wait' | 'warn' | 'plain';
const applicationChip = (status: string): { label: string; tone: Tone } => {
  if (['shortlisted', 'accepted', 'selected', 'approved'].includes(status)) return { label: humanize(status), tone: 'ok' };
  if (['pending', 'applied', 'submitted', 'under_review'].includes(status)) return { label: 'Under review', tone: 'wait' };
  if (status === 'waitlisted') return { label: 'Waitlisted', tone: 'warn' };
  return { label: humanize(status), tone: 'plain' };
};
const evaluationChip = (e: Evaluation): { label: string; tone: Tone } => {
  if (e.kind === 'award') return { label: humanize(e.final_status), tone: 'ok' };
  if (e.kind === 'evaluation') return { label: e.result || 'Ranked', tone: 'plain' };
  if (e.kind === 'participation') return { label: 'Participated', tone: 'wait' };
  return { label: 'Submitted', tone: 'plain' };
};
const Chip = ({ tone, children }: { tone: Tone; children: React.ReactNode }) => <span className={`dh-chip ${tone}`}>{children}</span>;

function Card({ eyebrow, title, action, className = '', children }: { eyebrow: string; title: string; action?: React.ReactNode; className?: string; children: React.ReactNode }) {
  return (
    <section className={`dh-card ${className}`}>
      <header className="dh-card-head">
        <div>
          <p className="r-eyebrow">{eyebrow}</p>
          <h2 className="dh-card-title">{title}</h2>
        </div>
        {action}
      </header>
      {children}
    </section>
  );
}
const Empty = ({ children }: { children: React.ReactNode }) => <p className="dh-empty">{children}</p>;
const More = ({ to, children }: { to: string; children: React.ReactNode }) => <Link to={to} className="dh-more">{children} <span aria-hidden="true">→</span></Link>;

/** Profile strength as a ring on the dark band. */
function Strength({ score, left }: { score: number | null; left: number | null }) {
  const pct = Math.max(0, Math.min(100, score ?? 0));
  return (
    <div className="dh-strength" aria-live="polite">
      <div className="dh-ring" style={{ ['--pct' as any]: `${pct}%` }}>
        <span>{score === null ? '–' : `${pct}%`}</span>
      </div>
      <div>
        <p className="r-eyebrow">Profile strength</p>
        <p className="dh-strength-line">
          {score === null ? 'Checking your profile…' : pct >= 80 ? 'Strong profile. Keep your evidence current.' : `${left} ${left === 1 ? 'section' : 'sections'} left to complete.`}
        </p>
        <p className="fh-note mt-1">Scored on useful information, not filled fields.</p>
      </div>
    </div>
  );
}

const BuilderDashboard: React.FC = () => {
  const { user } = useAuth() as any;
  const [data, setData] = useState<Dashboard | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    setError(null);
    try {
      const res = await fetch(`${API_BASE_URL}/api/v1/me/dashboard`, { headers: { ...authHeaders() } });
      if (!res.ok) throw new Error('Could not load your dashboard.');
      setData(await res.json());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load your dashboard.');
    }
  };
  useEffect(() => { if (user?.user_id) load(); }, [user?.user_id]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!user?.user_id) return null;

  const firstName = String(user.full_name || user.displayName || '').trim().split(/\s+/)[0];
  const profileHref = (module: string) => `/dashboard/profile?view=profile&section=${module}`;
  const left = data ? data.completeness.sections.filter((s) => !s.done).length : null;

  return (
    <>
      {/* ── Welcome band ── */}
      <div className="fh-band">
        <section className="r-wrap grid items-center gap-10 pt-12 pb-14 lg:grid-cols-[1.5fr_1fr] lg:pt-16 lg:pb-20" aria-labelledby="dh-title">
          <div className="min-w-0">
            <p className="r-eyebrow">Your dashboard</p>
            <h1 id="dh-title" className="fh-welcome mt-4">Welcome back{firstName ? <>, <span>{firstName}.</span></> : '.'}</h1>
            <p className="r-lede">Here's what needs your attention, and how your proof is growing.</p>
            <div className="mt-7 flex flex-wrap gap-3">
              <Link to="/dashboard/profile?view=profile" className="r-btn proof">Edit profile <span className="arr">→</span></Link>
              <Link to="/h" className="r-btn">See live hackathons</Link>
            </div>
          </div>
          <Strength score={data ? data.completeness.score : null} left={left} />
        </section>
      </div>

      {/* ── Cards ── */}
      <div className="r-wrap py-10 lg:py-14">
        {error ? (
          <div className="dh-card dh-error" role="alert">
            <p>{error}</p>
            <button type="button" className="r-btn sm" onClick={load}>Try again</button>
          </div>
        ) : !data ? (
          <div className="dh-grid" aria-busy="true">
            <div className="dh-skel span2" /><div className="dh-skel" /><div className="dh-skel span2" /><div className="dh-skel" />
          </div>
        ) : (
          <div className="dh-grid">
            <Card eyebrow="Next steps" title="What to do next" className="span2">
              {data.next_actions.length === 0 ? (
                <Empty>You're all caught up. New suggestions appear as opportunities and invitations arrive.</Empty>
              ) : (
                <ol className="dh-steps">
                  {data.next_actions.map((a, i) => (
                    <li key={a.key}>
                      <Link to={a.href} className="dh-step">
                        <span className="n">{String(i + 1).padStart(2, '0')}</span>
                        <span className="min-w-0 flex-1">
                          <span className="t">{a.title}</span>
                          <span className="d">{KIND_LABEL[a.kind] || 'Step'} · {a.detail}</span>
                        </span>
                        <span className="go" aria-hidden="true">→</span>
                      </Link>
                    </li>
                  ))}
                </ol>
              )}
            </Card>

            <Card eyebrow="Your profile" title="Checklist">
              <ul className="dh-check">
                {data.completeness.sections.map((s) => (
                  <li key={s.key}>
                    <Link to={profileHref(s.module)} title={s.done ? undefined : s.hint} className={s.done ? 'done' : ''}>
                      <span className="box" aria-hidden="true">{s.done ? '✓' : ''}</span>
                      <span className="flex-1">{s.label}</span>
                      <span className="pts">{s.done ? s.weight : `+${s.weight}`}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </Card>

            <Card eyebrow="Matched to your skills" title="Opportunities for you" className="span2" action={<More to="/opportunities">Browse all</More>}>
              {data.recommended_opportunities.length === 0 ? (
                <Empty>No open opportunities match your listed skills yet. Adding skills improves these matches.</Empty>
              ) : (
                <div className="dh-opps">
                  {data.recommended_opportunities.map((o) => (
                    <Link key={o.opportunity_id} to={`/opportunities/${o.opportunity_id}`} className="dh-opp">
                      <div className="flex items-start justify-between gap-3">
                        <span className="min-w-0">
                          <span className="t">{o.title}</span>
                          <span className="d">{o.organization || 'STUDLYF'}{o.type ? ` · ${humanize(o.type)}` : ''}</span>
                        </span>
                        {o.days_left !== null && o.days_left <= 7 && <Chip tone="warn">{o.days_left === 0 ? 'Closes today' : `${o.days_left}d left`}</Chip>}
                      </div>
                      <span className="why">{o.reason}</span>
                    </Link>
                  ))}
                </div>
              )}
            </Card>

            <Card
              eyebrow={data.applications_total ? `${data.active_applications.length} active of ${data.applications_total}` : 'Tracking'}
              title="My applications"
              action={data.applications_total ? <More to="/opportunities/my-applications">All</More> : undefined}
            >
              {data.active_applications.length === 0 ? (
                <Empty>No active applications. Apply to an opportunity to track it here.</Empty>
              ) : (
                <ul className="dh-rows">
                  {data.active_applications.map((a) => {
                    const c = applicationChip(a.status);
                    return (
                      <li key={a.application_id}>
                        <span className="min-w-0">
                          <span className="t">{a.title}</span>
                          <span className="d">{[a.current_stage ? humanize(a.current_stage) : a.organization, a.applied_at ? `Applied ${formatDate(a.applied_at)}` : null].filter(Boolean).join(' · ')}</span>
                        </span>
                        <Chip tone={c.tone}>{c.label}</Chip>
                      </li>
                    );
                  })}
                </ul>
              )}
              {data.upcoming_deadlines.length > 0 && (
                <div className="dh-deadlines">
                  <p className="r-eyebrow">Upcoming deadlines</p>
                  {data.upcoming_deadlines.map((d) => (
                    <Link key={`${d.opportunity_id}-${d.next_label}`} to={`/opportunities/${d.opportunity_id}`}>
                      <span className="truncate">{d.title} · {d.next_label}</span>
                      <span className={d.days_left <= 3 ? 'soon' : ''}>{d.days_left === 0 ? 'Today' : `${d.days_left}d`}</span>
                    </Link>
                  ))}
                </div>
              )}
            </Card>

            <Card eyebrow="Results" title="How your profile is developing" className="span3">
              <div className="grid gap-6 md:grid-cols-[1.6fr_1fr]">
                <div className="min-w-0">
                  <p className="r-eyebrow mb-3">Recent evaluations & achievements</p>
                  {data.recent_evaluations_achievements.length === 0 ? (
                    <Empty>No published results yet. They appear here once an organizer finalizes an event you took part in.</Empty>
                  ) : (
                    <ul className="dh-rows">
                      {data.recent_evaluations_achievements.map((e) => {
                        const c = evaluationChip(e);
                        return (
                          <li key={e.evaluation_id}>
                            <span className="min-w-0">
                              <span className="t">{e.opportunity_title || 'Evaluation'}</span>
                              <span className="d">{[e.organization_name, e.project_title, formatDate(e.evaluated_at)].filter(Boolean).join(' · ')}</span>
                            </span>
                            <Chip tone={c.tone}>{c.label}</Chip>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
                <div className="dh-recruit">
                  <p className="flex items-center gap-2 font-bold">
                    <span className={`dot ${data.discovery.recruiter_visible ? 'on' : ''}`} aria-hidden="true" />
                    {data.discovery.recruiter_visible ? 'Visible to recruiters on STUDLYF' : 'Hidden from recruiters'}
                  </p>
                  <dl>
                    {([['Invitations', data.discovery.hr_invitations_total], ['Awaiting you', data.discovery.hr_invitations_pending], ['Accepted', data.discovery.hr_invitations_accepted]] as const).map(([label, value]) => (
                      <div key={label}><dt>{label}</dt><dd>{value}</dd></div>
                    ))}
                  </dl>
                  {data.discovery.recruiter_visible || data.discovery.hr_invitations_total
                    ? <Link to="/opportunities/invitations" className={`r-btn sm ${data.discovery.hr_invitations_pending ? 'proof' : ''}`}>View invitations <span className="arr">→</span></Link>
                    : <Link to={profileHref('preferences')} className="r-btn sm">Turn on recruiter visibility <span className="arr">→</span></Link>}
                </div>
              </div>
            </Card>
          </div>
        )}
      </div>
    </>
  );
};

export default BuilderDashboard;
