import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useAuth } from '../AuthContext';
import { api } from '../hack/api';
import { ProofCard, CardSnapshot } from '../proof/ProofCard';
import '../proof/proof.css';
import './onboarding.css';

const DEGREES = [
  'B.Tech CSE', 'B.Tech IT', 'B.Tech AI & ML', 'B.Tech AI & Data Science', 'B.Tech Data Science', 'B.Tech Cyber Security',
  'B.Tech ECE', 'B.Tech EEE', 'B.Tech Mechanical', 'B.Tech Civil', 'B.Tech Chemical', 'B.Tech Biotechnology',
  'B.E. CSE', 'B.E. ECE', 'B.E. Mechanical', 'BCA', 'B.Sc Computer Science', 'B.Sc Data Science', 'B.Sc IT',
  'B.Sc Mathematics', 'B.Sc Physics', 'B.Com', 'BBA', 'B.Des', 'B.Arch', 'BA',
  'M.Tech CSE', 'M.Tech AI & ML', 'M.E.', 'MCA', 'M.Sc Computer Science', 'M.Sc Data Science', 'MBA', 'M.Com', 'MA',
  'Diploma in Computer Engineering', 'Diploma in Electronics', 'Diploma in Mechanical', 'PhD',
];

/* Builder onboarding: five short steps that fill the profile, then the builder's first proof card.
   Each step saves on its own (PUT /api/v1/me/onboarding/{step}), so people can stop and come back. */

type StepKey = 'basics' | 'skills' | 'project' | 'links' | 'goals';
type Status = {
  required: boolean; completed: boolean; builder: boolean; score: number; ready: boolean;
  steps: Record<StepKey, boolean>; hints: Record<StepKey, string | null>;
  prefill: any; options: { availability: string[] };
};
type Card = { card_id: string; issued_at: string; snapshot: CardSnapshot };

const STEPS: { key: StepKey; label: string; title: string; lede: string }[] = [
  { key: 'basics', label: 'You', title: 'Who are you?', lede: 'Your name and college go on your proof card. A couple of lines about you helps recruiters get you fast.' },
  { key: 'skills', label: 'Skills', title: 'What do you build with?', lede: 'Pick at least 3 skills you actually use. Recruiters filter by these.' },
  { key: 'project', label: 'Project', title: 'Show one thing you built.', lede: 'One real project with a link is the strongest proof you can add. Its tech backs up your skills.' },
  { key: 'links', label: 'Links', title: 'Where does your work live?', lede: 'Add GitHub, LeetCode or Codeforces and we pull your real numbers. At least one of GitHub, LinkedIn or a portfolio.' },
  { key: 'goals', label: 'Goals', title: 'What are you looking for?', lede: 'This decides which jobs and hiring teams see you.' },
];

const SKILL_IDEAS = ['JavaScript', 'TypeScript', 'React', 'Next.js', 'Node.js', 'Express', 'Python', 'FastAPI', 'Django', 'Java',
  'Spring Boot', 'C++', 'Go', 'MongoDB', 'PostgreSQL', 'MySQL', 'Tailwind CSS', 'Flutter', 'React Native', 'Kotlin', 'Swift',
  'Machine Learning', 'TensorFlow', 'PyTorch', 'Data Analysis', 'Docker', 'AWS', 'Git', 'Figma', 'UI/UX Design'];

const AVAILABILITY: Record<string, string> = {
  immediately: 'Right away', within_1_month: 'Within a month', within_3_months: 'Within 3 months', not_available: 'Not looking right now',
};

function Field({ id, label, hint, children }: { id: string; label: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className="ob-field">
      <label htmlFor={id}>{label}</label>
      {children}
      {hint ? <p className="ob-hint">{hint}</p> : null}
    </div>
  );
}

