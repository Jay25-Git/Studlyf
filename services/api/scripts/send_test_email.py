"""Send one test email with the SMTP settings in services/api/.env.

    .venv/Scripts/python scripts/send_test_email.py you@example.com

Prints whether the SMTP login and send worked. Never prints the password.
"""
from __future__ import annotations

import asyncio
import os
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from dotenv import load_dotenv  # noqa: E402

load_dotenv(Path(__file__).resolve().parents[1] / ".env", override=True)

from services.email_service import send_notification_email  # noqa: E402


def main():
    if len(sys.argv) != 2 or "@" not in sys.argv[1]:
        sys.exit("Usage: python scripts/send_test_email.py you@example.com")
    to = sys.argv[1]
    mode = os.getenv("EMAIL_MODE", "smtp")
    user = (os.getenv("SMTP_USER") or "").strip()
    has_pass = bool((os.getenv("SMTP_PASSWORD") or "").strip())
    print(f"EMAIL_MODE={mode}  SMTP_SERVER={os.getenv('SMTP_SERVER')}:{os.getenv('SMTP_PORT')}  SMTP_USER={user or '(empty)'}  SMTP_PASSWORD={'set' if has_pass else '(empty)'}")
    if mode.strip().lower() == "console":
        sys.exit("EMAIL_MODE is 'console', so nothing is sent. Set EMAIL_MODE=smtp in .env.")
    if not user or not has_pass:
        sys.exit("SMTP_USER and SMTP_PASSWORD must both be set in .env (use a Gmail App Password).")
    ok = asyncio.run(send_notification_email(
        to,
        "STUDLYF test email",
        "<p>This is a test email from your STUDLYF server.</p><p>If you can read this, verification emails will arrive too.</p>",
    ))
    print("SENT - check the inbox (and spam) of " + to if ok else "FAILED: see the [TELEMETRY FAILURE] line above for the reason")
    sys.exit(0 if ok else 1)


if __name__ == "__main__":
    main()
