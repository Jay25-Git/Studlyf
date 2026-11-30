/**
 * STUDLYF "Receipt" design kit (receipt.css): top bar, receipts, stamps, the feature bill,
 * admission tickets, footer — plus smooth scrolling, scroll reveals and route prefetching.
 */
import React, { useEffect, useRef, useState } from 'react';
import { afterFirstInteraction } from '../../lib/defer';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import Lenis from 'lenis';
import { useAuth } from '../../AuthContext';
import { Burger, ChalkMenu, useChalkMenu } from './ChalkMenu';
import { FooterCubes } from '../ui/footer-cubes';
import { NavSlip, useNavSlip } from './NavSlip';
import { Wordmark } from '../brand/Wordmark';
import { ProfileMenu } from './ProfileMenu';

/* ── Smooth scrolling (Lenis) ───────────────────────────── */

let activeLenis: Lenis | null = null;
/** The page's smooth-scroll instance (null with reduced motion), e.g. to pause it under a modal. */
export const getLenis = () => activeLenis;

export function SmoothScroll() {
  const { pathname } = useLocation();
  const lenis = useRef<Lenis | null>(null);
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    // allowNestedScroll: drawers, modals and other inner scroll areas scroll themselves instead of the page
    const l = new Lenis({ lerp: 0.1, smoothWheel: true, wheelMultiplier: 0.95, allowNestedScroll: true });
    lenis.current = l;
    activeLenis = l;
    if (import.meta.env.DEV) (window as any).__lenis = l; // lets dev tooling drive the scroll
    let raf = 0;
    const loop = (t: number) => { l.raf(t); raf = requestAnimationFrame(loop); };
    raf = requestAnimationFrame(loop);
    // Modals lock the page with body { overflow: hidden }, which Lenis ignores: pause it while they do
    const syncLock = () => {
      const locked = document.body.style.overflow === 'hidden' || document.documentElement.style.overflow === 'hidden';
      if (locked) l.stop(); else l.start();
    };
    const mo = new MutationObserver(syncLock);
    mo.observe(document.body, { attributes: true, attributeFilter: ['style'] });
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ['style'] });
    return () => { mo.disconnect(); cancelAnimationFrame(raf); l.destroy(); lenis.current = null; activeLenis = null; };
  }, []);
  useEffect(() => { lenis.current?.scrollTo(0, { immediate: true }); }, [pathname]);
  return null;
}

/* ── Reveal on scroll ───────────────────────────────────── */

export function useInView<T extends HTMLElement = HTMLDivElement>(threshold = 0.2) {
  const ref = useRef<T | null>(null);
  const [inView, setInView] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setInView(true); io.disconnect(); } }, { threshold });
    io.observe(el);
    return () => io.disconnect();
  }, [threshold]);
  return [ref, inView] as const;
}

export function Reveal({ children, className = '', delay = 0, as: Tag = 'div' }: { children: React.ReactNode; className?: string; delay?: number; as?: any }) {
  const [ref, inView] = useInView<HTMLElement>(0.15);
  return <Tag ref={ref} className={`r-reveal ${inView ? 'in' : ''} ${className}`} style={{ transitionDelay: `${delay}ms` }}>{children}</Tag>;
}

/* ── Prefetch: load a section's code on hover / when idle ── */

const PREFETCH: Record<string, () => Promise<unknown>> = {
  '/roadmaps': () => import('../../pages/RoadmapClone'),
  '/job-prep/resume-builder': () => import('../../pages/ResumeBuilder'),
  '/job-prep/portfolio': () => import('../../pages/PortfolioBuilder'),
  '/h': () => import('../../hack/Public'),
  '/opportunities': () => import('../../pages/opportunities/OpportunitiesList'),
  '/community': () => import('../../pages/community/CommunityFeed'),
  '/studott': () => import('../../pages/StudOTT'),
  '/dashboard/learner': () => import('../../pages/DashboardHome'),
  '/login': () => import('../../pages/UnifiedAuth'),
  '/signup': () => import('../../pages/UnifiedAuth'),
};
const prefetched = new Set<string>();
export function prefetch(to: string) {
  const path = to.split('?')[0];
  if (prefetched.has(path) || !PREFETCH[path]) return;
  prefetched.add(path);
  PREFETCH[path]().catch(() => prefetched.delete(path));
}
export function useIdlePrefetch(paths: string[]) {
  // after the page has painted and the visitor starts moving, so it never slows the first load
  useEffect(() => afterFirstInteraction(() => paths.forEach(prefetch)), []); // eslint-disable-line react-hooks/exhaustive-deps
}

/* ── Sections of STUDLYF (shared by the bar, the bill and the footer) ── */

export type Section = { id: string; no: string; label: string; to: string; hl: string; pitch: string; scribble?: string; links: { label: string; to: string; note: string }[] };

