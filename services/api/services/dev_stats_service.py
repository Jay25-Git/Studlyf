"""
Public developer stats for a builder's proof profile: GitHub, LeetCode and Codeforces.

Only public data is read. Every fetcher returns a plain dict (or raises DevStatsError with a
message that is safe to show the builder). Network access goes through one injectable httpx
client so tests can replace it with a mock transport.

GitHub calls per refresh (about 7): user, repos, public events, and 4 search counts
(commits, PRs, merged PRs, merged PRs into other people's repos). Without GITHUB_TOKEN the
core API allows 60 requests/hour and search 10/minute per server IP; with a token (no scopes
needed) 5,000/hour and 30/minute.
"""
from __future__ import annotations

import math
import os
import re
from collections import Counter
from datetime import datetime, timedelta, timezone
from typing import Callable, Optional

import httpx

GITHUB_API = "https://api.github.com"
LEETCODE_GRAPHQL = "https://leetcode.com/graphql"
CODEFORCES_API = "https://codeforces.com/api"

GITHUB_HANDLE_RE = re.compile(r"^[A-Za-z0-9](?:[A-Za-z0-9]|-(?=[A-Za-z0-9])){0,38}$")
LEETCODE_HANDLE_RE = re.compile(r"^[A-Za-z0-9_.-]{2,40}$")
CODEFORCES_HANDLE_RE = re.compile(r"^[A-Za-z0-9_.-]{3,24}$")
LINKEDIN_RE = re.compile(r"^https?://([a-z]{2,3}\.)?linkedin\.com/in/[A-Za-z0-9\-_%]{3,100}/?$", re.IGNORECASE)

TIMEOUT = httpx.Timeout(15.0, connect=10.0)


class DevStatsError(Exception):
    """A failure that is safe to show the builder (bad handle, rate limit, site down)."""

    def __init__(self, message: str, status: int = 400):
        super().__init__(message)
        self.status = status


# Tests swap this for a factory that returns an httpx.AsyncClient with a MockTransport
_client_factory: Callable[[], httpx.AsyncClient] = lambda: httpx.AsyncClient(timeout=TIMEOUT, follow_redirects=True)


def set_client_factory(factory: Callable[[], httpx.AsyncClient]) -> None:
    global _client_factory
    _client_factory = factory


def now_utc() -> datetime:
    return datetime.now(timezone.utc)


def _parse_dt(value) -> Optional[datetime]:
    if not value:
        return None
    try:
        d = datetime.fromisoformat(str(value).replace("Z", "+00:00"))
        return d if d.tzinfo else d.replace(tzinfo=timezone.utc)
    except ValueError:
        return None


# ── Handle parsing ─────────────────────────────────────────────────────────────

def parse_github_handle(value: str) -> Optional[str]:
    """Accepts 'octocat', '@octocat' or a github.com URL. Returns the handle or None."""
    v = str(value or "").strip()
    m = re.match(r"^(?:https?://)?(?:www\.)?github\.com/([^/?#]+)", v, re.IGNORECASE)
    if m:
        v = m.group(1)
    v = v.lstrip("@").strip("/")
    return v if GITHUB_HANDLE_RE.match(v) else None


def parse_leetcode_handle(value: str) -> Optional[str]:
    v = str(value or "").strip()
    m = re.match(r"^(?:https?://)?(?:www\.)?leetcode\.com/(?:u/)?([^/?#]+)", v, re.IGNORECASE)
    if m:
        v = m.group(1)
    v = v.lstrip("@").strip("/")
    return v if LEETCODE_HANDLE_RE.match(v) else None


def parse_codeforces_handle(value: str) -> Optional[str]:
    v = str(value or "").strip()
    m = re.match(r"^(?:https?://)?(?:www\.)?codeforces\.com/profile/([^/?#]+)", v, re.IGNORECASE)
    if m:
        v = m.group(1)
    v = v.lstrip("@").strip("/")
    return v if CODEFORCES_HANDLE_RE.match(v) else None


