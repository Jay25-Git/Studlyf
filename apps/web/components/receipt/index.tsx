/**
 * STUDLYF "Receipt" design kit (receipt.css): top bar, receipts, stamps, the feature bill,
 * admission tickets, footer — plus smooth scrolling, scroll reveals and route prefetching.
 */
import React, { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import Lenis from 'lenis';
import { useAuth } from '../../AuthContext';

/* ── Smooth scrolling (Lenis) ───────────────────────────── */

export function SmoothScroll() {
  const { pathname } = useLocation();
  const lenis = useRef<Lenis | null>(null);
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const l = new Lenis({ lerp: 0.1, smoothWheel: true, wheelMultiplier: 0.95 });
    lenis.current = l;
    if (import.meta.env.DEV) (window as any).__lenis = l; // lets dev tooling drive the scroll
    let raf = 0;
    const loop = (t: number) => { l.raf(t); raf = requestAnimationFrame(loop); };
    raf = requestAnimationFrame(loop);
    return () => { cancelAnimationFrame(raf); l.destroy(); lenis.current = null; };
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
  '/learn/courses-overview': () => import('../../pages/CoursesOverview'),
  '/roadmaps': () => import('../../pages/RoadmapClone'),
  '/job-prep/resume-builder': () => import('../../pages/ResumeBuilder'),
  '/job-prep/portfolio': () => import('../../pages/PortfolioBuilder'),
  '/job-prep/mock-interview': () => import('../../pages/MockInterview'),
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
  useEffect(() => {
    const run = () => paths.forEach(prefetch);
    const w = window as any;
    const id = w.requestIdleCallback ? w.requestIdleCallback(run, { timeout: 4000 }) : setTimeout(run, 2500);
    return () => (w.cancelIdleCallback ? w.cancelIdleCallback(id) : clearTimeout(id));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
}

/* ── Sections of STUDLYF (shared by the bar, the bill and the footer) ── */

export type Section = { id: string; no: string; label: string; to: string; hl: string; pitch: string; links: { label: string; to: string; note: string }[] };

export const SECTIONS: Section[] = [
  { id: 'learn', no: '01', label: 'Learn', to: '/learn/courses-overview', hl: 'var(--r-hl-blue)',
    pitch: 'Courses built around real roles, roadmaps that say what to learn next, and modules from how real teams work.',
    links: [
      { label: 'Courses', to: '/learn/courses-overview', note: 'Role-focused tracks' },
      { label: 'Career roadmaps', to: '/roadmaps', note: 'Step-by-step role paths' },
      { label: 'Company modules', to: '/learn/company-modules', note: 'Train like the team' },
      { label: 'STUDHub', to: '/studhub', note: 'Your study base' },
      { label: 'Skill assessment', to: '/learn/assessment-intro', note: 'Find out where you stand' },
      { label: 'AI tools', to: '/ai-tools', note: 'Save hours every week' },
    ] },
  { id: 'jobprep', no: '02', label: 'Job prep', to: '/job-prep/resume-builder', hl: 'var(--r-hl-orange)',
    pitch: 'A resume that reads well, a portfolio that shows the work, and interview practice before the real thing.',
    links: [
      { label: 'Resume builder', to: '/job-prep/resume-builder', note: 'A clean PDF in minutes' },
      { label: 'Portfolio', to: '/job-prep/portfolio', note: 'Show the work, not claims' },
      { label: 'Mock interviews', to: '/job-prep/mock-interview', note: 'Practise before it counts' },
      { label: 'Projects', to: '/job-prep/projects', note: 'Build things worth showing' },
    ] },
  { id: 'hackathons', no: '03', label: 'Hackathons', to: '/h', hl: 'var(--r-hl-green)',
    pitch: 'Register, team up and submit before the deadline. Judges score the work and every result gets a certificate anyone can verify.',
    links: [
      { label: 'Live hackathons', to: '/h', note: 'Register and team up' },
      { label: 'Host a hackathon', to: '/h/host', note: 'For colleges and companies' },
      { label: 'Verify a certificate', to: '/verify', note: 'Check any STUDLYF result' },
    ] },
  { id: 'opportunities', no: '04', label: 'Opportunities', to: '/opportunities', hl: 'var(--r-hl-pink)',
    pitch: 'Internships and jobs from companies that care what you have built. Track every application in one list.',
    links: [
      { label: 'Jobs & internships', to: '/opportunities', note: 'Apply in a few clicks' },
      { label: 'My applications', to: '/opportunities/my-applications', note: 'Every status in one list' },
      { label: 'Scholarships', to: '/scholarships', note: 'Funding with clear deadlines' },
      { label: 'Student discounts', to: '/student-discounts', note: 'Tools at student prices' },
    ] },
  { id: 'community', no: '05', label: 'Community', to: '/community', hl: 'var(--r-hl-lilac)',
    pitch: 'Share what you are building, find teammates for the next hackathon, and see who is shipping the best work.',
    links: [
      { label: 'The feed', to: '/community', note: 'Projects, questions, wins' },
      { label: 'Top builders', to: '/community/top-builders', note: 'Ranked by the work' },
      { label: 'Blog', to: '/blog', note: 'Guides for your first role' },
    ] },
  { id: 'studott', no: '06', label: 'STUDOTT', to: '/studott', hl: 'var(--r-hl-yellow)',
    pitch: 'Talks and explainers worth your evening, from people who have done the job.',
    links: [{ label: 'Watch now', to: '/studott', note: 'Talks and explainers' }] },
];

/* ── Top bar ────────────────────────────────────────────── */

export function TopBar() {
  const { user, role, logout } = useAuth() as any;
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const [open, setOpen] = useState<string | null>(null);
  const [menu, setMenu] = useState(false);
  const [mobile, setMobile] = useState(false);
  useEffect(() => { setOpen(null); setMenu(false); setMobile(false); }, [pathname]);
  const dashboard = role === 'institution' ? '/h/host' : role === 'judge' ? '/h/judge' : role === 'admin' || role === 'super_admin' ? '/admin' : '/dashboard/learner';
  const current = SECTIONS.find((s) => s.id === open);

  return (
    <header className="r-bar" onMouseLeave={() => setOpen(null)}>
      <div className="r-wrap r-bar-in">
        <Link to="/" className="r-logo" aria-label="STUDLYF home"><b>STUDLYF</b><small className="hidden sm:inline">Receipts, not resumes</small></Link>
        <div className="hidden lg:block"><nav className="r-nav" aria-label="Main">
          {SECTIONS.map((s) => s.links.length > 1 ? (
            <button key={s.id} type="button" className={`r-navbtn ${open === s.id ? 'on' : ''}`} aria-expanded={open === s.id}
              onMouseEnter={() => { setOpen(s.id); prefetch(s.to); }} onFocus={() => setOpen(s.id)} onClick={() => setOpen(open === s.id ? null : s.id)}>
              {s.label}
            </button>
          ) : (
            <Link key={s.id} to={s.to} onMouseEnter={() => { setOpen(null); prefetch(s.to); }} className={pathname.startsWith(s.to) ? 'on' : ''}>{s.label}</Link>
          ))}
        </nav></div>
        <div className="flex items-center gap-2">
          {user ? (
            <div className="relative">
              <button type="button" className="r-btn sm" onClick={() => setMenu(!menu)} aria-expanded={menu}>
                <span className="hidden sm:inline">{(user.full_name || user.email || 'You').split(' ')[0]}</span><span className="sm:hidden">{(user.full_name || user.email || 'Y')[0].toUpperCase()}</span> ▾
              </button>
              {menu && (
                <div className="r-receipt r-receipt-shadow absolute right-0 mt-3 w-72 z-[130]" style={{ padding: '22px 18px 26px' }}>
                  <p className="meta" style={{ textAlign: 'left', marginTop: 0 }}>{user.email}</p>
                  <hr />
                  {[['Dashboard', dashboard], ['My profile', '/dashboard/profile'], ['My courses', '/dashboard/my-courses'], ['My applications', '/opportunities/my-applications'], ['Hackathons', '/h']].map(([l, t]) => (
                    <Link key={t} to={t} className="r-item rounded-md px-1 py-1.5 text-[15px] text-[#141414] hover:bg-[#FFE24D]"><span className="k">{l}</span><span className="dots" /><span className="v">→</span></Link>
                  ))}
                  <hr />
                  <button type="button" onClick={() => logout()} className="w-full text-left text-[15px] font-bold text-[#D13B29] hover:underline">Log out</button>
                </div>
              )}
            </div>
          ) : (
            <>
              <Link to="/login" onMouseEnter={() => prefetch('/login')} className="hidden sm:inline-block rounded-lg px-3 py-2 text-[15px] font-bold text-[#141414] hover:bg-[#FFE24D]">Log in</Link>
              <button type="button" className="r-btn proof sm" onMouseEnter={() => prefetch('/signup')} onClick={() => navigate('/signup')}>Join free</button>
            </>
          )}
          <span className="lg:hidden"><button type="button" className="r-btn sm" aria-label="Menu" aria-expanded={mobile} onClick={() => setMobile(!mobile)}>{mobile ? '✕' : '☰'}</button></span>
        </div>
      </div>

      {current && (
        <div className="hidden lg:block border-t-2 border-dashed border-[rgba(20,20,20,.3)]" style={{ background: current.hl }}>
          <div className="r-wrap grid grid-cols-3 gap-3 py-5">
            {current.links.map((l) => (
              <Link key={l.to} to={l.to} onMouseEnter={() => prefetch(l.to)} className="r-chip" style={{ ['--hl' as any]: '#FFFEFA' }}>
                <b>{l.label}</b><span>{l.note}</span>
              </Link>
            ))}
          </div>
        </div>
      )}

      {mobile && (
        <div className="lg:hidden border-t-2 border-dashed border-[rgba(20,20,20,.3)] bg-[#FFFEFA] max-h-[78vh] overflow-y-auto" data-lenis-prevent>
          <div className="r-wrap py-3">
            {SECTIONS.map((s) => (
              <div key={s.id} className="border-b-2 border-dashed border-[rgba(20,20,20,.2)] py-3">
                <Link to={s.to} className="flex items-baseline gap-3 text-[#141414]">
                  <span className="r-mono text-[#4A4741]">{s.no}</span>
                  <span className="r-display text-[28px]">{s.label}</span>
                </Link>
                <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 pl-9">
                  {s.links.map((l) => <Link key={l.to} to={l.to} className="text-[16px] font-semibold text-[#4A4741] underline-offset-4 hover:underline">{l.label}</Link>)}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </header>
  );
}

/* ── Receipt pieces ─────────────────────────────────────── */

export const Item = ({ k, v, ok = false }: { k: React.ReactNode; v: React.ReactNode; ok?: boolean }) => (
  <div className="r-item"><span className="k">{k}</span><span className="dots" /><span className={`v ${ok ? 'ok' : ''}`}>{v}</span></div>
);

export const Stamp = ({ children, claim = false, delay, className = '', style }: { children: React.ReactNode; claim?: boolean; delay?: number; className?: string; style?: React.CSSProperties }) => (
  <span aria-hidden="true" className={`r-stamp ${claim ? 'claim' : ''} ${className}`} style={{ ...(delay !== undefined ? { ['--sd' as any]: `${delay}s` } : {}), ...style }}>{children}</span>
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

export function ReceiptFooter() {
  return (
    <footer className="r-foot">
      <div className="r-wrap">
        <p className="r-foot-word">Studlyf</p>
        <p className="r-foot-thanks">Thank you for building with us · Keep your receipts</p>
        <div className="r-foot-cols">
          {SECTIONS.slice(0, 4).map((s) => (
            <div key={s.id}>
              <h4>{s.no} · {s.label}</h4>
              {s.links.slice(0, 5).map((l) => <Link key={l.to} to={l.to}>{l.label}</Link>)}
            </div>
          ))}
          <div>
            <h4>05 · More</h4>
            {[['Community', '/community'], ['STUDOTT', '/studott'], ['About', '/about'], ['Privacy', '/privacy'], ['Terms', '/terms']].map(([l, t]) => <Link key={t} to={t}>{l}</Link>)}
          </div>
        </div>
        <div className="r-foot-base">
          <span>© {new Date().getFullYear()} STUDLYF · Receipts, not resumes</span>
          <a href="mailto:support@studlyf.com" className="hover:underline">support@studlyf.com</a>
        </div>
      </div>
    </footer>
  );
}
