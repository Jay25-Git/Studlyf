# Deploying STUDLYF

```
Browser ──> Vercel (apps/web, static React build)
              │  /api/*  rewrite (vercel.json)
              ▼
            Backend (services/api, FastAPI + gunicorn, always-on)  ──>  MongoDB Atlas
```

The frontend calls `/api/...` on its own domain and Vercel forwards it to the backend. Keeping the
API same-origin means the login cookie travels with requests (the admin pages and cart rely on it)
and no CORS setup is needed for production.

**The backend must run on an always-on server** (Render paid instance, Railway, or a VPS), not
Vercel serverless: with `VERCEL` set the app skips the email queue, the reminder scheduler and the
certificate worker, and a serverless function can't hold them anyway.

> **Put the backend and the Atlas cluster in the same cloud region** (e.g. both AWS Mumbai
> `ap-south-1`, or both Singapore). A project submission makes about 35 sequential database calls; at
> 150 ms between regions that alone is 5 seconds per submit, however big the server is.

---

## 1. MongoDB Atlas

1. **Cluster.** For the event, use a dedicated tier (M10 or larger). The free/shared tiers have low
   connection and throughput limits that 1,000 people registering and submitting can hit.
   *This costs money: decide before upgrading.* You can upgrade a running cluster in place a few days
   before the event and downgrade after.
2. **Database user** for the app with the built-in role **readWrite** on the `studlyf` database only.
   Don't give the app `atlasAdmin`. Generate a long password.
3. **Network access.** Add the backend's outbound IP(s). Render and Railway list static outbound IPs on
   paid plans; for a VPS it's the server IP. `0.0.0.0/0` works but then the password is the only lock.
4. **Backups.** Turn on cloud backups (M10+) and note how to restore a snapshot (see Rollback).
5. Connection string → `MONGO_URL` (the `mongodb+srv://...` form from *Connect → Drivers*).

Indexes are created by the app at startup (`db.py: ensure_indexes`), so nothing to run by hand.
Startup never deletes data: duplicates that block a unique index are logged as warnings.

## 2. Backend (services/api)

### Option A: Docker (Render, Railway, Fly, any VPS)

`services/api/Dockerfile` builds a production image (Python 3.13, gunicorn, libmagic, and Pango so
certificate downloads are real PDFs).

```bash
docker build -t studlyf-api services/api
docker run -d --name studlyf-api -p 8000:8000 --env-file services/api/.env --restart unless-stopped studlyf-api
```

- **Render:** New → Web Service → this repo, *Root Directory* `services/api`, *Runtime* Docker.
  Health check path `/health`. Instance with at least 1 GB RAM for 2 workers.
- **Railway:** New service from the repo, root `services/api`; it picks up the Dockerfile.
- **VPS:** run the container behind Caddy or nginx for HTTPS (`api.studlyf.in → localhost:8000`).

### Option B: Native Python (Render "Python" runtime)

Build command `pip install -r requirements.txt`, start command from the `Procfile`
(`gunicorn main:app -c gunicorn.conf.py`). Without Pango installed, certificate downloads fall back
to HTML instead of PDF; prefer Docker.

### Sizing for ~1,000 users

Each worker uses about 130 MB. `GUNICORN_WORKERS=2` on a 1 GB instance, 3–4 on 2 GB. Background jobs
(email queue, reminders, certificate worker) run in **one** worker only: workers elect a leader
through a lease document in Mongo (`leases` collection), so adding workers or instances never sends
duplicate emails. To run extra API-only instances, set `RUN_BACKGROUND_JOBS=off` on them.

Password hashing runs off the event loop, so a burst of logins doesn't stall other requests.

### Domain

Point **api.studlyf.in** at the backend (Render/Railway custom domain, or DNS A record for a VPS).
`apps/web/vercel.json` rewrites `/api/*` to `https://api.studlyf.in`; if you use another hostname,
change it there.

### Environment variables

Copy `services/api/.env.example`. On the host, set them in the dashboard (never commit `.env`).

| Variable | Required | Notes |
|---|---|---|
| `MONGO_URL` | yes | Atlas connection string |
| `DB_NAME` | yes | `studlyf` |
| `JWT_SECRET` | yes | 32+ random chars: `python -c "import secrets;print(secrets.token_urlsafe(48))"`. Changing it logs everyone out. (`JWT_SECRET_KEY` also accepted.) |
| `ENVIRONMENT` | yes | `production` (secure cookies, no localhost CORS) |
| `FRONTEND_URL` | yes | `https://studlyf.in`, used in every emailed link |
| `RENDER_EXTERNAL_URL` | yes | public API URL, e.g. `https://api.studlyf.in` (file and certificate links) |
| `ORGANIZER_PUBLISH_RESULTS` | yes for the event | `on`, otherwise organizers can't publish results |
| `EMAIL_MODE` | yes | `smtp` in production (`console` only logs emails) |
| `SMTP_SERVER`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD` | yes | verification, team invites, judge invites, results |
| `VERIFIED_DOMAIN_EMAIL`, `EMAIL_FROM_NAME` | recommended | sender address/name |
| `SUPER_ADMIN_EMAILS` | for admin panel | comma-separated; those accounts (when signed in) can use legacy admin routes |
| `REQUIRE_EMAIL_VERIFICATION` | default `on` | emergency switch: `off` lets unverified accounts log in (e.g. SMTP outage on event day) |
| `REQUIRE_ORGANIZER_APPROVAL` | default `off` | `on` = new organizer accounts wait for admin approval |
| `GUNICORN_WORKERS` | default `2` | see sizing |
| `RUN_BACKGROUND_JOBS` | default `on` | `off` on extra API-only instances |
| `CORS_ORIGIN_REGEX` | optional | e.g. `^https://studlyf-[a-z0-9-]+\.vercel\.app$` to let Vercel previews call the API directly |
| `ADDITIONAL_CORS_ORIGINS` | optional | extra exact origins |
| `SENTRY_DSN` | recommended | error tracking |
| `REDIS_HOST`/`REDIS_PORT` | optional | rate-limit storage shared across workers; without it each worker counts on its own |
| `GROQ_API_KEY` | optional | AI career/resume tools only, not the hackathon flow |
| `RAZORPAY_SECRET`, `STRIPE_WEBHOOK_SECRET` | only for paid plans | webhooks reject everything until these are set |