def parse_linkedin_url(value: str) -> Optional[str]:
    v = str(value or "").strip()
    if v and not v.lower().startswith("http"):
        v = "https://" + v
    return v.rstrip("/") if LINKEDIN_RE.match(v) else None


# ── GitHub ────────────────────────────────────────────────────────────────────

def _github_headers() -> dict:
    headers = {"Accept": "application/vnd.github+json", "User-Agent": "studlyf-proof", "X-GitHub-Api-Version": "2022-11-28"}
    token = (os.getenv("GITHUB_TOKEN") or "").strip()
    if token:
        headers["Authorization"] = f"Bearer {token}"
    return headers


async def _gh_get(client: httpx.AsyncClient, path: str, params: Optional[dict] = None):
    r = await client.get(f"{GITHUB_API}{path}", params=params, headers=_github_headers())
    if r.status_code == 404:
        raise DevStatsError("No GitHub account with that username.", 404)
    if r.status_code in (403, 429) and (r.headers.get("x-ratelimit-remaining") == "0" or "rate limit" in r.text.lower()):
        raise DevStatsError("GitHub is rate-limiting us right now. Try again in a few minutes.", 429)
    if r.status_code >= 400:
        raise DevStatsError("GitHub didn't answer. Try again in a few minutes.", 502)
    return r.json()


async def _gh_search_count(client: httpx.AsyncClient, kind: str, query: str) -> int:
    data = await _gh_get(client, f"/search/{kind}", {"q": query, "per_page": 1})
    return int(data.get("total_count") or 0)


# Repo topics that name a framework or tool worth listing as a stack (GitHub topics are lowercase)
STACK_TOPICS = {
    "react", "nextjs", "next-js", "vue", "nuxt", "angular", "svelte", "tailwindcss", "nodejs", "express", "nestjs",
    "django", "flask", "fastapi", "spring-boot", "rails", "laravel", "flutter", "react-native", "android", "ios",
    "tensorflow", "pytorch", "scikit-learn", "pandas", "opencv", "langchain", "llm", "machine-learning",
    "deep-learning", "mongodb", "postgresql", "mysql", "redis", "firebase", "supabase", "docker", "kubernetes",
    "aws", "gcp", "azure", "graphql", "web3", "solidity", "ethereum", "unity", "threejs", "electron", "tauri",
}
TOPIC_ALIASES = {"next-js": "nextjs", "react-native": "react native", "spring-boot": "spring boot",
                 "scikit-learn": "scikit-learn", "machine-learning": "machine learning", "deep-learning": "deep learning"}


def summarize_github(user: dict, repos: list, events: list, counts: dict, now: Optional[datetime] = None) -> dict:
    """Pure: turn raw GitHub API data into the stats we store and score."""
    now = now or now_utc()
    year_ago = now - timedelta(days=365)
    own = [r for r in repos if isinstance(r, dict) and not r.get("fork")]
    original_recent = [
        r for r in own
        if (r.get("size") or 0) > 0 and (_parse_dt(r.get("pushed_at")) or datetime.min.replace(tzinfo=timezone.utc)) >= year_ago
    ]
    stars = sum(int(r.get("stargazers_count") or 0) for r in own)

    # Languages: each repo's primary language, weighted by repo size (log so one huge repo can't dominate)
    lang_weight: Counter = Counter()
    for r in own:
        lang = r.get("language")
        if lang:
            lang_weight[lang] += 1 + math.log2(1 + max(0, int(r.get("size") or 0)))
    total = sum(lang_weight.values()) or 1
    languages = [{"name": n, "share": round(100 * w / total)} for n, w in lang_weight.most_common(8)]

    topic_count: Counter = Counter()
    for r in own:
        for t in r.get("topics") or []:
            if t in STACK_TOPICS:
                topic_count[TOPIC_ALIASES.get(t, t)] += 1
    frameworks = [{"name": n, "repos": c} for n, c in topic_count.most_common(10)]

    cutoff = now - timedelta(days=90)
    weeks = set()
    for e in events:
        if not isinstance(e, dict) or e.get("type") not in ("PushEvent", "PullRequestEvent", "CreateEvent"):
            continue
        d = _parse_dt(e.get("created_at"))
        if d and d >= cutoff:
            weeks.add(d.isocalendar()[:2])

    created = _parse_dt(user.get("created_at"))
    return {
        "handle": user.get("login"),
        "name": user.get("name"),
        "avatar_url": user.get("avatar_url"),
        "profile_url": user.get("html_url"),
        "bio": user.get("bio") or "",
        "followers": int(user.get("followers") or 0),
        "public_repos": int(user.get("public_repos") or 0),
        "account_created_at": created.isoformat() if created else None,
        "account_age_days": (now - created).days if created else 0,
        "original_repos": len(original_recent),
        "own_repos": len(own),
        "stars": stars,
        "commits": int(counts.get("commits") or 0),
        "prs_total": int(counts.get("prs_total") or 0),
        "prs_merged": int(counts.get("prs_merged") or 0),
        "prs_merged_external": int(counts.get("prs_merged_external") or 0),
        "active_weeks_90d": len(weeks),
        "languages": languages,
        "frameworks": frameworks,
        "top_repos": [
            {"name": r.get("name"), "url": r.get("html_url"), "stars": int(r.get("stargazers_count") or 0),
             "language": r.get("language"), "description": (r.get("description") or "")[:160]}
            for r in sorted(own, key=lambda r: (int(r.get("stargazers_count") or 0), r.get("pushed_at") or ""), reverse=True)[:4]
        ],
    }


