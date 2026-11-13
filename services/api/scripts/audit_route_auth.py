"""List API routes whose handlers have no authentication dependency.

Run from services/api:  .venv/Scripts/python scripts/audit_route_auth.py [--all]
Default: write routes (POST/PUT/PATCH/DELETE) only. --all also lists GET routes.

A route counts as authenticated when its dependency tree (route, router and handler
parameters) includes one of AUTH_DEPENDENCIES, or the handler reads the Authorization
header / a token itself (checked by source inspection). It is a review aid, not proof.
"""
from __future__ import annotations

import inspect
import logging
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
os.environ.setdefault("MONGO_URL", "mongodb://127.0.0.1:27017")
logging.disable(logging.CRITICAL)

import main  # noqa: E402
from fastapi.routing import APIRoute  # noqa: E402

AUTH_DEPENDENCIES = {
    "get_auth_user", "get_current_user", "role_checker", "_profile_write_guard", "organizer_write_guard",
    "require_super_admin", "verify_admin", "require_admin", "get_auth_user_optional_strict",
    "_require_super_admin_header", "require_institution", "require_builder", "require_auth",
    "own_user_path_guard", "admin_required",
}
SOURCE_HINTS = ("decode_access_token(", "get_auth_user(", "Authorization", "X-Admin-Email", "verify_signature",
                "X-Razorpay-Signature", "stripe.Webhook")


def dependency_names(dependant) -> set:
    names = set()
    for dep in dependant.dependencies:
        if dep.call is not None:
            names.add(getattr(dep.call, "__name__", type(dep.call).__name__))
        names |= dependency_names(dep)
    return names


def all_routes(routes, prefix="", extra_deps=()):
    """Yield (route, full_path, router_level_dependency_names)."""
    for r in routes:
        if isinstance(r, APIRoute):
            yield r, prefix + r.path, set(extra_deps)
            continue
        ctx = getattr(r, "include_context", None)
        inner_router = getattr(r, "original_router", None) or getattr(r, "router", None)
        inner = getattr(inner_router, "routes", None) or getattr(r, "routes", None)
        if not inner:
            continue
        deps = set(extra_deps)
        sub_prefix = prefix
        if ctx is not None:
            sub_prefix = prefix + (ctx.prefix or "")
            deps |= {getattr(d.dependency, "__name__", "") for d in (ctx.dependencies or [])}
        deps |= {getattr(d.dependency, "__name__", "") for d in (getattr(inner_router, "dependencies", None) or [])}
        yield from all_routes(inner, sub_prefix, deps)


def main_():
    include_get = "--all" in sys.argv
    seen = set()
    rows = []
    for route, path, router_deps in all_routes(main.app.routes):
        methods = sorted(m for m in route.methods if m not in ("HEAD", "OPTIONS"))
        if not include_get and not any(m in ("POST", "PUT", "PATCH", "DELETE") for m in methods):
            continue
        key = (tuple(methods), path)
        if key in seen:
            continue
        seen.add(key)
        deps = dependency_names(route.dependant) | router_deps
        if deps & AUTH_DEPENDENCIES - {"organizer_write_guard"}:
            continue
        try:
            src = inspect.getsource(route.endpoint)
        except (OSError, TypeError):
            src = ""
        if any(h in src for h in SOURCE_HINTS):
            continue
        guard = " [organizer_write_guard only]" if "organizer_write_guard" in deps else ""
        rows.append((path + guard, ",".join(methods), f"{route.endpoint.__module__}.{route.endpoint.__name__}"))
    for path, methods, where in sorted(rows):
        print(f"{methods:<14} {path:<70} {where}")
    print(f"\n{len(rows)} routes without an auth dependency")


if __name__ == "__main__":
    main_()
