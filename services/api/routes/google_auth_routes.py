"""
"Continue with Google" sign-in.

The browser gets an ID token from Google Identity Services (a JWT signed by Google) and posts it here.
We verify the signature against Google's published keys, check it was issued for OUR client ID and that
Google has verified the email, then:

  * an account with that email exists  -> sign it in (and link the Google account to it)
  * no account yet                      -> create a builder (student) account, already email-verified

Hiring teams and organizers still sign up with the form (they need a company / institution name); once
their account exists they can use "Continue with Google" with the same email.

Env: GOOGLE_CLIENT_ID  (OAuth 2.0 "Web application" client from Google Cloud Console)
"""
from __future__ import annotations

import asyncio
import logging
import os
import uuid
from datetime import datetime, timezone

import jwt
from fastapi import APIRouter, Body, HTTPException, Request

logger = logging.getLogger("google_auth")

router = APIRouter(tags=["Auth"])

GOOGLE_CERTS_URL = "https://www.googleapis.com/oauth2/v3/certs"
GOOGLE_ISSUERS = ("accounts.google.com", "https://accounts.google.com")
_jwks_client = None


def _client_id() -> str:
    return (os.getenv("GOOGLE_CLIENT_ID") or "").strip()


def _jwks():
    global _jwks_client
    if _jwks_client is None:
        _jwks_client = jwt.PyJWKClient(GOOGLE_CERTS_URL, cache_keys=True, lifespan=3600)
    return _jwks_client


def verify_google_id_token(token: str, client_id: str) -> dict:
    """Returns the token's claims, or raises ValueError with a reason. Blocking (fetches keys): run in a thread."""
    try:
        key = _jwks().get_signing_key_from_jwt(token).key
        claims = jwt.decode(token, key, algorithms=["RS256"], audience=client_id, leeway=30,
                            options={"require": ["exp", "iat", "aud", "iss", "sub"]})
    except jwt.PyJWTError as e:
        raise ValueError(f"invalid Google token: {e}")
    if claims.get("iss") not in GOOGLE_ISSUERS:
        raise ValueError("token not issued by Google")
    if not claims.get("email") or claims.get("email_verified") not in (True, "true"):
        raise ValueError("Google account email is not verified")
    return claims


# Tests replace this to avoid calling Google
_verify = verify_google_id_token


@router.get("/api/auth/google/config")
async def google_config():
    """The web app asks whether Google sign-in is switched on (and which client ID to use)."""
    cid = _client_id()
    return {"enabled": bool(cid), "client_id": cid or None}


@router.post("/api/auth/google")
async def google_login(request: Request, data: dict = Body(...)):
    from main import check_rate_limit, issue_login_response, log_admin_action, users_col

    check_rate_limit(request, "login", "auth")
    client_id = _client_id()
    if not client_id:
        raise HTTPException(status_code=503, detail="Google sign-in isn't set up yet. Use email and password.")
    credential = str(data.get("credential") or "").strip()
    if not credential or len(credential) > 4096:
        raise HTTPException(status_code=400, detail="Missing Google credential")
    try:
        claims = await asyncio.to_thread(_verify, credential, client_id)
    except ValueError as e:
        logger.warning(f"Google sign-in rejected: {e}")
        raise HTTPException(status_code=401, detail="Google sign-in failed. Please try again.")
    except Exception:
        logger.exception("Google key fetch failed")
        raise HTTPException(status_code=503, detail="Couldn't reach Google. Please try again in a minute.")

    email = str(claims["email"]).strip().lower()
    sub = str(claims["sub"])
    now = datetime.now(timezone.utc).isoformat()

    user = await users_col.find_one({"google_sub": sub})
    if not user:
        user = await users_col.find_one({"email": email})
    if user:
        if user.get("google_sub") and user["google_sub"] != sub:
            raise HTTPException(status_code=409, detail="This email is linked to a different Google account.")
        sets = {"google_sub": sub, "email_verified": True}
        if not user.get("google_linked_at"):
            sets["google_linked_at"] = now
        if not user.get("avatar_url") and claims.get("picture"):
            sets["avatar_url"] = claims["picture"]
        await users_col.update_one({"_id": user["_id"]}, {"$set": sets})
        user.update(sets)
        if user.get("status") in ("suspended", "banned", "disabled"):
            raise HTTPException(status_code=403, detail="This account is suspended. Contact support@studlyf.com.")
        return await issue_login_response(user, user["email"])

    # New builder account. Google has already verified the email, so no verification mail is needed.
    user_doc = {
        "user_id": str(uuid.uuid4()),
        "email": email,
        "full_name": (claims.get("name") or email.split("@")[0])[:120],
        "role": "student",
        "college_name": None,
        "graduation_year": None,
        "created_at": now,
        "email_verified": True,
        "google_sub": sub,
        "google_linked_at": now,
        "avatar_url": claims.get("picture"),
        "signup_method": "google",
    }
    try:
        await users_col.insert_one(dict(user_doc))
    except Exception:
        # Lost a race with another sign-in for the same email: sign in whatever got created
        existing = await users_col.find_one({"email": email})
        if not existing:
            raise
        return await issue_login_response(existing, email)
    try:
        await log_admin_action(email, "USER_SIGNUP", "New user created with Google sign-in (role: student)")
    except Exception:
        pass
    created = await users_col.find_one({"user_id": user_doc["user_id"]})
    return await issue_login_response(created, email)
