"""
Builder score (0-1000): judged results first, then proof anyone can check.

Follows docs/builder-score-proposal.md, extended with coding-site stats:

    Hackathons (judged)    600   published STUDLYF results and award certificates
    GitHub (verified)      200   commits, PRs, merged PRs, original repos, stars, recent activity
    Coding (verified)      100   LeetCode + Codeforces
    Projects                50   profile/SDL projects with a real description and a repo or demo
    Skills with evidence    25   evaluated or evidence-backed skills; self-claimed skills earn 0
    Community               25   upvotes on community posts

A builder with no judged hackathon can reach 400; one hackathon win alone is worth 400, so judged
results always lead. Unverified GitHub/LeetCode/Codeforces accounts are shown but score 0.

All functions here are pure (no I/O) so every rule is unit-tested.
"""
from __future__ import annotations

import math
import re
from typing import Optional

CAPS = {"hackathons": 600, "github": 200, "coding": 100, "projects": 50, "skills": 25, "community": 25}
BUCKET_LABELS = {
    "hackathons": "Hackathon results (judged)",
    "github": "GitHub activity",
    "coding": "LeetCode + Codeforces",
    "projects": "Projects with receipts",
    "skills": "Skills with evidence",
    "community": "Community",
}
AWARD_POINTS = {"winner": 200, "runner_up": 150, "second_runner_up": 120, "finalist": 80, "top_performer": 80}
EVENT_WEIGHTS = [1.0, 0.7, 0.5, 0.35, 0.25]
RANK_RE = re.compile(r"Rank\s+(\d+)(?:\s+of\s+(\d+))?", re.IGNORECASE)


def _log_pts(value: float, per: float, cap: float) -> float:
    return min(cap, per * math.log2(1 + max(0.0, float(value or 0))))


# ── Hackathons ────────────────────────────────────────────────────────────────

def _event_key(ev: dict) -> str:
    eid = str(ev.get("evaluation_id") or "")
    parts = eid.split(":")
    if parts[0] == "res" and len(parts) >= 3:
        return parts[1]
    return (ev.get("opportunity_title") or eid).strip().lower()


def hackathon_events(evaluations: list) -> list:
    """Group published evaluations (talent_service.published_evaluations) into one row per event."""
    by_title_to_id = {}
    for ev in evaluations or []:
        parts = str(ev.get("evaluation_id") or "").split(":")
        if parts[0] == "res" and len(parts) >= 3:
            by_title_to_id[(ev.get("opportunity_title") or "").strip().lower()] = parts[1]
    events: dict = {}
    for ev in evaluations or []:
        key = _event_key(ev)
        key = by_title_to_id.get(key, key)
        row = events.setdefault(key, {
            "title": ev.get("opportunity_title") or "Hackathon", "organization": ev.get("organization_name"),
            "project_title": None, "submitted": False, "rank": None, "total": None, "award": None,
            "date": ev.get("evaluated_at"),
        })
        row["project_title"] = row["project_title"] or ev.get("project_title")
        kind = ev.get("kind")
        if kind in ("submission", "evaluation", "participation", "award"):
            row["submitted"] = True
        m = RANK_RE.search(str(ev.get("result") or ""))
        if m:
            rank, total = int(m.group(1)), int(m.group(2)) if m.group(2) else None
            if row["rank"] is None or rank < row["rank"]:
                row["rank"] = rank
            row["total"] = row["total"] or total
        if kind == "award":
            key_award = str(ev.get("final_status") or "").lower()
            if AWARD_POINTS.get(key_award, 0) > AWARD_POINTS.get(row["award"] or "", 0):
                row["award"] = key_award
        if (ev.get("evaluated_at") or "") > (row["date"] or ""):
            row["date"] = ev.get("evaluated_at")
    return list(events.values())


def event_points(row: dict) -> float:
    pts = 40.0 if row.get("submitted") else 0.0
    rank, total = row.get("rank"), row.get("total")
    if rank and total and total > 0:
        pts += 160.0 * max(0.0, 1 - (rank - 1) / total)
    pts += AWARD_POINTS.get(row.get("award") or "", 0)
    return pts