export const SECTIONS: Section[] = [
  { id: 'learn', no: '01', label: 'Learn', to: '/roadmaps', hl: 'var(--r-hl-blue)',
    pitch: 'Roadmaps that say what to learn next for a real role, a skill check to see where you stand, and tools that save you time.',
    scribble: 'pick one. finish it.',
    links: [
      { label: 'Career roadmaps', to: '/roadmaps', note: 'Step-by-step role paths' },
      { label: 'STUDHub', to: '/studhub', note: 'Your study base' },
      { label: 'Skill assessment', to: '/learn/assessment-intro', note: 'Find out where you stand' },
      { label: 'AI tools', to: '/ai-tools', note: 'Save hours every week' },
    ] },
  { id: 'jobprep', no: '02', label: 'Job prep', to: '/job-prep/resume-builder', hl: 'var(--r-hl-orange)',
    pitch: 'A resume that reads well and a portfolio that shows the work, so your proof is ready when someone asks.',
    scribble: 'proof > promises',
    links: [
      { label: 'Resume builder', to: '/job-prep/resume-builder', note: 'A clean PDF in minutes' },
      { label: 'Portfolio', to: '/job-prep/portfolio', note: 'Show the work, not claims' },
      { label: 'Proof & score', to: '/proof', note: 'GitHub, LeetCode, your proof card' },
    ] },
  { id: 'hackathons', no: '03', label: 'Hackathons', to: '/h', hl: 'var(--r-hl-green)',
    pitch: 'Register, team up and submit before the deadline. Judges score the work and every result gets a certificate anyone can verify.',
    scribble: 'where receipts get printed',
    links: [
      { label: 'Live hackathons', to: '/h', note: 'Register and team up' },
      { label: 'Host a hackathon', to: '/h/host', note: 'Free for students, clubs and colleges' },
      { label: 'Verify a certificate', to: '/verify', note: 'Check any STUDLYF result' },
    ] },
  { id: 'opportunities', no: '04', label: 'Opportunities', to: '/opportunities', hl: 'var(--r-hl-pink)',
    pitch: 'Internships and jobs from companies that care what you have built. Track every application in one list.',
    scribble: 'apply with proof',
    links: [
      { label: 'Jobs on STUDLYF Hire', to: '/jobs', note: 'Apply with your proof card' },
      { label: 'Jobs & internships', to: '/opportunities', note: 'Apply in a few clicks' },
      { label: 'My applications', to: '/opportunities/my-applications', note: 'Every status in one list' },
      { label: 'Scholarships', to: '/scholarships', note: 'Funding with clear deadlines' },
      { label: 'Student discounts', to: '/student-discounts', note: 'Tools at student prices' },
    ] },
  { id: 'community', no: '05', label: 'Community', to: '/community', hl: 'var(--r-hl-lilac)',
    pitch: 'Share what you are building, find teammates for the next hackathon, and see who is shipping the best work.',
    scribble: 'find your team here',
    links: [
      { label: 'The feed', to: '/community', note: 'Projects, questions, wins' },
      { label: 'Top builders', to: '/community/top-builders', note: 'Ranked by the work' },
      { label: 'For hiring teams', to: '/hire', note: 'Hire builders by their proof' },
      { label: 'Blog', to: '/blog', note: 'Guides for your first role' },
    ] },
  { id: 'studott', no: '06', label: 'STUDOTT', to: '/studott', hl: 'var(--r-hl-yellow)',
    pitch: 'Talks and explainers worth your evening, from people who have done the job.',
    scribble: 'better than doomscrolling',
    links: [{ label: 'Watch now', to: '/studott', note: 'Talks and explainers' }] },
];

/* ── Top bar ────────────────────────────────────────────── */

export function TopBar() {
  const { user } = useAuth() as any;
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const menu = useChalkMenu();
  const slip = useNavSlip();
  useEffect(() => { slip.close(); }, [pathname]); // eslint-disable-line react-hooks/exhaustive-deps
  const openSection = SECTIONS.find((s) => s.id === slip.openId) ?? null;
  return (
    <>
      <header className={`r-bar ${openSection ? 'slip-open' : ''}`} onMouseLeave={slip.leave} onMouseEnter={slip.stay}
        onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) slip.close(); }}>
        <div className="r-wrap r-bar-in">
          <Link to="/" className="r-logo" aria-label="STUDLYF home" onMouseEnter={slip.leave}><Wordmark /></Link>
          {/* Default links on desktop, each with a hover slip of its features; the hamburger opens the full chalkboard menu on every screen */}
          <div className="hidden lg:block">
            <nav className="r-nav" aria-label="Main">
              {SECTIONS.map((s) => (
                <Link key={s.id} to={s.to}
                  onMouseEnter={() => { prefetch(s.to); slip.hover(s.id); }}
                  onFocus={() => slip.show(s.id)}
                  aria-expanded={slip.openId === s.id} aria-controls="r-slip"
                  className={`${s.id === 'hackathons' ? 'feature' : ''} ${slip.openId === s.id ? 'peek' : ''} ${pathname.startsWith(s.to) || (s.id === 'learn' && pathname.startsWith('/learn')) || (s.id === 'jobprep' && pathname.startsWith('/job-prep')) ? 'on' : ''}`}>
                  {s.label}
                </Link>
              ))}
            </nav>
          </div>
          <div className="flex items-center gap-2" onMouseEnter={slip.leave}>
            {/* Signing in lives on the story page at / (visitors land there), so the bar carries no Log in / Join free */}
            {user && (
              <span className="hidden sm:inline-block whitespace-nowrap r-mono text-[#4A4741]">Hi, {(user.full_name || user.email || '').split(' ')[0]}</span>
            )}
            {user && <ProfileMenu />}
            <Burger open={menu.phase === 'open'} onClick={() => { slip.close(); menu.toggle(); }} />
          </div>
        </div>
        <div className="hidden lg:block">
          <NavSlip section={openSection} onClose={slip.close} onEnter={slip.stay} onLeave={slip.leave} prefetch={prefetch} />
        </div>
      </header>
      <ChalkMenu phase={menu.phase} onClose={menu.close} onClosed={menu.closed} />
    </>
  );
}

