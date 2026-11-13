# Studlyf

Proof-of-work platform for builders, organizers and hiring teams.
Current goal: a reliable **hackathon flow** for the November 2026 event.

## Layout

```
apps/web/        React + Vite + Tailwind frontend (landing, auth, dashboards)
services/api/    FastAPI + MongoDB backend
docs/            PRD, architecture notes, landing prototype
```

`apps/web` and `services/api` were imported from the earlier STUDLYF demo codebase
(studlyf-demo-main, 1 Nov 2026 snapshot). Root-level debug scripts, patches, logs,
the unfinished Node backend and unused deploy configs were left out.

## Hackathon scope (until the event)

1. Landing page (new "Receipts, not resumes" design, see `docs/prototype/`)
2. Builder: sign up, profile, register (solo or team), create/join team, submit
3. Organizer: create hackathon, manage registrations and teams, assign judges
4. Judging: judge portal with weighted rubric
5. Results: publish results, leaderboard, certificates with public verify link

Everything else in the PRD (talent search, hiring pipeline) comes after the event.

## Run locally

Backend:

```bash
cd services/api
python -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env   # fill MONGO_URL, JWT_SECRET_KEY, SMTP_* ...
uvicorn main:app --reload --port 8000
```

Frontend:

```bash
cd apps/web
npm install
cp .env.example .env   # point the API base URL at http://localhost:8000
npm run dev
```

## Hosting plan

- Database: MongoDB Atlas (own cluster)
- Backend: an always-on host (Render paid / Railway / VPS), not serverless,
  because email queue, reminders and certificate jobs need a long-running process
- File storage: cloud bucket for uploads and certificates (local disk is not persistent)
- Frontend: Vercel