def hackathon_bucket(evaluations: list) -> dict:
    rows = hackathon_events(evaluations)
    for r in rows:
        r["points"] = round(event_points(r))
    ordered = sorted(rows, key=lambda r: -r["points"])
    total = 0.0
    for i, r in enumerate(ordered):
        w = EVENT_WEIGHTS[i] if i < len(EVENT_WEIGHTS) else 0.2
        r["weight"] = w
        total += r["points"] * w
    return {"points": round(min(CAPS["hackathons"], total)), "events": ordered, "judged": bool(rows)}


# ── GitHub ────────────────────────────────────────────────────────────────────

def github_parts(gh: dict) -> list:
    """(label, points, max) per signal. Self-merged PRs count less than PRs merged by other maintainers."""
    own_merged = max(0, int(gh.get("prs_merged") or 0) - int(gh.get("prs_merged_external") or 0))
    return [
        ("Commits (public)", _log_pts(gh.get("commits"), 6, 40), 40),
        ("PRs merged into other people's repos", _log_pts(gh.get("prs_merged_external"), 14, 40), 40),
        ("PRs merged in own repos", _log_pts(own_merged, 3, 10), 10),
        ("PRs opened", _log_pts(gh.get("prs_total"), 3, 10), 10),
        ("Original repos, pushed this year", _log_pts(gh.get("original_repos"), 10, 30), 30),
        ("Stars on own repos", _log_pts(gh.get("stars"), 8, 30), 30),
        ("Active weeks in the last 90 days", min(30.0, 3.0 * int(gh.get("active_weeks_90d") or 0)), 30),
        ("Account older than a year, with a real repo",
         10.0 if int(gh.get("account_age_days") or 0) >= 365 and int(gh.get("original_repos") or 0) >= 1 else 0.0, 10),
    ]


def github_bucket(gh: Optional[dict], verified: bool) -> dict:
    if not gh:
        return {"points": 0, "parts": [], "state": "missing"}
    parts = [{"label": l, "points": round(p, 1), "max": m} for l, p, m in github_parts(gh)]
    raw = sum(p["points"] for p in parts)
    return {"points": round(min(CAPS["github"], raw)) if verified else 0, "potential": round(min(CAPS["github"], raw)),
            "parts": parts, "state": "verified" if verified else "unverified"}


def git_score(gh: Optional[dict]) -> int:
    """0-100 headline 'Git score' shown on cards and to recruiters (independent of verification)."""
    if not gh:
        return 0
    return round(min(CAPS["github"], sum(p for _, p, _ in github_parts(gh))) / 2)


# ── Coding sites ──────────────────────────────────────────────────────────────

def leetcode_points(lc: dict) -> float:
    weighted = int(lc.get("solved_easy") or 0) + 2 * int(lc.get("solved_medium") or 0) + 3 * int(lc.get("solved_hard") or 0)
    pts = _log_pts(weighted / 10, 8, 40)
    rating = float(lc.get("contest_rating") or 0)
    if rating > 1400:
        pts += min(20.0, (rating - 1400) / 40)
    return min(55.0, pts)


def codeforces_points(cf: dict) -> float:
    best = max(int(cf.get("max_rating") or 0), int(cf.get("rating") or 0))
    pts = min(35.0, max(0.0, best - 800) / 40)
    pts += _log_pts(cf.get("contests"), 4, 15)
    pts += _log_pts(int(cf.get("solved_total") or 0) / 10, 2, 5)
    return min(55.0, pts)


def coding_bucket(lc: Optional[dict], lc_verified: bool, cf: Optional[dict], cf_verified: bool) -> dict:
    sites = []
    total = 0.0
    if lc:
        p = leetcode_points(lc)
        sites.append({"site": "leetcode", "points": round(p, 1), "verified": lc_verified})
        total += p if lc_verified else 0
    if cf:
        p = codeforces_points(cf)
        sites.append({"site": "codeforces", "points": round(p, 1), "verified": cf_verified})
        total += p if cf_verified else 0
    return {"points": round(min(CAPS["coding"], total)), "sites": sites}


