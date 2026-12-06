/**
 * Student dashboard (/dashboard/learner). Only what helps a signed-in student: what to do next,
 * profile strength, opportunities and applications (BuilderDashboard), then their events, courses,
 * the community spotlight, the career finder, and a quick way into every section.
 */
import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../AuthContext';
import { API_BASE_URL, authHeaders } from '../apiConfig';
import { Bill, Reveal, useIdlePrefetch } from '../components/receipt';
import AdsCarousel from '../components/AdsCarousel';
import BuilderDashboard from '../components/talent/BuilderDashboard';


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

const DashboardHome: React.FC = () => {
  const { user } = useAuth() as any;
  useIdlePrefetch(['/h', '/opportunities', '/roadmaps']);
  if (!user) return null;
  return (
    <div className="r-under-bar overflow-x-clip">
      <BuilderDashboard />
      <MyEvents />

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

      {/* Proof card */}
      <section className="r-wrap dh-sec">
        <Reveal className="dh-finder">
          <div>
            <p className="r-eyebrow">Your proof</p>
            <h2 className="mt-3">Print your proof card.</h2>
            <p>Link GitHub, LeetCode and Codeforces, see your builder score, and get a card with a number anyone can verify.</p>
          </div>
          <Link to="/proof" className="r-btn ink justify-self-start">Open my proof <span className="arr">→</span></Link>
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
