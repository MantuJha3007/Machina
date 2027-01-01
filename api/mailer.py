"""Email delivery helper supporting Gmail REST API (OAuth2 refresh token) and console dev mode.

Uses only Python stdlib so no extra mail SDK dependency is required.
Set LWD_MAIL_MODE=gmail plus GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET,
GOOGLE_REFRESH_TOKEN, and GMAIL_SENDER for live Gmail API sending.
"""
import base64
import json
import os
import urllib.error
import urllib.parse
import urllib.request
from email.message import EmailMessage

TOKEN_URL = "https://oauth2.googleapis.com/token"
GMAIL_SEND_URL = "https://gmail.googleapis.com/gmail/v1/users/me/messages/send"


class MailError(RuntimeError):
    """Raised when an email cannot be delivered."""


def mail_mode() -> str:
    mode = os.environ.get("LWD_MAIL_MODE", "console").strip().lower()
    return mode if mode in ("console", "gmail") else "console"


def _gmail_access_token() -> str:
    cid = os.environ.get("GOOGLE_CLIENT_ID", "").strip()
    secret = os.environ.get("GOOGLE_CLIENT_SECRET", "").strip()
    refresh = os.environ.get("GOOGLE_REFRESH_TOKEN", "").strip()
    if not (cid and secret and refresh):
        raise MailError(
            "Gmail API is not configured: set GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, "
            "and GOOGLE_REFRESH_TOKEN"
        )
    data = urllib.parse.urlencode({
        "client_id": cid,
        "client_secret": secret,
        "refresh_token": refresh,
        "grant_type": "refresh_token",
    }).encode()
    req = urllib.request.Request(TOKEN_URL, data=data, method="POST")
    req.add_header("Content-Type", "application/x-www-form-urlencoded")
    try:
        with urllib.request.urlopen(req, timeout=15) as resp:
            payload = json.loads(resp.read().decode())
    except (urllib.error.URLError, json.JSONDecodeError) as exc:
        raise MailError(f"Failed to obtain Gmail OAuth access token: {exc}") from exc
    token = payload.get("access_token")
    if not token:
        raise MailError("Gmail OAuth response did not include an access_token")
    return token


def send_email(to_email: str, subject: str, body: str) -> str:
    """Deliver an email via console log (dev) or Gmail REST API. Returns the active mode."""
    mode = mail_mode()
    if mode == "console":
        print(
            f"\n[LWD MAIL CONSOLE]\nTo: {to_email}\nSubject: {subject}\n{body}\n",
            flush=True,
        )
        return "console"

    sender = os.environ.get("GMAIL_SENDER", "").strip()
    if not sender:
        raise MailError("Gmail API is not configured: set GMAIL_SENDER")

    msg = EmailMessage()
    msg["To"] = to_email
    msg["From"] = sender
    msg["Subject"] = subject
    msg.set_content(body)
    raw = base64.urlsafe_b64encode(msg.as_bytes()).decode("ascii")

    token = _gmail_access_token()
    req = urllib.request.Request(
        GMAIL_SEND_URL,
        data=json.dumps({"raw": raw}).encode(),
        method="POST",
    )
    req.add_header("Authorization", f"Bearer {token}")
    req.add_header("Content-Type", "application/json")
    try:
        with urllib.request.urlopen(req, timeout=15) as resp:
            if resp.status not in (200, 202):
                raise MailError(f"Gmail API returned HTTP {resp.status}")
    except urllib.error.URLError as exc:
        raise MailError(f"Failed to send email via Gmail API: {exc}") from exc
    return "gmail"