# ── Projects, skills, community ───────────────────────────────────────────────

def projects_bucket(projects: list, is_real) -> dict:
    """is_real: builder_dashboard_service._real_project. 3 best real projects, 12 each, +5 with repo AND demo."""
    scored = []
    for p in projects or []:
        if not is_real(p):
            continue
        pts = 12 + (5 if p.get("repo_url") and p.get("demo_url") else 0)
        scored.append({"title": p.get("title") or p.get("name") or "Project", "points": pts})
    scored.sort(key=lambda x: -x["points"])
    best = scored[:3]
    return {"points": min(CAPS["projects"], sum(x["points"] for x in best)), "projects": best}


def skills_bucket(skills_detailed: list) -> dict:
    evaluated = [s["name"] for s in skills_detailed or [] if s.get("level") == "evaluated"]
    backed = [s["name"] for s in skills_detailed or [] if s.get("level") == "evidence_backed"]
    return {"points": min(CAPS["skills"], 5 * len(evaluated) + 2 * len(backed)), "evaluated": evaluated, "backed": backed}


def community_bucket(upvotes: int) -> dict:
    return {"points": round(_log_pts(upvotes, 5, CAPS["community"])), "upvotes": int(upvotes or 0)}


# ── Tech stacks ───────────────────────────────────────────────────────────────

STACK_ALIASES = {
    "js": "JavaScript", "javascript": "JavaScript", "ts": "TypeScript", "typescript": "TypeScript",
    "python": "Python", "python3": "Python", "py": "Python", "java": "Java", "c++": "C++", "cpp": "C++",
    "gnu g++17 7.3.0": "C++", "c": "C", "go": "Go", "golang": "Go", "rust": "Rust", "kotlin": "Kotlin",
    "swift": "Swift", "dart": "Dart", "ruby": "Ruby", "php": "PHP", "c#": "C#", "html": "HTML", "css": "CSS",
    "react": "React", "reactjs": "React", "react.js": "React", "nextjs": "Next.js", "next.js": "Next.js",
    "node": "Node.js", "nodejs": "Node.js", "node.js": "Node.js", "vue": "Vue", "angular": "Angular",
    "django": "Django", "flask": "Flask", "fastapi": "FastAPI", "mongodb": "MongoDB", "postgresql": "PostgreSQL",
    "mysql": "MySQL", "docker": "Docker", "kubernetes": "Kubernetes", "aws": "AWS", "flutter": "Flutter",
    "tailwindcss": "Tailwind CSS", "tensorflow": "TensorFlow", "pytorch": "PyTorch", "solidity": "Solidity",
    "jupyter notebook": "Python", "mysql/sql": "SQL", "sql": "SQL", "android": "Android", "ios": "iOS",
    "express": "Express", "nestjs": "NestJS", "nuxt": "Nuxt", "svelte": "Svelte", "rails": "Rails", "laravel": "Laravel",
    "spring boot": "Spring Boot", "react native": "React Native", "scikit-learn": "scikit-learn", "pandas": "pandas",
    "opencv": "OpenCV", "langchain": "LangChain", "llm": "LLMs", "machine learning": "Machine learning",
    "deep learning": "Deep learning", "redis": "Redis", "firebase": "Firebase", "supabase": "Supabase", "gcp": "GCP",
    "azure": "Azure", "graphql": "GraphQL", "web3": "Web3", "ethereum": "Ethereum", "unity": "Unity", "threejs": "Three.js",
    "electron": "Electron", "tauri": "Tauri", "fastapi": "FastAPI",
}


def normalize_stack(name: str) -> str:
    n = str(name or "").strip()
    low = n.lower()
    if low.startswith("gnu g++") or low.startswith("c++"):
        return "C++"
    if low.startswith("python") or low.startswith("pypy"):
        return "Python"
    if low.startswith("java ") or low == "java":
        return "Java"
    if low in STACK_ALIASES:
        return STACK_ALIASES[low]
    # GitHub topics arrive lowercase; show unknown ones capitalised
    return (n[:1].upper() + n[1:])[:40] if n.islower() else n[:40]


