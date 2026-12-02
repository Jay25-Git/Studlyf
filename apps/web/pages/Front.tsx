/**
 * STUDLYF front page, in the "Receipt" language: résumé claims get struck through, a printed
 * ring of receipts turns around the struck-through claims, every feature is a line on the bill, hackathons are admission
 * tickets, and anyone can verify a certificate. Readability first: decoration stays in headlines.
 */
import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api, Stage, stageEnd, STAGE_TYPES } from '../hack/api';
import { fmtStageDate, parseStageDate } from '../hack/ui';
import { Bill, Reveal, Stamp, useIdlePrefetch } from '../components/receipt';
import { RingHero } from '../components/home/RingHero';
import { BeyondScene, ProofTiles, FoundGallery } from '../components/home/AfterScenes';
import { ShredderStory } from '../components/stories/ShredderStory';
import { BoardStory } from '../components/stories/BoardStory';

type Ev = { _id: string; title: string; organisation?: string; stages?: Stage[]; created_at?: string; opportunityType?: string; category?: string };

function useLiveHackathons() {
  const [events, setEvents] = useState<Ev[] | null>(null);
  useEffect(() => {
    api.get('/api/v1/events/?status=LIVE')
      .then((list: any) => setEvents((Array.isArray(list) ? list : [])
        .filter((e: Ev) => /hackathon/i.test(e.opportunityType || e.category || ''))
        .sort((a: Ev, b: Ev) => String(b.created_at || '').localeCompare(String(a.created_at || '')))
        .slice(0, 4)))
      .catch(() => setEvents([]));
  }, []);
  return events;
}

function Tickets() {
  const events = useLiveHackathons();
  if (events && !events.length) {
    return <p className="r-lede">No hackathons are open right now. Make an account and you'll be ready the moment one drops.</p>;
  }
  return (
    <div className="r-tickets">
      {(events || Array.from({ length: 2 }, () => null)).map((e, i) => {
        if (!e) return <div key={i} className="r-ticket animate-pulse" aria-hidden="true" />;
        const sub = (e.stages || []).find((s) => String(s.type).toUpperCase() === STAGE_TYPES.submission);
        const end = parseStageDate(stageEnd(sub));
        const open = !end || end.getTime() > Date.now();
        const days = end ? Math.max(0, Math.ceil((end.getTime() - Date.now()) / 86400000)) : null;
        return (
          <Link key={e._id} to={`/h/${e._id}`} className={`r-ticket ${open ? '' : 'closed'}`}>
            <div className="main">
              <span className="r-mono text-[#4A4741]">Admit one · Hackathon</span>
              <h4>{e.title}</h4>
              <span className="org">{e.organisation || 'STUDLYF'}{end ? ` · ${open ? 'closes' : 'closed'} ${fmtStageDate(stageEnd(sub))}` : ''}</span>
            </div>
            <div className="stub">
              {open ? (days !== null ? <><b>{days}</b><span>{days === 1 ? 'day left' : 'days left'}</span></> : <><b>OPEN</b><span>no deadline</span></>) : <><b>—</b><span>closed</span></>}
            </div>
          </Link>
        );
      })}
    </div>
  );
}

function VerifyBox() {
  const nav = useNavigate();
  const [id, setId] = useState('');
  return (
    <form className="r-verify" onSubmit={(e) => { e.preventDefault(); if (id.trim()) nav(`/verify/${encodeURIComponent(id.trim())}`); }}>
      <input value={id} onChange={(e) => setId(e.target.value)} placeholder="STUD-HACK-2026-…" aria-label="Certificate ID" />
      <button className="r-btn ink" disabled={!id.trim()}>Check it <span className="arr">→</span></button>
    </form>
  );
}