export default function Onboarding() {
  const { user, role, loading, updateUser } = useAuth() as any;
  const nav = useNavigate();
  const [status, setStatus] = useState<Status | null>(null);
  const [form, setForm] = useState<any>(null);
  const [step, setStep] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [card, setCard] = useState<Card | null>(null);
  const [skillInput, setSkillInput] = useState('');

  useEffect(() => {
    if (loading) return;
    if (!user) { nav('/login?next=/onboarding', { replace: true }); return; }
    api.get<Status>('/api/v1/me/onboarding').then((s) => {
      if (!s.builder) { nav('/', { replace: true }); return; }
      setStatus(s);
      const p = s.prefill || {};
      setForm({ ...p, project: p.project || { title: '', description: '', link: '', tech: [] }, skills: p.skills || [] });
      const first = STEPS.findIndex((x) => !s.steps[x.key]);
      setStep(first === -1 ? STEPS.length - 1 : first);
    }).catch((e) => setError(e.message));
  }, [user, loading]); // eslint-disable-line react-hooks/exhaustive-deps

  const set = (k: string, v: any) => setForm((f: any) => ({ ...f, [k]: v }));
  const setProject = (k: string, v: any) => setForm((f: any) => ({ ...f, project: { ...f.project, [k]: v } }));

  const addSkill = (raw: string) => {
    const name = raw.trim().replace(/\s+/g, ' ');
    if (!name || form.skills.some((s: string) => s.toLowerCase() === name.toLowerCase()) || form.skills.length >= 20) return;
    set('skills', [...form.skills, name]);
  };
  const removeSkill = (name: string) => {
    set('skills', form.skills.filter((s: string) => s !== name));
    setProject('tech', (form.project.tech || []).filter((t: string) => t !== name));
  };
  const toggleTech = (name: string) => {
    const tech: string[] = form.project.tech || [];
    setProject('tech', tech.includes(name) ? tech.filter((t) => t !== name) : [...tech, name]);
  };

  const payload = (key: StepKey) => {
    switch (key) {
      case 'basics': return { firstName: form.firstName, lastName: form.lastName, college: form.college, degree: form.degree, graduationYear: form.graduationYear, bio: form.bio };
      case 'skills': return { skills: form.skills };
      case 'project': return form.project;
      case 'links': return { github: form.github, leetcode: form.leetcode, codeforces: form.codeforces, linkedin: form.linkedin, portfolio: form.portfolio };
      case 'goals': return { preferredRole: form.preferredRole, availability: form.availability, hrDiscoverable: !!form.hrDiscoverable };
    }
  };

  const finish = async () => {
    const r = await api.post<{ card: Card }>('/api/v1/me/onboarding/complete');
    try { sessionStorage.setItem(`studlyf_onb_${user?.user_id}`, 'done'); } catch { /* storage blocked */ }
    if (form.firstName) updateUser?.({ full_name: `${form.firstName} ${form.lastName || ''}`.trim(), college_name: form.college });
    setCard(r.card);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const save = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const key = STEPS[step].key;
    setBusy(true); setError(null);
    try {
      const s = await api.put<Status>(`/api/v1/me/onboarding/${key}`, payload(key));
      setStatus(s);
      if (!s.steps[key]) { setError(s.hints[key] || 'Something is still missing on this step.'); return; }
      const next = STEPS.findIndex((x, i) => i > step && !s.steps[x.key]);
      if (next !== -1) setStep(next);
      else if (s.ready) await finish();
      else setStep(STEPS.findIndex((x) => !s.steps[x.key]));
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (x: any) {
      setError(x.message);
    } finally {
      setBusy(false);
    }
  };

  const later = () => {
    try { sessionStorage.setItem(`studlyf_onb_${user?.user_id}`, 'later'); } catch { /* storage blocked */ }
    nav('/');
  };

  const doneCount = useMemo(() => (status ? STEPS.filter((s) => status.steps[s.key]).length : 0), [status]);

  if (role && ['recruiter', 'institution', 'judge', 'admin', 'super_admin'].includes(role)) return null;

  if (card) {
    return (
      <div className="r-under-bar ob">
        <div className="r-wrap px-5 pb-20 pt-10">
          <div className="ob-done">
            <div>
              <p className="r-eyebrow">Setup complete</p>
              <h1 className="r-display mt-4 text-[clamp(2.4rem,6vw,4.4rem)]">Here's your<br /><span className="r-proof">proof card.</span></h1>
              <p className="r-lede mt-5">Card <b className="r-mono">{card.card_id}</b> is live. Anyone can check it with that number. It grows as you verify accounts and get judged at hackathons; print a fresh one any time from your Proof page.</p>
              <div className="mt-7 flex flex-wrap gap-3">
                <button type="button" className="r-btn proof" onClick={() => nav(`/card/${card.card_id}`)}>Download &amp; share <span className="arr">→</span></button>
                <Link className="r-btn" to="/proof">Verify accounts to score higher</Link>
                <Link className="r-btn" to="/">Go to home</Link>
              </div>
            </div>
            <div className="justify-self-center"><ProofCard snap={card.snapshot} cardId={card.card_id} issuedAt={card.issued_at} /></div>
          </div>
        </div>
      </div>
    );
  }

  if (!status || !form) {
    return <div className="r-under-bar ob"><div className="r-wrap px-5 py-20">{error ? <p className="pf-err" role="alert">{error}</p> : <p>Loading your setup…</p>}</div></div>;
  }

  const current = STEPS[step];
  const last = step === STEPS.length - 1 || STEPS.every((s, i) => i === step || status.steps[s.key]);

  return (
    <div className="r-under-bar ob">
      <div className="r-wrap px-5 pb-20 pt-8">
        <div className="ob-top">
          <p className="r-eyebrow">Set up your profile · {doneCount} of {STEPS.length} done</p>
          <button type="button" className="ob-later" onClick={later}>Finish later</button>
        </div>

        <ol className="ob-steps" aria-label="Setup steps">
          {STEPS.map((s, i) => (
            <li key={s.key}>
              <button type="button" className={`${i === step ? 'on' : ''} ${status.steps[s.key] ? 'ok' : ''}`}
                aria-current={i === step ? 'step' : undefined} onClick={() => { setError(null); setStep(i); }}>
                <span className="n">{status.steps[s.key] ? '✓' : i + 1}</span>{s.label}
              </button>
            </li>
          ))}
        </ol>
        <div className="pf-meter mt-3" aria-hidden="true"><i style={{ width: `${(doneCount / STEPS.length) * 100}%` }} /></div>

        <form className="ob-panel" onSubmit={save} noValidate>
          <h1 className="r-h2 text-[clamp(1.8rem,4.5vw,2.8rem)]">{current.title}</h1>
          <p className="r-lede mt-2">{current.lede}</p>

          <div className="ob-body">
            {current.key === 'basics' ? (
              <>
                <div className="ob-row">
                  <Field id="ob-first" label="First name"><input id="ob-first" className="pf-input" value={form.firstName || ''} onChange={(e) => set('firstName', e.target.value)} autoComplete="given-name" /></Field>
                  <Field id="ob-last" label="Last name"><input id="ob-last" className="pf-input" value={form.lastName || ''} onChange={(e) => set('lastName', e.target.value)} autoComplete="family-name" /></Field>
                </div>
                <Field id="ob-college" label="College or university"><input id="ob-college" className="pf-input" value={form.college || ''} onChange={(e) => set('college', e.target.value)} placeholder="Your college and city" /></Field>
                <div className="ob-row">
                  <Field id="ob-degree" label="Degree"><input id="ob-degree" list="ob-degree-options" autoComplete="off" className="pf-input" value={form.degree || ''} onChange={(e) => set('degree', e.target.value)} placeholder="e.g. B.Tech CSE" /><datalist id="ob-degree-options">{DEGREES.map((d) => <option key={d} value={d} />)}</datalist></Field>
                  <Field id="ob-year" label="Graduation year"><input id="ob-year" className="pf-input" inputMode="numeric" maxLength={4} value={form.graduationYear || ''} onChange={(e) => set('graduationYear', e.target.value.replace(/\D/g, ''))} placeholder="2027" /></Field>
                </div>
                <Field id="ob-bio" label="About you" hint="2–3 lines: what you build and what you're into. At least 8 words.">
                  <textarea id="ob-bio" className="pf-input" rows={3} value={form.bio || ''} onChange={(e) => set('bio', e.target.value)} placeholder="I build web apps with React and Node, and I've shipped two hackathon projects with my team." />
                </Field>
              </>
            ) : null}

            {current.key === 'skills' ? (
              <>
                <Field id="ob-skill" label="Add a skill" hint="Press Enter to add. Pick from the list below or type your own.">
                  <input id="ob-skill" className="pf-input" value={skillInput} onChange={(e) => setSkillInput(e.target.value)} placeholder="e.g. React"
                    onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ',') { e.preventDefault(); addSkill(skillInput); setSkillInput(''); } }} />
                </Field>
                {form.skills.length ? (
                  <div className="ob-chips" aria-label="Your skills">
                    {form.skills.map((s: string) => <button type="button" key={s} className="ob-chip on" onClick={() => removeSkill(s)} aria-label={`Remove ${s}`}>{s} <span aria-hidden="true">×</span></button>)}
                  </div>
                ) : null}
                <p className="ob-sub">Popular</p>
                <div className="ob-chips">
                  {SKILL_IDEAS.filter((s) => !form.skills.some((x: string) => x.toLowerCase() === s.toLowerCase())).map((s) => (
                    <button type="button" key={s} className="ob-chip" onClick={() => addSkill(s)}>+ {s}</button>
                  ))}
                </div>
                <p className="ob-hint">{form.skills.length} picked{form.skills.length < 3 ? ` · ${3 - form.skills.length} more to go` : ''}</p>
              </>
            ) : null}

            {current.key === 'project' ? (
              <>
                <Field id="ob-ptitle" label="Project name"><input id="ob-ptitle" className="pf-input" value={form.project.title} onChange={(e) => setProject('title', e.target.value)} placeholder="e.g. Campus Bites" /></Field>
                <Field id="ob-pdesc" label="What it does and what you built" hint="A sentence or two. At least 8 words.">
                  <textarea id="ob-pdesc" className="pf-input" rows={3} value={form.project.description} onChange={(e) => setProject('description', e.target.value)} placeholder="A food ordering app for our college canteen. I built the React frontend and the order API." />
                </Field>
                <Field id="ob-plink" label="GitHub repo or live link"><input id="ob-plink" className="pf-input" value={form.project.link} onChange={(e) => setProject('link', e.target.value)} placeholder="github.com/you/project" inputMode="url" /></Field>
                <div className="ob-field">
                  <span className="ob-label">Skills you used <small>(pick at least 2)</small></span>
                  {form.skills.length ? (
                    <div className="ob-chips">
                      {form.skills.map((s: string) => (
                        <button type="button" key={s} className={`ob-chip ${(form.project.tech || []).includes(s) ? 'on' : ''}`} aria-pressed={(form.project.tech || []).includes(s)} onClick={() => toggleTech(s)}>{s}</button>
                      ))}
                    </div>
                  ) : <p className="ob-hint">Add your skills first. <button type="button" className="underline font-bold" onClick={() => setStep(1)}>Go to Skills</button></p>}
                </div>
              </>
            ) : null}

            {current.key === 'links' ? (
              <>
                <div className="ob-row">
                  <Field id="ob-gh" label="GitHub username"><input id="ob-gh" className="pf-input" value={form.github || ''} onChange={(e) => set('github', e.target.value)} placeholder="your-username" autoComplete="off" /></Field>
                  <Field id="ob-li" label="LinkedIn profile"><input id="ob-li" className="pf-input" value={form.linkedin || ''} onChange={(e) => set('linkedin', e.target.value)} placeholder="linkedin.com/in/your-name" /></Field>
                </div>
                <div className="ob-row">
                  <Field id="ob-lc" label="LeetCode username" hint="Optional"><input id="ob-lc" className="pf-input" value={form.leetcode || ''} onChange={(e) => set('leetcode', e.target.value)} autoComplete="off" /></Field>
                  <Field id="ob-cf" label="Codeforces handle" hint="Optional"><input id="ob-cf" className="pf-input" value={form.codeforces || ''} onChange={(e) => set('codeforces', e.target.value)} autoComplete="off" /></Field>
                </div>
                <Field id="ob-pf" label="Portfolio or website" hint="Optional"><input id="ob-pf" className="pf-input" value={form.portfolio || ''} onChange={(e) => set('portfolio', e.target.value)} placeholder="yourname.dev" inputMode="url" /></Field>
                <p className="ob-note">Linked accounts show their numbers right away. To count toward your score, prove they're yours on the Proof page afterwards (takes a minute).</p>
              </>
            ) : null}

            {current.key === 'goals' ? (
              <>
                <Field id="ob-role" label="Role you're aiming for"><input id="ob-role" className="pf-input" value={form.preferredRole || ''} onChange={(e) => set('preferredRole', e.target.value)} placeholder="e.g. Frontend developer, ML intern" /></Field>
                <fieldset className="ob-field">
                  <legend className="ob-label">When can you start?</legend>
                  <div className="ob-chips">
                    {(status.options.availability || Object.keys(AVAILABILITY)).map((a) => (
                      <label key={a} className={`ob-chip ${form.availability === a ? 'on' : ''}`}>
                        <input type="radio" name="availability" className="sr-only" checked={form.availability === a} onChange={() => set('availability', a)} />
                        {AVAILABILITY[a] || a}
                      </label>
                    ))}
                  </div>
                </fieldset>
                <label className="ob-toggle">
                  <input type="checkbox" checked={!!form.hrDiscoverable} onChange={(e) => set('hrDiscoverable', e.target.checked)} />
                  <span><b>Let hiring teams find me.</b> They see your proof and can invite you. They never see your email or phone.</span>
                </label>
              </>
            ) : null}
          </div>

          {error ? <p className="pf-err mt-4" role="alert">{error}</p> : null}

          <div className="ob-actions">
            {step > 0 ? <button type="button" className="r-btn" onClick={() => { setError(null); setStep(step - 1); }}>← Back</button> : <span />}
            <button type="submit" className="r-btn proof" disabled={busy}>
              {busy ? 'Saving…' : last && STEPS.every((s, i) => i === step || status.steps[s.key]) ? 'Finish & get my card' : 'Save & continue'} <span className="arr">→</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
