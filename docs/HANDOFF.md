# Backend handoff: hackathon flow (13 Nov 2026)

Branch `setup/hackathon-platform`. Backend steps 1–4 of the plan are done; the frontend (step 5,
landing page) has not been started. How to deploy: [DEPLOY.md](../DEPLOY.md).

## Run it locally

```bash
cd services/api
docker compose -f docker-compose.dev.yml up -d     # MongoDB 7 on 127.0.0.1:27017
python -m venv .venv && .venv/Scripts/pip install -r requirements-dev.txt   # .venv/bin on Linux/macOS
cp .env.example .env                               # then set JWT_SECRET; MONGO_URL below
#   MONGO_URL=mongodb://127.0.0.1:27017/?replicaSet=rs0&directConnection=true
#   DB_NAME=studlyf_dev   EMAIL_MODE=console (verification links appear in the server log)
.venv/Scripts/python -m uvicorn main:app --port 8000
cd ../../apps/web && npm install && npm run dev     # http://localhost:3000, /api proxied to :8000
```

Tests (start their own server on a throwaway database):

```bash
cd services/api && .venv/Scripts/python -m pytest tests/flow -q
```

`tests/flow/test_01` … `test_08`: builder account → organizer hackathon with rubric → solo and
team registration with limits and approvals → submission and late block → judges invited, assigned
and scoring → results, leaderboard, certificates, public verification → access control (step 3) →
storage and background-job behaviour (step 4).

## What was wrong, and is fixed (each has a test)

**Broken flow**
- Every hackathon created from the organizer form rejected all submissions ("Stage not found"):
  its stages had no ids. Ids are assigned at creation; old events work through `stage_<n>` ids.
- Stage deadlines were never enforced (code read `end_date`, the UI saves `endDate`): late
  submissions went through.
- Joining a team with an invite code during registration always failed (date comparison error),
  and registration reported success anyway. It works now and returns `team_error` if the team step
  fails (e.g. team full).
- A second team-less submission in the same stage failed on a unique index that counted nulls.
- Emailed team-invite, event and plan links lacked `/#/` and opened the home page.
- Login didn't require a verified email (the check was commented out).
- Certificate downloads were HTML, not PDF (WeasyPrint missing). The Docker image includes it, and
  the PDF no longer prints the page's "Download PDF" button or empty logo placeholders.

**Security (anyone could…)**
- …take over an institution by signing up with its name.
- …sign in to legacy admin routes by sending an `X-Admin-Email` header.
- …assign themselves as judge and score any submission, overwrite another judge's score
  (client-sent `judge_id`), or give 1000/10 on a criterion.
- …end any hackathon (`finalize-event`), mark payments verified, edit participant cards, change
  submission status, run stage syncs, delete judges, read raw judge scores.
- …issue, revoke or delete all certificates of another organizer's event; revoked certificates
  still verified as valid.
- …approve/reject applicants of another organizer's event, or un-reject themselves by registering
  again.
- …mint invite codes for, and join, any team; overfill a team by joining at the same moment.
- …read every team's submissions and the live standings before results were published.
- …activate a paid plan with an unsigned Razorpay/Stripe webhook.
- …edit someone else's cart/checkout/enrollments.
- Any `*.vercel.app` site was an allowed CORS origin with credentials.

`scripts/audit_route_auth.py` lists routes without an auth dependency. About 60 remain: public by
design (signup, login, password reset, invite-token links), deprecated 410 stubs, or features
outside the hackathon (AI career/interview tools, Studott video/blog CMS, talent invitations,
skill assessments, resume tools). **Review those before relying on those features**: the
Studott `/videos` and `/blogs` write routes, for example, have no auth.

**Production**
- Startup deleted "duplicate" institutions and certificates; it now only logs them. One failing
  index no longer skips the rest, and indexes were added for the flow's hot queries.
- Project files, registration uploads and organizer logos were written to local disk (lost on
  redeploy, not shared between servers). They're in MongoDB/GridFS now.
- With several workers, every reminder email went out once per worker. Jobs now run in one worker
  (Mongo lease).