const Front: React.FC = () => {
  useIdlePrefetch(['/h', '/signup', '/roadmaps']);
  return (
    <div className="overflow-x-clip">
      {/* ── Hero: a ring of receipts around the running claims ── */}
      <RingHero />

      {/* ── Dark scenes: beyond résumés, then the kinds of proof ── */}
      <BeyondScene />
      <ProofTiles />

      {/* ── Scroll story 1: the Claim Shredder ──────────── */}
      <ShredderStory />

      {/* ── The bill: every feature ─────────────────────── */}
      <section className="r-wrap py-14 lg:py-20">
        <Reveal className="mb-8 flex flex-wrap items-end justify-between gap-6">
          <div>
            <p className="r-eyebrow">Everything on STUDLYF</p>
            <h2 className="r-h2 mt-3">What's on the bill</h2>
          </div>
          <p className="r-lede max-w-[26em]">Six sections. Tap a line to see what's inside. All of it is <span className="r-hl green in">free to start</span>.</p>
        </Reveal>
        <Bill />
        <div className="flex items-center justify-between gap-4 border-b-[3px] border-[#141414] px-2 py-5">
          <span className="r-display text-[clamp(1.6rem,3.4vw,2.6rem)]">Total</span>
          <span className="r-display text-[clamp(1.6rem,3.4vw,2.6rem)] text-[#157A45]">₹0 to start</span>
        </div>
      </section>

      {/* ── How proof works ─────────────────────────────── */}
      <section className="r-wrap py-14 lg:py-20">
        <Reveal className="mb-8">
          <p className="r-eyebrow">How it works</p>
          <h2 className="r-h2 mt-3">Claim less. <span className="r-proof">Prove more.</span></h2>
        </Reveal>
        <Reveal>
          <div className="r-steps">
            <div className="r-step">
              <span className="n">STEP 01</span>
              <h3>Do the work</h3>
              <p>Finish a course, build a project, or enter a hackathon with a real deadline.</p>
              <Stamp claim delay={0.6}>Done</Stamp>
            </div>
            <div className="r-step">
              <span className="n">STEP 02</span>
              <h3>Get it checked</h3>
              <p>Judges and mentors score the work against a clear rubric, not your résumé.</p>
              <Stamp delay={1}>Scored</Stamp>
            </div>
            <div className="r-step">
              <span className="n">STEP 03</span>
              <h3>Keep the receipt</h3>
              <p>Every result becomes a certificate with an ID anyone can verify, forever.</p>
              <Stamp delay={1.4}>Verified</Stamp>
            </div>
          </div>
        </Reveal>
      </section>

      {/* ── Scroll story 2: snakes & ladders ────────────── */}
      <BoardStory />

      {/* ── Dark scene: builders found for what they built ── */}
      <FoundGallery />

      {/* ── Hackathons as admission tickets ─────────────── */}
      <section className="r-wrap py-14 lg:py-20">
        <Reveal className="mb-8 flex flex-wrap items-end justify-between gap-6">
          <div>
            <p className="r-eyebrow">Live now</p>
            <h2 className="r-h2 mt-3">Grab a ticket</h2>
          </div>
          <Link to="/h" className="r-btn">All hackathons <span className="arr">→</span></Link>
        </Reveal>
        <Tickets />
      </section>

      {/* ── Verify ──────────────────────────────────────── */}
      <section className="r-wrap py-14 lg:py-20">
        <Reveal className="grid items-center gap-8 rounded-[22px] border-2 border-[#141414] bg-[#FFFEFA] p-7 sm:p-10 lg:grid-cols-[1fr_1.1fr]">
          <div>
            <p className="r-eyebrow">For recruiters</p>
            <h2 className="r-h2 mt-3">Don't trust. <span className="r-hl blue in">Check.</span></h2>
            <p className="r-lede mt-4">Every STUDLYF certificate has an ID. Paste it here to see who earned it, for what, and when.</p>
          </div>
          <VerifyBox />
        </Reveal>
      </section>

      {/* ── Coupon CTA ──────────────────────────────────── */}
      <section className="r-wrap pt-10 pb-24">
        <Reveal>
          <div className="r-coupon grid items-center gap-6 lg:grid-cols-[1.4fr_auto]">
            <div>
              <p className="valid">Coupon · Valid for every student · Never expires</p>
              <h2 className="r-display mt-3 text-[clamp(2.4rem,6vw,5rem)]">1 free account.<br />Unlimited proof.</h2>
            </div>
            <Link to="/signup" className="r-btn ink justify-self-start">Redeem now <span className="arr">→</span></Link>
          </div>
        </Reveal>
      </section>
    </div>
  );
};

export default Front;
