# STUDLYF: build log of this working session

A summary of what was asked, decided, built and fixed while preparing STUDLYF for the hackathon
deadline (~20 Nov 2026). Written 14 Nov 2026. No passwords, keys or personal details are included.

---

## 1. The brief

The original brief had five steps:

1. Get the repo running locally.
2. Test and fix the full hackathon flow, with pytest for each step.
3. Lock down the endpoints.
4. Make it production-ready for 1,000+ users.
5. Build the new landing page.

**Working rules agreed:**
- Commit small, clear commits. Main was used once the owner asked for it.
- Ask before deleting features or data, and before anything costs money.
- Never commit secrets; `.env` stays out of git.
- Summarise after each step: what works, what was fixed, what's still risky.
- Use Docker for the local database (MongoDB 7, replica set `rs0`).

---

## 2. Backend (steps 1–4)

### Running locally
- **API:** FastAPI on port 8000, started with `uvicorn main:app --port 8000` from `services/api`.
- **Database:** MongoDB 7 in Docker, started with `docker compose -f docker-compose.dev.yml up -d`.
- **Web:** Vite on port 3000, started with `npx vite --port 3000 --strictPort` from `apps/web`. It proxies `/api` to the API.
- **Demo data:** `scripts/seed_demo.py` creates a demo hackathon with an organizer, a judge and 8 builders. Their logins are written to the git-ignored `services/api/demo-accounts.local.md`.

### Hackathon flow: tested and fixed
There are 73 pytest flow tests (`services/api/tests/flow`, `test_01` to `test_08`), all passing on a fresh database. They cover:
- Signup, email verification and login.
- Profile.
- Registration and teams.
- Stages and deadlines.
- Submissions.
- Judging.
- Results.
- Certificates and the verify page.
- The lock-down rules.

**Bugs fixed:**
- Stage deadlines were never enforced.
- The invite-code expiry compared dates incorrectly.
- A missing stage id caused "Stage not found".
- Once one judge scored an entry, it disappeared from the other judges' queues.
- Builders got a 404 on ended hackathons.
- Codes in emailed team invites had a case mismatch.
- `/api/auth/me` returned 500 for judges with accounts.
- Registrations were double-counted.
- Solo builders showed as "Submission".

### Lock-down (step 3)
- **Ownership checks:** on every hackathon write and read; certificate actions are limited to the organizer who owns them.
- **Judging:** judging and scoring require an assignment; scores are validated against the rubric.
- **Visibility:** rankings and other teams' work stay hidden until results are published.
- **Roles:** admin routes need a super-admin account; signup rejects privileged roles and weak passwords.
- **Payments:** payment webhooks fail closed.
- **Audit:** `scripts/audit_route_auth.py` lists every route's auth requirement.

### Production readiness (step 4)
- **Background jobs:** they run under a MongoDB lease, so only one server instance runs them.
- **Uploads:** stored in GridFS, so they survive redeploys.
- **Indexes:** the hot paths are indexed, and indexes are created independently, so one failure doesn't block the rest.
- **Login:** password hashing runs off the main thread, with an exact email match first.
- **Rate limiting:** per user, or per IP for anonymous requests, with a proper 429 response; CORS is tightened.
- **Server:** gunicorn with 2 workers by default; the Dockerfile includes WeasyPrint for certificate PDFs.
- **Load test:** a Locust test (`scripts/loadtest`) covers register and submit.
- **Docs:** `DEPLOY.md` and `docs/HANDOFF.md` explain deployment and handover.

---

## 3. Frontend

### 3a. Hackathon area (first new design)
New focused screens, built from the Claude Design "STUDLYF Receipts" artifact:

| Who | Route | What it does |
|---|---|---|
| Builder | `/h/:id` | Register, team up, submit, see results and certificate |
| Organizer | `/h/host`, `/h/host/new`, `/h/host/:id` | Create a hackathon, approve registrations, manage judges, publish results |
| Judge | `/h/judge` | Score assigned entries against the rubric |
| Public | `/h`, `/h/results/:id`, `/verify/:id` | Hackathon list, public results, certificate verification |

Polish after review:
- Timestamps were 5.5 hours off; times are now in IST.
- Login now honours `?next=`.
- Unscored entries no longer show as 0.0.
- Mobile overflow fixed.
- The page no longer crashes on logout.