async def fetch_github(handle: str) -> dict:
    async with _client_factory() as client:
        user = await _gh_get(client, f"/users/{handle}")
        repos = await _gh_get(client, f"/users/{handle}/repos", {"per_page": 100, "type": "owner", "sort": "pushed"})
        try:
            events = await _gh_get(client, f"/users/{handle}/events/public", {"per_page": 100})
        except DevStatsError:
            events = []
        login = user.get("login") or handle
        counts = {
            "commits": await _gh_search_count(client, "commits", f"author:{login}"),
            "prs_total": await _gh_search_count(client, "issues", f"author:{login} type:pr"),
            "prs_merged": await _gh_search_count(client, "issues", f"author:{login} type:pr is:merged"),
            "prs_merged_external": await _gh_search_count(client, "issues", f"author:{login} type:pr is:merged -user:{login}"),
        }
    return summarize_github(user, repos if isinstance(repos, list) else [], events if isinstance(events, list) else [], counts)


# ── LeetCode ──────────────────────────────────────────────────────────────────

LEETCODE_QUERY = """
query proof($username: String!) {
  matchedUser(username: $username) {
    username
    profile { realName aboutMe ranking }
    submitStatsGlobal { acSubmissionNum { difficulty count } }
    languageProblemCount { languageName problemsSolved }
  }
  userContestRanking(username: $username) { rating attendedContestsCount topPercentage }
}
"""


def summarize_leetcode(data: dict) -> dict:
    user = (data or {}).get("matchedUser")
    if not user:
        raise DevStatsError("No LeetCode account with that username.", 404)
    solved = {"easy": 0, "medium": 0, "hard": 0}
    for row in ((user.get("submitStatsGlobal") or {}).get("acSubmissionNum") or []):
        key = str(row.get("difficulty") or "").lower()
        if key in solved:
            solved[key] = int(row.get("count") or 0)
    contest = (data or {}).get("userContestRanking") or {}
    langs = sorted(user.get("languageProblemCount") or [], key=lambda x: -int(x.get("problemsSolved") or 0))
    profile = user.get("profile") or {}
    return {
        "handle": user.get("username"),
        "profile_url": f"https://leetcode.com/u/{user.get('username')}/",
        "about": profile.get("aboutMe") or "",
        "real_name": profile.get("realName") or "",
        "ranking": profile.get("ranking"),
        "solved_easy": solved["easy"],
        "solved_medium": solved["medium"],
        "solved_hard": solved["hard"],
        "solved_total": sum(solved.values()),
        "contest_rating": round(float(contest.get("rating") or 0)),
        "contests": int(contest.get("attendedContestsCount") or 0),
        "top_percentage": contest.get("topPercentage"),
        "languages": [{"name": l.get("languageName"), "solved": int(l.get("problemsSolved") or 0)} for l in langs[:5]],
    }


