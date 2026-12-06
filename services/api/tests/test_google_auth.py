"""Unit tests for Google ID-token verification (no network: a local RSA key stands in for Google's).

Run from services/api:  python -m pytest tests/test_google_auth.py -q
"""
import sys
import time
from pathlib import Path

import jwt
import pytest
from cryptography.hazmat.primitives.asymmetric import rsa

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from routes import google_auth_routes as ga  # noqa: E402

CLIENT_ID = "1234-test.apps.googleusercontent.com"
KEY = rsa.generate_private_key(public_exponent=65537, key_size=2048)
OTHER_KEY = rsa.generate_private_key(public_exponent=65537, key_size=2048)


class _Signing:
    def __init__(self, key):
        self.key = key


class _FakeJWKS:
    def get_signing_key_from_jwt(self, token):
        return _Signing(KEY.public_key())


@pytest.fixture(autouse=True)
def fake_google_keys(monkeypatch):
    monkeypatch.setattr(ga, "_jwks_client", _FakeJWKS())


def token(key=KEY, **overrides):
    now = int(time.time())
    claims = {"iss": "https://accounts.google.com", "aud": CLIENT_ID, "sub": "1098765", "email": "Asha@Example.com",
              "email_verified": True, "name": "Asha Reddy", "iat": now, "exp": now + 3600}
    claims.update(overrides)
    claims = {k: v for k, v in claims.items() if v is not None}
    return jwt.encode(claims, key, algorithm="RS256", headers={"kid": "test"})


def test_valid_token():
    claims = ga.verify_google_id_token(token(), CLIENT_ID)
    assert claims["sub"] == "1098765" and claims["email"] == "Asha@Example.com"


@pytest.mark.parametrize("bad", [
    {"aud": "someone-elses-client.apps.googleusercontent.com"},
    {"iss": "https://evil.example.com"},
    {"email_verified": False},
    {"email": None},
    {"exp": int(time.time()) - 600, "iat": int(time.time()) - 4000},
])
def test_rejected_claims(bad):
    with pytest.raises(ValueError):
        ga.verify_google_id_token(token(**bad), CLIENT_ID)


def test_wrong_signature():
    with pytest.raises(ValueError):
        ga.verify_google_id_token(token(key=OTHER_KEY), CLIENT_ID)


def test_garbage():
    with pytest.raises(ValueError):
        ga.verify_google_id_token("not-a-jwt", CLIENT_ID)