def tech_stacks(gh: Optional[dict], lc: Optional[dict], cf: Optional[dict], skills_detailed: list) -> list:
    """Most-used stacks, strongest evidence first. weight: GitHub share, solved counts, evaluated skills."""
    acc: dict = {}

    def add(name, weight, source):
        key = normalize_stack(name)
        if not key:
            return
        row = acc.setdefault(key, {"name": key, "weight": 0.0, "sources": []})
        row["weight"] += weight
        if source not in row["sources"]:
            row["sources"].append(source)

    for l in (gh or {}).get("languages") or []:
        add(l["name"], float(l.get("share") or 0), "github")
    for f in (gh or {}).get("frameworks") or []:
        add(f["name"], 8.0 * int(f.get("repos") or 1), "github")
    for l in (lc or {}).get("languages") or []:
        add(l["name"], min(20.0, int(l.get("solved") or 0) / 10), "leetcode")
    for l in (cf or {}).get("languages") or []:
        add(l["name"], min(20.0, int(l.get("solved") or 0) / 10), "codeforces")
    for s in skills_detailed or []:
        level = s.get("level")
        if level == "evaluated":
            add(s["name"], 25.0, "judged")
        elif level == "evidence_backed":
            add(s["name"], 6.0, "project")
    rows = sorted(acc.values(), key=lambda r: -r["weight"])[:12]
    top = rows[0]["weight"] if rows else 1
    for r in rows:
        r["level"] = round(100 * r["weight"] / top) if top else 0
        r["weight"] = round(r["weight"], 1)
    return rows


# ── Total ─────────────────────────────────────────────────────────────────────

def climb_hints(buckets: dict, accounts: dict, completeness: int) -> list:
    hints = []
    gh = accounts.get("github") or {}
    if not gh.get("handle"):
        hints.append("Connect your GitHub: up to +200")
    elif not gh.get("verified"):
        hints.append(f"Verify your GitHub to unlock +{buckets['github'].get('potential', 0)}")
    for site, label in (("leetcode", "LeetCode"), ("codeforces", "Codeforces")):
        acc = accounts.get(site) or {}
        if not acc.get("handle"):
            hints.append(f"Connect {label}: counts toward up to +100 for coding")
        elif not acc.get("verified"):
            hints.append(f"Verify your {label} so it counts")
    if buckets["projects"]["points"] < CAPS["projects"]:
        hints.append("Add a project with a real description and a repo or live demo: +12 to +17")
    if not buckets["hackathons"]["judged"]:
        hints.append("Enter a hackathon on STUDLYF: judged results are worth up to +600")
    if completeness < 60:
        hints.append("Fill in your profile past 60% so recruiters can find you")
    return hints[:5]


def builder_score(*, evaluations: list, gh: Optional[dict], gh_verified: bool, lc: Optional[dict], lc_verified: bool,
                  cf: Optional[dict], cf_verified: bool, projects: list, is_real_project, skills_detailed: list,
                  upvotes: int, completeness: int, accounts: dict) -> dict:
    buckets = {
        "hackathons": hackathon_bucket(evaluations),
        "github": github_bucket(gh, gh_verified),
        "coding": coding_bucket(lc, lc_verified, cf, cf_verified),
        "projects": projects_bucket(projects, is_real_project),
        "skills": skills_bucket(skills_detailed),
        "community": community_bucket(upvotes),
    }
    total = sum(int(b["points"]) for b in buckets.values())
    return {
        "total": min(1000, total),
        "max": 1000,
        "judged": buckets["hackathons"]["judged"],
        "buckets": buckets,
        "summary": [{"key": k, "label": BUCKET_LABELS[k], "points": int(buckets[k]["points"]), "max": CAPS[k]} for k in CAPS],
        "git_score": git_score(gh),
        "stacks": tech_stacks(gh, lc, cf, skills_detailed),
        "hints": climb_hints(buckets, accounts, completeness),
    }
