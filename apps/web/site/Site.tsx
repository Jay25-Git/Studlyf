import React, { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { API_BASE_URL } from '../apiConfig';
import { Item } from '../components/receipt';
import './site.css';

/* ═══════════════ /about ═══════════════ */

const STEPS = [
  { n: '01', t: 'Build something real', d: 'Enter a hackathon on STUDLYF, alone or with a team, and ship a project before the deadline.' },
  { n: '02', t: 'Get it judged', d: 'Judges score the work against a published rubric. Results and certificates are public, with an ID anyone can check.' },
  { n: '03', t: 'Let the proof travel', d: 'Your score, your verified GitHub and coding stats, and your proof card go with every job application.' },
];

const DOORS = [
  { k: 'I build', t: 'Students who build', d: 'Join hackathons, collect judged results, link GitHub, LeetCode and Codeforces, and print a proof card.', to: '/h', cta: 'Find a hackathon' },
  { k: 'I host', t: 'Students, clubs and colleges who host', d: 'Run a hackathon for free: registrations, teams, submissions, judging and certificates in one place.', to: '/h/host', cta: 'Host a hackathon' },
  { k: 'I hire', t: 'Teams who hire', d: 'Post roles, search builders by verified stack and score, and see the work before the résumé.', to: '/hire', cta: 'Open STUDLYF Hire' },
];

export function AboutPage() {
  return (
    <div className="r-under-bar">
      <div className="r-wrap px-5 pb-24">
        <section className="grid gap-10 pt-10 lg:grid-cols-[1.35fr_1fr] lg:items-center lg:pt-16">
          <div>
            <p className="r-eyebrow">About STUDLYF</p>
            <h1 className="r-display mt-4 text-[clamp(2.8rem,8vw,6.2rem)]">Receipts,<br />not <span className="st-strike">resumes.</span></h1>
            <p className="r-lede mt-6 max-w-[40rem]">
              A resume is a list of claims. STUDLYF is where students build in public, get judged on the work, and walk away
              with proof anyone can check: results, certificates, verified stats and a proof card.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link className="r-btn proof" to="/signup">Join free <span className="arr">→</span></Link>
              <Link className="r-btn" to="/h">See live hackathons</Link>
            </div>
          </div>
          <div className="r-receipt r-receipt-shadow" aria-label="What a claim is worth">
            <h4>What counts here</h4>
            <p className="meta">STUDLYF builder score, out of 1000</p>
            <hr />
            <Item k="Judged hackathon results" v="up to 600" ok />
            <Item k="Verified GitHub" v="up to 200" ok />
            <Item k="LeetCode + Codeforces" v="up to 100" ok />
            <Item k="Projects with links" v="up to 50" ok />
            <div className="r-item"><span className="k">Typed-in skills</span><span className="dots" /><span className="v" style={{ color: 'var(--r-claim)', textDecoration: 'line-through' }}>0</span></div>
            <hr />
            <p className="text-[13px]">If nobody checked it, it doesn&apos;t count.</p>
          </div>
        </section>

        <section className="mt-24" aria-labelledby="how-h">
          <p className="r-eyebrow">How it works</p>
          <h2 id="how-h" className="r-h2 mt-3">From project to proof.</h2>
          <ol className="st-steps">
            {STEPS.map((s) => (
              <li key={s.n}>
                <span className="st-n">{s.n}</span>
                <h3>{s.t}</h3>
                <p>{s.d}</p>
              </li>
            ))}
          </ol>
        </section>

        <section className="mt-24" aria-labelledby="who-h">
          <p className="r-eyebrow">Who it&apos;s for</p>
          <h2 id="who-h" className="r-h2 mt-3">Three doors.</h2>
          <div className="st-doors">
            {DOORS.map((d) => (
              <Link key={d.k} to={d.to} className="st-door">
                <span className="st-door-k">{d.k}</span>
                <h3>{d.t}</h3>
                <p>{d.d}</p>
                <span className="st-door-cta">{d.cta} →</span>
              </Link>
            ))}
          </div>
        </section>

        <section className="mt-24 grid gap-10 lg:grid-cols-2 lg:items-start" aria-labelledby="believe-h">
          <div>
            <p className="r-eyebrow">What we believe</p>
            <h2 id="believe-h" className="r-h2 mt-3">Show the work.</h2>
          </div>
          <ul className="st-beliefs">
            <li><b>Proof beats polish.</b> A shipped project that a judge scored says more than a well-formatted page of skills.</li>
            <li><b>Anyone can check.</b> Every certificate and proof card has an ID. Open it and see where the numbers came from.</li>
            <li><b>Students own their record.</b> Recruiters only find you if you turn that on, and never see your email unless you share it.</li>
            <li><b>Free to build and host.</b> Hackathons cost students, clubs and colleges nothing to run on STUDLYF.</li>
          </ul>
        </section>

        <section className="st-contact mt-24">
          <div>
            <h2 className="r-h2">Talk to us.</h2>
            <p className="r-lede mt-3">Partnerships, a hackathon for your college, hiring, or something we got wrong.</p>
          </div>
          <a className="r-btn proof" href="mailto:support@studlyf.com">support@studlyf.com</a>
        </section>
      </div>
    </div>
  );
}

/* ═══════════════ /blog and /blog/:id ═══════════════ */

type Post = { _id: string; category?: string; title: string; excerpt?: string; readTime?: string; publishDate?: string; created_at?: string; author?: string; content?: string; image?: string };

function useBlogs() {
  const [posts, setPosts] = useState<Post[] | null>(null);
  useEffect(() => {
    fetch(`${API_BASE_URL}/api/student/blogs`).then((r) => (r.ok ? r.json() : [])).then((d) => setPosts(Array.isArray(d) ? d : [])).catch(() => setPosts([]));
  }, []);
  return posts;
}

function postDate(p: Post) {
  const raw = p.publishDate || p.created_at;
  if (!raw) return '';
  const d = new Date(raw);
  return Number.isNaN(d.getTime()) ? String(raw) : d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}
function readTime(p: Post) {
  const t = String(p.readTime || '').replace(/\s*read$/i, '');
  if (t) return /min/i.test(t) ? t : `${t} min`;
  const words = (p.content || '').split(/\s+/).length;
  return `${Math.max(1, Math.round(words / 220))} min`;
}

function Cover({ src }: { src?: string }) {
  const [broken, setBroken] = useState(false);
  if (!src || broken) return <div className="st-lead-ph" aria-hidden="true">STUDLYF</div>;
  return <img src={src} alt="" loading="lazy" onError={() => setBroken(true)} />;
}

export function BlogPage() {
  const posts = useBlogs();
  const [cat, setCat] = useState('All');
  const cats = useMemo(() => ['All', ...Array.from(new Set((posts || []).map((p) => p.category).filter(Boolean) as string[]))], [posts]);
  const shown = (posts || []).filter((p) => cat === 'All' || p.category === cat);
  const [lead, ...rest] = shown;
  return (
    <div className="r-under-bar">
      <div className="r-wrap px-5 pb-24">
        <section className="pt-10 lg:pt-14">
          <p className="r-eyebrow">Blog</p>
          <h1 className="r-display mt-4 text-[clamp(2.8rem,8vw,6rem)]">Field notes.</h1>
          <p className="r-lede mt-5 max-w-[40rem]">Guides for hackathons, your first role and building proof that gets you hired.</p>
        </section>
        {cats.length > 2 ? (
          <div className="r-seg mt-8 flex-wrap" role="group" aria-label="Category">
            {cats.map((c) => <button key={c} type="button" aria-pressed={cat === c} onClick={() => setCat(c)}>{c}</button>)}
          </div>
        ) : null}
        {!posts ? <p className="mt-10">Loading…</p> : !shown.length ? <div className="r-empty mt-10">No posts yet.</div> : (
          <>
            <Link to={`/blog/${lead._id}`} className="st-lead">
              <Cover src={lead.image} />
              <div className="st-lead-body">
                <p className="st-meta">{[lead.category, postDate(lead), readTime(lead)].filter(Boolean).join(' · ')}</p>
                <h2>{lead.title}</h2>
                {lead.excerpt ? <p className="st-excerpt">{lead.excerpt}</p> : null}
                <span className="st-door-cta">Read →</span>
              </div>
            </Link>
            <ul className="st-posts">
              {rest.map((p) => (
                <li key={p._id}>
                  <Link to={`/blog/${p._id}`} className="st-post">
                    <p className="st-meta">{[p.category, readTime(p)].filter(Boolean).join(' · ')}</p>
                    <h3>{p.title}</h3>
                    {p.excerpt ? <p className="st-excerpt">{p.excerpt}</p> : null}
                    <span className="st-door-cta">Read →</span>
                  </Link>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
    </div>
  );
}

/* Small, safe renderer for the blog's plain-text format (## headings, - lists, 1. lists, **bold**) */
function inline(text: string) {
  return text.split(/(\*\*[^*]+\*\*)/g).map((part, i) => (part.startsWith('**') && part.endsWith('**') ? <strong key={i}>{part.slice(2, -2)}</strong> : part));
}
function Body({ content }: { content: string }) {
  const blocks: React.ReactNode[] = [];
  let list: { ordered: boolean; items: string[] } | null = null;
  const flush = () => {
    if (!list) return;
    const Tag = list.ordered ? 'ol' : 'ul';
    blocks.push(<Tag key={blocks.length}>{list.items.map((t, i) => <li key={i}>{inline(t)}</li>)}</Tag>);
    list = null;
  };
  content.split('\n').forEach((raw) => {
    const line = raw.trim();
    const ul = line.match(/^[-*]\s+(.*)/);
    const ol = line.match(/^\d+[.)]\s+(.*)/);
    if (ul || ol) {
      const ordered = !!ol;
      if (!list || list.ordered !== ordered) { flush(); list = { ordered, items: [] }; }
      list.items.push((ul || ol)![1]);
      return;
    }
    flush();
    if (!line) return;
    if (line.startsWith('### ')) blocks.push(<h3 key={blocks.length}>{inline(line.slice(4))}</h3>);
    else if (line.startsWith('## ')) blocks.push(<h2 key={blocks.length}>{inline(line.slice(3))}</h2>);
    else if (line.startsWith('# ')) blocks.push(<h2 key={blocks.length}>{inline(line.slice(2))}</h2>);
    else blocks.push(<p key={blocks.length}>{inline(line)}</p>);
  });
  flush();
  return <div className="st-body">{blocks}</div>;
}

export function BlogPostPage() {
  const { id = '' } = useParams();
  const posts = useBlogs();
  const post = (posts || []).find((p) => String(p._id) === id);
  const more = (posts || []).filter((p) => String(p._id) !== id).slice(0, 3);
  useEffect(() => { window.scrollTo(0, 0); }, [id]);
  if (posts && !post) {
    return <div className="r-under-bar"><div className="r-wrap px-5 py-20"><h1 className="r-h2">Post not found.</h1><p className="mt-4"><Link className="font-bold underline" to="/blog">All posts</Link></p></div></div>;
  }
  return (
    <div className="r-under-bar">
      <article className="st-article px-5 pb-24 pt-10 lg:pt-14">
        <Link to="/blog" className="r-mono text-[13px] underline">← All posts</Link>
        {!post ? <p className="mt-8">Loading…</p> : (
          <>
            <p className="st-meta mt-8">{[post.category, postDate(post), readTime(post)].filter(Boolean).join(' · ')}</p>
            <h1 className="st-title">{post.title}</h1>
            {post.excerpt ? <p className="r-lede mt-4">{post.excerpt}</p> : null}
            <p className="st-byline">By {post.author || 'STUDLYF'}</p>
            {post.image ? <img className="st-hero-img" src={post.image} alt="" onError={(e) => { (e.currentTarget as HTMLImageElement).style.display = 'none'; }} /> : null}
            <Body content={post.content || ''} />
          </>
        )}
      </article>
      {more.length ? (
        <section className="r-wrap px-5 pb-24">
          <h2 className="r-h2 text-[clamp(1.6rem,4vw,2.4rem)]">Read next</h2>
          <ul className="st-posts mt-6">
            {more.map((p) => (
              <li key={p._id}><Link to={`/blog/${p._id}`} className="st-post"><p className="st-meta">{p.category}</p><h3>{p.title}</h3><span className="st-door-cta">Read →</span></Link></li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}