### 3b. First site-wide retheme
- **Recolour:** a codemod (`apps/web/scripts/retheme.py`) moved roughly 3,800 old purple colour and Poppins font values to new tokens.
- **Tailwind:** its purple, violet and indigo scales were remapped to green, and the greys to warm tones.
- **Rebuilt by hand:** login, signup, forgot/reset password and verify email.

### 3c. Reference research
The owner shared three sites as references: mesaschool.co, allthingswtf.com and hackculture.io. All three were reviewed page by page.

The owner then made a clear call: **STUDLYF must not look copied.** A first editorial draft ("Gazette") was too close to All Things WTF and was dropped completely.

### 3d. Final design: "Receipt" (current)
The design is built on STUDLYF's own line, **"Receipts, not resumes"**:
- **Hero:** résumé claims ("Team player.", "Passionate learner.") get struck through in red, then **"Show the receipt."** lands in green.
- **A printed receipt:** it feeds out of a slot, itemising real work (courses, projects, hackathon rank) with dotted leaders, a total, a barcode and a VERIFIED stamp.
- **"What's on the bill":** every part of STUDLYF is a line item that opens to show its features. The sections are Learn, Job prep, Hackathons, Opportunities, Community and STUDOTT.
- **"Claim less. Prove more.":** three steps, Done → Scored → Verified, each with a rubber stamp.
- **Hackathons as admission tickets:** live data, with a tear-off stub showing days left.
- **"Don't trust. Check.":** a working certificate verify box.
- **A tear-off coupon** for sign-up: "1 free account. Unlimited proof."

**Look:** wide, heavy Archivo headlines, Manrope body text, JetBrains Mono receipts and Caveat notes, on faint ruled paper. Study-highlighter colours mark each section.

**Readability:** body text is 17–18px in solid ink, contrast is high, and decoration stays in headlines and stamps.

**Speed:**
- The 2-second splash screen and the app fade-in are gone.
- Section code is prefetched on hover and when the browser is idle.
- Smooth scrolling uses Lenis.
- The heavy libraries (three, fabric, pdf) are split into their own chunks.

**Files:**
- `apps/web/receipt.css`: the design system.
- `apps/web/components/receipt/`: shared components.
- `apps/web/pages/Front.tsx`: the front page.
- `docs/design/RECEIPT.md`: the design notes.
- `docs/design/screens/`: screenshots.

---

## 4. Commits on main (newest first)

| Commit | What |
|---|---|
| `4935c3f` | New STUDLYF "Receipt" design: front page, top bar, footer, faster loads |
| `6b70434` | Grid background behind every page; nav labels on one line |
| `71c8651` | Display face for page titles app-wide |
| `ddd8465` | Site nav and footer restyle; remaining purple tints swept |
| `21bb0a0` | Whole-app retheme; auth pages rebuilt |
| `802adb6` | Builder page no longer crashes on logout |
| `102282c` | Global nav hidden on /classic |
| `95125c1` | New home at `/`; old landing kept at `/classic` |
| `9af313f` | Hackathon screens polished; demo seed added |
| `c38d482` | Judge sessions, solo names, double-counted registrations fixed |
| `db48636` | Hackathon area in the STUDLYF design |
| … | Earlier: lock-down, production readiness, load test, deploy docs |

All of these are pushed to `origin/main`. The last production build passed.

---

## 5. Running it on another machine (for example the ASUS ROG)

1. Pull the latest code: `git pull origin main`.
2. Install web packages: run `npm install` in `apps/web`. This is needed for `lenis`; without it you get the error "Failed to resolve import lenis".
3. Restart the web dev server: delete `apps/web/node_modules/.vite`, then run `npx vite`.
4. Start the backend: see section 2. Without it, pages show "No open hackathons" and signup fails with "Registration failed".
5. Optionally load demo data: `python scripts/seed_demo.py`.

---

## 6. Still open

- **Older sections:** courses, dashboards and admin have the new colours, fonts, top bar and footer, but their own page layouts have not been redesigned yet.
- **Real email:** verification emails print to the API console locally (`EMAIL_MODE=console`); production needs SMTP set up.
- **Deployment:** follow `DEPLOY.md` for API hosting, the database (Atlas) and Vercel for the web app.