/* ── Receipt pieces ─────────────────────────────────────── */

export const Item = ({ k, v, ok = false }: { k: React.ReactNode; v: React.ReactNode; ok?: boolean }) => (
  <div className="r-item"><span className="k">{k}</span><span className="dots" /><span className={`v ${ok ? 'ok' : ''}`}>{v}</span></div>
);

export const Stamp = ({ children, claim = false, delay, className = '', style, show = false }: { children: React.ReactNode; claim?: boolean; delay?: number; className?: string; style?: React.CSSProperties; show?: boolean }) => (
  <span aria-hidden="true" className={`r-stamp ${claim ? 'claim' : ''} ${show ? 'in' : ''} ${className}`} style={{ ...(delay !== undefined ? { ['--sd' as any]: `${delay}s` } : {}), ...style }}>{children}</span>
);

/* ── The bill: one line per section, opens to its features ── */

export function Bill({ sections = SECTIONS }: { sections?: Section[] }) {
  const [open, setOpen] = useState<string | null>(null);
  return (
    <div className="r-bill">
      {sections.map((s) => (
        <div key={s.id} id={s.id}>
          <button type="button" className={`r-line ${open === s.id ? 'open' : ''}`} style={{ ['--hl' as any]: s.hl }} aria-expanded={open === s.id}
            onMouseEnter={() => prefetch(s.to)} onClick={() => setOpen(open === s.id ? null : s.id)}>
            <span className="no">{s.no}</span>
            <span>
              <h3>{s.label}</h3>
              <p>{s.pitch}</p>
            </span>
            <span className="price">FREE <i aria-hidden="true">+</i></span>
          </button>
          <div className={`r-sub ${open === s.id ? 'open' : ''}`}>
            <div>
              <div className="chips" style={{ ['--hl' as any]: s.hl }}>
                {s.links.map((l) => (
                  <Link key={l.to} to={l.to} className="r-chip" onMouseEnter={() => prefetch(l.to)} tabIndex={open === s.id ? 0 : -1}>
                    <b>{l.label} →</b><span>{l.note}</span>
                  </Link>
                ))}
              </div>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

/* ── Footer ─────────────────────────────────────────────── */

const FOOTER_COLS: { title: string; links: [string, string][] }[] = [
  { title: 'Learn', links: [['Career roadmaps', '/roadmaps'], ['STUDHub', '/studhub'], ['Skill assessment', '/learn/assessment-intro'], ['Resume builder', '/job-prep/resume-builder'], ['Portfolio', '/job-prep/portfolio']] },
  { title: 'Hackathons', links: [['Live hackathons', '/h'], ['Host a hackathon', '/h/host'], ['Verify a certificate', '/verify']] },
  { title: 'Opportunities', links: [['Jobs & internships', '/opportunities'], ['My applications', '/opportunities/my-applications'], ['Scholarships', '/scholarships'], ['Student discounts', '/student-discounts']] },
  { title: 'Company', links: [['About', '/about'], ['Community', '/community'], ['STUDOTT', '/studott'], ['Privacy policy', '/privacy'], ['Terms of service', '/terms']] },
];

export function ReceiptFooter() {
  return (
    <footer className="r-foot isolate">
      <FooterCubes tone="dark" />
      <div className="r-wrap">
        <div className="r-foot-top">
          <div className="r-foot-brand">
            <Link to="/" className="r-foot-logo" aria-label="STUDLYF home"><Wordmark /></Link>
            <p>© {new Date().getFullYear()} STUDLYF. All rights reserved.</p>
            <a href="mailto:support@studlyf.com">support@studlyf.com</a>
          </div>
          <nav className="r-foot-cols" aria-label="Footer">
            {FOOTER_COLS.map((c) => (
              <div key={c.title}>
                <h4>{c.title}</h4>
                {c.links.map(([label, to]) => <Link key={to} to={to}>{label}</Link>)}
              </div>
            ))}
          </nav>
        </div>
      </div>
      {/* the big faded wordmark along the bottom */}
      <p className="r-foot-giant" aria-hidden="true">studlyf</p>
    </footer>
  );
}
