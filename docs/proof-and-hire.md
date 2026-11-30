# Proof profiles, proof cards, jobs and STUDLYF Hire

Branch: `feat/proof-and-hiring`. Builds on `docs/builder-score-proposal.md` (on the `feat/builder-score` branch).

## Builder side

| Page | What it does |
|---|---|
| `/#/proof` | Link GitHub, LeetCode, Codeforces, LinkedIn. Verify ownership, fetch stats, see the builder score, profile %, stack, "how to climb", and the recruiter-visibility switch. Print a proof card. |
| `/#/card/:id` | Public proof card (receipt). Download PNG, copy link, share on LinkedIn, QR code to verify. Revoked cards say so. |
| `/#/jobs`, `/#/jobs/:id` | Jobs posted on STUDLYF Hire. Apply with screening answers; the score, stack and latest card go with it. Status updates arrive as notifications. |

**What gets collected** (public data only):
- GitHub: commits (search API), PRs opened, PRs merged, PRs merged into *other people's* repos, original repos pushed this year, stars, active weeks in the last 90 days, languages (by repo), framework topics, top repos.
- LeetCode: solved easy/medium/hard, contest rating, contests, languages.
- Codeforces: rating, max rating, rank, contests, unique problems solved, languages.
- LinkedIn: the link only (no public API), shown as self-reported, worth 0 points.

**Ownership check:** each builder gets a code like `studlyf-7f3a2c`. They put it in their GitHub bio, LeetCode
Summary or Codeforces first/last name and press *Check now*. Unverified accounts show their numbers but score 0.
If a second person verifies the same handle, the first loses verification.

**Builder score (0–1000):** hackathons judged on STUDLYF 600 · GitHub 200 · LeetCode+Codeforces 100 · projects 50 ·
skills with evidence 25 · community 25. No-hackathon maximum is 400, so one win (400) still leads. The **Git score**
(0–100) is the GitHub part on its own, shown on cards and to recruiters. Rules and tests:
`services/api/services/proof_score_service.py`, `tests/test_proof_score.py`.

**Tech stacks** merge GitHub languages and topics, LeetCode/Codeforces languages and judged skills; recruiters
filter on them (`builder_scores.stack_keys`).

## Recruiter side: STUDLYF Hire (`/#/hire`)

Clean white SaaS look modelled on binary.so, STUDLYF green for scores. Sign up with **I hire** (`/#/signup?role=recruiter`,
company name required). Then `/#/hire/app`:

- **Jobs**: table with stage bars; new/edit form with stack, minimum score, screening questions, open/draft/closed.
- **Pipeline**: kanban (applied → screening → interview → offer → hired / rejected), drag to move, sort by builder
  score / git score / newest, email a whole stage. The candidate drawer has the score breakdown, GitHub/LeetCode/Codeforces
  numbers, stack, judged results, answers, rating, private notes, email, and a link to the proof card.
- **Talent**: search builders who opted in; filter by stack chips, minimum score, judged results, verified GitHub.
  *Reach out* sends an invitation through the existing HR-invitation flow (builder sees it in Opportunities > Invitations and
  by email).
- **Inbox**: conversations from reach-outs; messaging opens when the builder accepts.
- **Billing**: free allowance, credit balance, credit packs, ledger. See `docs/hr-pricing.md`.
- **Settings**: company name, website, about (shown on job pages).

Recruiters never see builder emails unless a builder accepts an invite and chooses to share it.

## API

`/api/v1/proof/*` (builder), `/api/v1/jobs/*` (builder jobs board), `/api/v1/hire/*` (recruiter, role `recruiter`;
admins can use it too). Full list: `routes/proof_routes.py`, `routes/hire_routes.py`.

## Env

`GITHUB_TOKEN` (optional, no scopes: raises GitHub's limit from 60 to 5,000 requests/hour), `HIRE_*` pricing knobs,
`SUPPORT_EMAIL` (credit requests), `VERIFIED_DOMAIN_EMAIL` (sender). See `.env.example`.

## Tests

```
cd services/api
.venv\Scripts\python -m pytest tests/test_proof_score.py -q      # scoring + fetchers, no network
.venv\Scripts\python -m pytest tests/flow -q                       # full flow incl. step 9 (needs MongoDB)
```

## Not done yet

- Background refresh of everyone's stats (today: on demand from `/proof`, cached per site, 10-minute cooldown).
  A `leader_lease` job every 24 h is the next step, mainly for talent-search freshness.
- Payment gateway for credit packs (manual grant for now).
- The old leaderboard (`/community/top-builders`) still ranks by upvotes; `GET /api/v1/proof/leaderboard` is ready
  to replace it.