**Email volume.** Every builder gets a verification email, plus team and result emails. A personal
Gmail account is capped at about 500 messages a day, which is not enough for 1,000 builders. Use a
transactional provider's SMTP (Amazon SES, Brevo, Postmark, Resend) or Google Workspace.
*Most of these cost money past a free tier: decide which.*

## 3. Frontend (apps/web) on Vercel

- New Project → this repo → **Root Directory `apps/web`**. Framework preset Vite; build
  `npm run build`, output `dist` (already in `vercel.json`).
- No environment variables are needed: leave `VITE_API_BASE_URL` unset so requests go through the
  `/api` rewrite. (`vite.config.ts` reads env files from `apps/`, not `apps/web`.)
- Domain `studlyf.in` (+ `www`) on the Vercel project.

## 4. Load test results (local, 13 Nov 2026)

Docker image with gunicorn and 2 workers, local MongoDB 7 in Docker, Locust on the same laptop
(`scripts/loadtest/`). 500 builders arriving at 10/second, each logging in, registering, then
refreshing the hackathon page and re-submitting for 3 minutes:

| | requests | failures | median | p95 |
|---|---|---|---|---|
| login | 500 | 0 | 570 ms | 2.5 s |
| register | 500 | 0 | 240 ms | 9.6 s |
| submit | 2,382 | 0 | 450 ms | 16 s |
| hackathon page | 9,148 | 2 dropped | 120 ms | 2.4 s |
| **all** | **16,157** | **0.01%** | **250 ms** | **7.1 s** |

Around 90 requests/second with no functional errors. The long tail on submit is round-trips to the
database: unloaded, a submit takes about 100 ms. The workers were mostly idle, so more CPU won't fix
it; same-region hosting and fewer queries per submit will. On this laptop everything shares one
machine and Docker Desktop's networking, so treat these as a floor and rerun the test on staging.

Before the fixes in this branch the same test failed 17% of requests: every hackathon created from
the organizer form rejected submissions ("Stage not found"), and the rate limiter counted all
traffic per IP and answered with 500s.

## 5. Before the event

1. Run the flow tests against a fresh database (they start their own server):
   ```bash
   cd services/api && .venv/bin/python -m pytest tests/flow -q
   ```
   About 70 tests: signup → hackathon → registration/teams → submission/deadline → judging → results,
   certificates, plus the access-control and storage checks.
2. Load-test a **staging** deployment (same plan as production, its own database, `EMAIL_MODE=console`
   so nobody gets 1,000 emails): see `services/api/scripts/loadtest/locustfile.py`.
3. Deploy, then on production: sign up a test builder, confirm the verification email arrives, and
   confirm `https://studlyf.in/api/health` reports `"database": "connected"`.
4. Check `ORGANIZER_PUBLISH_RESULTS=on`, SMTP works, and the organizer accounts for the event exist.
   The free Basic plan allows only 2 live hackathons per organizer: give the event's organizer the
   right plan, or create the hackathon as an admin (admins skip plan limits).
5. Take an Atlas snapshot right before registrations open.

## 6. Rollback

| What broke | How to roll back |
|---|---|
| Frontend | Vercel → Deployments → pick the last good one → *Instant Rollback* (or *Promote to Production*). |
| Backend on Render | Service → Events/Deploys → *Rollback* on the last good deploy. |
| Backend on Railway | Deployments → last good one → *Redeploy*. |
| Backend on a VPS | Tag every image you deploy (`docker build -t studlyf-api:<git-sha>`); roll back with `docker rm -f studlyf-api && docker run ... studlyf-api:<previous-sha>`. |
| A bad commit | `git revert <sha>` on the deploy branch and redeploy. Don't force-push. |
| Data | Atlas → Backup → restore a snapshot to a **new** cluster, check it, then repoint `MONGO_URL`. Restoring over the live cluster overwrites everything written since the snapshot. |
| Email outage on event day | Set `REQUIRE_EMAIL_VERIFICATION=off` and restart, so new builders can still log in. Turn it back on afterwards. |

Schema changes in this branch are additive (new indexes and collections). The only index *replaced*
is the per-stage unique submission index (sparse → partial), which old code also accepts, so rolling
back the backend needs no database step.