- The rate limiter keyed on the socket IP. Behind the Vercel rewrite that is the same few Vercel
  IPs for everyone, so ~1,000 writes/minute was a global cap, and limited requests got a 500. It is
  now per user (per IP for login/signup, plus per email for login), configurable, and answers 429.
- bcrypt hashing blocked the event loop (~0.25 s per login); it runs in a thread now.
- `vercel.json` sent `/api` to the previous developer's server; it points at `api.studlyf.in`.

## Decisions for you

1. **Atlas tier for event week** (M10 or similar costs money; free tier limits are low).
2. **Email provider.** Gmail SMTP caps around 500 emails/day; 1,000 verification emails need a
   transactional provider (SES, Brevo, Postmark, Resend). Most cost money past a free tier.
3. **Organizer plan limits.** The free "Basic" plan allows only **2 live hackathons per
   organizer**. Make sure the event's organizer account has the right plan (or create the event
   as an admin, which skips the limit).
4. **Organizer approval.** `REQUIRE_ORGANIZER_APPROVAL` is off. With it off, anyone can sign up as
   an organizer and publish hackathons (but now only for a new institution of their own).
5. **Atlas credentials shared in chat.** The database user/password in the screenshot should be
   regenerated, and the app should use a `readWrite`-only user, not `atlasAdmin`.

## Still risky

- **Submit makes ~35 database round-trips** (14 reads of the same event). Fine in one region;
  painful across regions. Caching the event per request would cut most of them; it touches several
  shared modules, so it's left for after the event unless staging numbers say otherwise.
- **Motor is deprecated** (MongoDB recommends PyMongo's async client). It works and is pinned.
- Rate-limit counters are per worker unless `REDIS_HOST` is set.
- The organizer can still store arbitrary extra fields on an event (create-professional copies the
  whole form); harmless for the flow, worth tightening later.
- Not tested: real SMTP delivery, Atlas (only local MongoDB 7), the frontend screens end to end in a
  browser, paid-plan flows.

## Frontend: the new hackathon area

New screens in the STUDLYF design (`apps/web/hack/`, style guide `docs/design/THEME.md`), wired
only to the tested endpoints. The old pages are untouched and still work as a fallback.

| URL | Who | What |
|---|---|---|
| `/#/h` | everyone | live hackathons, "paste your link" |
| `/#/h/<id>` | builders | register (solo / create team / join by code), team + invite code and email invite, submit (project, repo, demo, description, PDF deck) with a live deadline countdown and a receipt, results and certificate |
| `/#/h/<id>?code=XXXX` | invited teammates | same page, "Join team" pre-filled |
| `/#/h/host`, `/#/h/host/new`, `/#/h/host/<id>` | organizers | list, create (dates, team size, deadline, weighted rubric, approval mode), manage: share link, approve registrations, submissions + decks, invite/assign judges, review and publish results, issue certificates |
| `/#/h/judge` | judges | accept invitations, queue, score sheet bounded by the rubric |
| `/#/h/results/<id>` | everyone | published standings |
| `/#/verify/<id>` | everyone | certificate check (valid / revoked / not found) |

Share `/#/h/<id>` with builders. Logged-out visitors are sent to sign up or log in and come back
to the same page (`PublicRoute` now honours `?next=`).

Tested in the browser end to end (create → register → team join by link → approval → submit →
judge invite/assign/score → publish → certificates → verify), on desktop and at phone width.
Not done yet: the landing page (step 5) and moving the old pages to the new style.

## Frontend follow-ups found while testing (old pages)

- Registration: show `team_error` from `/api/v1/registration/events/{id}/apply` (e.g. "Team is
  full"); today the UI only looks at `team_invite_code`.
- Certificate verify page (`pages/CertificateVerification.tsx`): show revoked certificates as
  revoked (`valid: false`, `status: "REVOKED"`).
- `OpportunityDetails.tsx` hides the leaderboard for any event with "Hyderabad" in the title or
  location (hard-coded). Standings are now hidden until results are published, so this hack can go.
- Submissions and standings return `[]` to builders until results are published; the UI should say
  "Results will appear once the organizer publishes them" instead of showing an empty table.
- The admin pages authenticate through the login cookie now; `X-Admin-Email` alone is refused.
- Certificate template colours (purple) predate the new brand palette.