async def fetch_leetcode(handle: str) -> dict:
    async with _client_factory() as client:
        r = await client.post(
            LEETCODE_GRAPHQL,
            json={"query": LEETCODE_QUERY, "variables": {"username": handle}},
            headers={"Content-Type": "application/json", "Referer": "https://leetcode.com", "User-Agent": "studlyf-proof"},
        )
    if r.status_code == 429:
        raise DevStatsError("LeetCode is rate-limiting us right now. Try again later.", 429)
    if r.status_code >= 400:
        raise DevStatsError("LeetCode didn't answer. Try again later.", 502)
    return summarize_leetcode((r.json() or {}).get("data") or {})


# ── Codeforces ────────────────────────────────────────────────────────────────

async def _cf_get(client: httpx.AsyncClient, method: str, params: dict):
    r = await client.get(f"{CODEFORCES_API}/{method}", params=params, headers={"User-Agent": "studlyf-proof"})
    try:
        body = r.json()
    except ValueError:
        body = {}
    if body.get("status") != "OK":
        comment = str(body.get("comment") or "")
        if "not found" in comment.lower():
            raise DevStatsError("No Codeforces account with that handle.", 404)
        raise DevStatsError("Codeforces didn't answer. Try again later.", 502)
    return body.get("result")


def summarize_codeforces(info: dict, rating_changes: list, submissions: list) -> dict:
    solved = set()
    langs: Counter = Counter()
    for s in submissions or []:
        if s.get("verdict") == "OK":
            p = s.get("problem") or {}
            key = (p.get("contestId"), p.get("index"))
            if key not in solved:
                solved.add(key)
                if s.get("programmingLanguage"):
                    langs[s["programmingLanguage"]] += 1
    return {
        "handle": info.get("handle"),
        "profile_url": f"https://codeforces.com/profile/{info.get('handle')}",
        "first_name": info.get("firstName") or "",
        "last_name": info.get("lastName") or "",
        "organization": info.get("organization") or "",
        "rating": int(info.get("rating") or 0),
        "max_rating": int(info.get("maxRating") or 0),
        "rank": info.get("rank") or "unrated",
        "contests": len(rating_changes or []),
        "solved_total": len(solved),
        "languages": [{"name": n, "solved": c} for n, c in langs.most_common(5)],
    }


async def fetch_codeforces(handle: str) -> dict:
    async with _client_factory() as client:
        info = (await _cf_get(client, "user.info", {"handles": handle}))[0]
        rating = await _cf_get(client, "user.rating", {"handle": handle})
        try:
            subs = await _cf_get(client, "user.status", {"handle": handle, "from": 1, "count": 3000})
        except DevStatsError:
            subs = []
    return summarize_codeforces(info, rating, subs)


# ── Ownership checks ──────────────────────────────────────────────────────────

def code_in_profile(site: str, stats: dict, code: str) -> bool:
    """The builder proves an account is theirs by putting their code in a public profile field."""
    code = (code or "").strip().lower()
    if not code:
        return False
    if site == "github":
        fields = [stats.get("bio"), stats.get("name")]
    elif site == "leetcode":
        fields = [stats.get("about"), stats.get("real_name")]
    elif site == "codeforces":
        fields = [stats.get("first_name"), stats.get("last_name"), stats.get("organization")]
    else:
        return False
    return any(code in str(f or "").lower() for f in fields)


FETCHERS = {"github": fetch_github, "leetcode": fetch_leetcode, "codeforces": fetch_codeforces}
PARSERS = {"github": parse_github_handle, "leetcode": parse_leetcode_handle, "codeforces": parse_codeforces_handle}
SITE_LABELS = {"github": "GitHub", "leetcode": "LeetCode", "codeforces": "Codeforces"}
