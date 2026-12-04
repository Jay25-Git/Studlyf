/**
 * Student dashboard (/dashboard/learner). Only what helps a signed-in student: what to do next,
 * profile strength, opportunities and applications (BuilderDashboard), then their events, courses,
 * the community spotlight, the career finder, and a quick way into every section.
 */
import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../AuthContext';
import { API_BASE_URL, authHeaders } from '../apiConfig';
import { getCourseImageUrl } from '../utils/assetUtils';
import { Bill, Reveal, useIdlePrefetch } from '../components/receipt';
import AdsCarousel from '../components/AdsCarousel';
import BuilderDashboard from '../components/talent/BuilderDashboard';

const createSlug = (title: string, id: string) =>
  !title || !id ? '' : `${title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')}--${id}`;

function MyEvents() {
  const navigate = useNavigate();
  const [events, setEvents] = useState<any[]>([]);
  useEffect(() => {
    fetch(`${API_BASE_URL}/api/v1/events/my-registrations`, { headers: { ...authHeaders() } })
      .then((r) => (r.ok ? r.json() : []))
      .then((d) => setEvents(Array.isArray(d) ? d : []))
      .catch(() => setEvents([]));
  }, []);
  if (!events.length) return null;
  return (
    <section className="r-wrap dh-sec">
      <Reveal className="dh-sec-head">
        <div>
          <p className="r-eyebrow">Your activity</p>
          <h2 className="r-h2 mt-3">My events</h2>
        </div>
        <p className="r-lede max-w-[24em]">Your progress through every event and opportunity you joined.</p>
      </Reveal>
      <div className="dh-events">
        {events.map((ev) => {
          const isOpp = ev.source === 'opportunity';
          const status = String(ev.status || '').toLowerCase();
          return (
            <button key={ev.event_id} type="button" className="dh-event" onClick={() => navigate(isOpp ? `/opportunities/${ev.event_id}` : `/events/${ev.event_id}/hub`)}>
              <div className="flex items-start justify-between gap-3">
                <span className="min-w-0">
                  <span className="t block truncate">{ev.event_title}</span>
                  <span className="d block">{isOpp ? `${ev.type || 'Opportunity'} · ${ev.status}` : `${ev.current_stage || 'Registered'} · ${ev.stages_cleared}/${ev.total_stages} stages`}</span>
                </span>
                {isOpp
                  ? <span className={`dh-chip ${status === 'accepted' || status === 'shortlisted' ? 'ok' : status === 'rejected' ? 'warn' : 'wait'}`}>{ev.status}</span>
                  : <span className="dh-chip">{ev.progress_pct}%</span>}
              </div>
              {!isOpp && <div className="dh-bar" aria-hidden="true"><span style={{ width: `${Math.max(0, Math.min(100, ev.progress_pct || 0))}%` }} /></div>}
            </button>
          );
        })}
      </div>
    </section>
  );
}

function Courses() {
  const [courses, setCourses] = useState<any[] | null>(null);
  useEffect(() => {
    fetch(`${API_BASE_URL}/api/courses`)
      .then((r) => r.json())
      .then((data) => {
        const aws = /\baws\b/;
        setCourses((Array.isArray(data) ? data : []).filter((c: any) =>
          ![c.title, c.role_tag, c.provider || c.organization].some((v) => aws.test(String(v || '').toLowerCase()))));
      })
      .catch(() => setCourses([]));
  }, []);
  if (!courses || !courses.length) return null;
  return (
    <section className="r-wrap dh-sec">
      <Reveal className="dh-sec-head">
        <div>
          <p className="r-eyebrow">Learn</p>
          <h2 className="r-h2 mt-3">Courses</h2>
        </div>
        <Link to="/learn/courses" className="r-btn sm">All courses <span className="arr">→</span></Link>
      </Reveal>
      <div className="dh-courses">
        {courses.map((c) => (
          <Link key={c._id} to={`/learn/courses/${createSlug(c.title, c._id)}`} className="dh-course">
            <img src={getCourseImageUrl(c.title, c.school || c.role_tag, c.image)} alt="" loading="lazy" decoding="async" />
            <span className="body">
              <span className="r-mono text-[#157A45]">{c.school || c.role_tag || 'Engineering'}</span>
              <span className="t">{c.title}</span>
            </span>
          </Link>
        ))}
      </div>
    </section>
  );
}

const DashboardHome: React.FC = () => {
  const { user } = useAuth() as any;
  useIdlePrefetch(['/h', '/opportunities', '/roadmaps']);
  if (!user) return null;
  return (
    <div className="r-under-bar overflow-x-clip">
      <BuilderDashboard />
      <MyEvents />
      <Courses />

      {/* Community spotlight (ads managed by admins) */}
      <section className="r-wrap dh-sec">
        <Reveal className="dh-sec-head">
          <div>
            <p className="r-eyebrow">From the community</p>
            <h2 className="r-h2 mt-3">Spotlight</h2>
          </div>
        </Reveal>
        <AdsCarousel />
      </section>

      {/* Career finder */}
      <section className="r-wrap dh-sec">
        <Reveal className="dh-finder">
          <div>
            <p className="r-eyebrow">Not sure where to aim?</p>
            <h2 className="mt-3">Find the role that fits you.</h2>
            <p>Answer a few questions about what you enjoy and what you've built. You get a role to aim for and a roadmap to get there.</p>
          </div>
          <Link to="/learn/career-onboarding" className="r-btn ink justify-self-start">Start the career finder <span className="arr">→</span></Link>
        </Reveal>
      </section>

      {/* Every section of STUDLYF */}
      <section className="r-wrap dh-sec pb-20">
        <Reveal className="dh-sec-head">
          <div>
            <p className="r-eyebrow">Everything on STUDLYF</p>
            <h2 className="r-h2 mt-3">Jump back in</h2>
          </div>
          <p className="r-lede max-w-[24em]">Six sections. Tap a line to see what's inside.</p>
        </Reveal>
        <Bill />
      </section>
    </div>
  );
};

export default DashboardHome;
