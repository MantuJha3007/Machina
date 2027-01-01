"""Session-cookie authentication with scrypt password hashing and hashed email OTP tokens."""
import hashlib
import hmac
import os
import re
import secrets
import time
import urllib.error
import urllib.parse
import urllib.request
import json

from fastapi import APIRouter, HTTPException, Request, Response
from fastapi.responses import RedirectResponse
from pydantic import BaseModel, ConfigDict, Field

from . import mailer, store

SESSION_COOKIE = "lwd_session"
OAUTH_STATE_COOKIE = "lwd_oauth_state"
GOOGLE_AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth"
GOOGLE_TOKEN_URL = "https://oauth2.googleapis.com/token"
GOOGLE_USERINFO_URL = "https://openidconnect.googleapis.com/v1/userinfo"
OTP_TTL_S = 15 * 60
RESEND_COOLDOWN_S = 30
MAX_OTP_ATTEMPTS = 5
EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")

router = APIRouter(prefix="/api/auth", tags=["auth"])


def _session_ttl_s() -> int:
    try:
        days = int(os.environ.get("LWD_SESSION_DAYS", "7"))
    except ValueError:
        days = 7
    return max(1, days) * 24 * 3600


def _cookie_secure() -> bool:
    return os.environ.get("LWD_COOKIE_SECURE", "0") == "1"


def google_oauth_enabled() -> bool:
    return bool(
        os.environ.get("GOOGLE_CLIENT_ID", "").strip()
        and os.environ.get("GOOGLE_CLIENT_SECRET", "").strip()
    )


def _google_redirect_uri() -> str:
    return os.environ.get(
        "GOOGLE_REDIRECT_URI",
        f"http://127.0.0.1:{os.environ.get('LWD_PORT', '8000')}/api/auth/google/callback",
    ).strip()


def _exchange_google_code(code: str) -> str:
    data = urllib.parse.urlencode({
        "code": code,
        "client_id": os.environ.get("GOOGLE_CLIENT_ID", "").strip(),
        "client_secret": os.environ.get("GOOGLE_CLIENT_SECRET", "").strip(),
        "redirect_uri": _google_redirect_uri(),
        "grant_type": "authorization_code",
    }).encode()
    req = urllib.request.Request(GOOGLE_TOKEN_URL, data=data, method="POST")
    req.add_header("Content-Type", "application/x-www-form-urlencoded")
    try:
        with urllib.request.urlopen(req, timeout=15) as resp:
            payload = json.loads(resp.read().decode())
    except (urllib.error.URLError, json.JSONDecodeError) as exc:
        raise RuntimeError(f"Token exchange failed: {exc}") from exc
    token = payload.get("access_token")
    if not token:
        raise RuntimeError("Google token response did not include access_token")
    return token


def _fetch_google_userinfo(access_token: str) -> dict:
    req = urllib.request.Request(GOOGLE_USERINFO_URL, method="GET")
    req.add_header("Authorization", f"Bearer {access_token}")
    try:
        with urllib.request.urlopen(req, timeout=15) as resp:
            return json.loads(resp.read().decode())
    except (urllib.error.URLError, json.JSONDecodeError) as exc:
        raise RuntimeError(f"Userinfo request failed: {exc}") from exc


def _login_error_redirect(message: str) -> RedirectResponse:
    q = urllib.parse.urlencode({"error": message})
    return RedirectResponse(url=f"/login/?{q}", status_code=302)


def _normalize_email(email: str) -> str:
    clean = email.strip().lower()
    if not EMAIL_RE.match(clean) or len(clean) > 254:
        raise HTTPException(422, "Enter a valid email address")
    return clean


def _hash_password(password: str) -> str:
    salt = secrets.token_bytes(16)
    dk = hashlib.scrypt(password.encode("utf-8"), salt=salt, n=2**14, r=8, p=1)
    return f"scrypt${salt.hex()}${dk.hex()}"


def _verify_password(password: str, stored: str) -> bool:
    try:
        algo, salt_hex, dk_hex = stored.split("$", 2)
        if algo != "scrypt":
            return False
        salt = bytes.fromhex(salt_hex)
        expected = bytes.fromhex(dk_hex)
        actual = hashlib.scrypt(password.encode("utf-8"), salt=salt, n=2**14, r=8, p=1)
        return hmac.compare_digest(actual, expected)
    except (ValueError, TypeError):
        return False


def _sha256(value: str) -> str:
    return hashlib.sha256(value.encode("utf-8")).hexdigest()


def _public_user(row) -> dict:
    return {
        "id": row["id"],
        "email": row["email"],
        "name": row["name"],
        "is_verified": bool(row["is_verified"]),
    }


def _issue_otp(user_id: int, email: str, kind: str, enforce_cooldown: bool = True) -> str:
    now = time.time()
    with store.db() as con:
        if enforce_cooldown:
            last = con.execute(
                "SELECT created FROM auth_tokens WHERE user_id=? AND kind=? ORDER BY id DESC LIMIT 1",
                (user_id, kind),
            ).fetchone()
            if last and now - last["created"] < RESEND_COOLDOWN_S:
                wait = int(RESEND_COOLDOWN_S - (now - last["created"])) + 1
                raise HTTPException(429, f"Please wait {wait}s before requesting another code")
        con.execute("UPDATE auth_tokens SET used=1 WHERE user_id=? AND kind=? AND used=0", (user_id, kind))
        code = f"{secrets.randbelow(1_000_000):06d}"
        con.execute(
            "INSERT INTO auth_tokens(user_id, token_hash, kind, expires_at, used, attempts, created) "
            "VALUES(?, ?, ?, ?, 0, 0, ?)",
            (user_id, _sha256(code), kind, now + OTP_TTL_S, now),
        )
    if kind == "verify":
        subject = "Machina — Verify your email"
        body = (
            f"Your email verification code is: {code}\n\n"
            "This code expires in 15 minutes. If you did not request this, ignore this message."
        )
    else:
        subject = "Machina — Password reset code"
        body = (
            f"Your password reset code is: {code}\n\n"
            "This code expires in 15 minutes. If you did not request this, ignore this message."
        )
    try:
        return mailer.send_email(email, subject, body)
    except mailer.MailError as exc:
        raise HTTPException(502, str(exc)) from exc


def _consume_otp(user_id: int, kind: str, code: str) -> None:
    clean = code.strip()
    if not clean.isdigit() or len(clean) != 6:
        raise HTTPException(422, "Enter the 6-digit verification code")
    now = time.time()
    with store.db() as con:
        row = con.execute(
            "SELECT * FROM auth_tokens WHERE user_id=? AND kind=? AND used=0 ORDER BY id DESC LIMIT 1",
            (user_id, kind),
        ).fetchone()
        if not row:
            raise HTTPException(400, "No active code found; please request a new one")
        if row["expires_at"] < now:
            con.execute("UPDATE auth_tokens SET used=1 WHERE id=?", (row["id"],))
            raise HTTPException(400, "Code expired; please request a new one")
        if row["attempts"] >= MAX_OTP_ATTEMPTS:
            con.execute("UPDATE auth_tokens SET used=1 WHERE id=?", (row["id"],))
            raise HTTPException(429, "Too many wrong attempts; please request a new code")
        if not hmac.compare_digest(_sha256(clean), row["token_hash"]):
            con.execute("UPDATE auth_tokens SET attempts=attempts+1 WHERE id=?", (row["id"],))
            raise HTTPException(400, "Incorrect code")
        con.execute("UPDATE auth_tokens SET used=1 WHERE id=?", (row["id"],))


def _create_session(response: Response, user_id: int) -> None:
    raw = secrets.token_urlsafe(32)
    now = time.time()
    ttl = _session_ttl_s()
    with store.db() as con:
        con.execute(
            "INSERT INTO sessions(user_id, token_hash, expires_at, created) VALUES(?, ?, ?, ?)",
            (user_id, _sha256(raw), now + ttl, now),
        )
    response.set_cookie(
        key=SESSION_COOKIE,
        value=raw,
        max_age=ttl,
        httponly=True,
        samesite="lax",
        secure=_cookie_secure(),
        path="/",
    )


def current_user(request: Request) -> dict:
    raw = request.cookies.get(SESSION_COOKIE)
    if not raw:
        raise HTTPException(401, "Authentication required")
    now = time.time()
    with store.db() as con:
        row = con.execute(
            "SELECT u.* FROM sessions s JOIN users u ON u.id=s.user_id "
            "WHERE s.token_hash=? AND s.expires_at>?",
            (_sha256(raw), now),
        ).fetchone()
    if not row:
        raise HTTPException(401, "Session expired or invalid")
    return _public_user(row)


class RegisterIn(BaseModel):
    model_config = ConfigDict(extra="forbid")
    name: str = Field(min_length=1, max_length=80)
    email: str = Field(min_length=3, max_length=254)
    password: str = Field(min_length=8, max_length=128)


class VerifyEmailIn(BaseModel):
    model_config = ConfigDict(extra="forbid")
    email: str = Field(min_length=3, max_length=254)
    code: str = Field(min_length=6, max_length=6)


class ResendIn(BaseModel):
    model_config = ConfigDict(extra="forbid")
    email: str = Field(min_length=3, max_length=254)
    kind: str = Field(pattern="^(verify|reset)$")


class LoginIn(BaseModel):
    model_config = ConfigDict(extra="forbid")
    email: str = Field(min_length=3, max_length=254)
    password: str = Field(min_length=1, max_length=128)


class ForgotIn(BaseModel):
    model_config = ConfigDict(extra="forbid")
    email: str = Field(min_length=3, max_length=254)


class ResetIn(BaseModel):
    model_config = ConfigDict(extra="forbid")
    email: str = Field(min_length=3, max_length=254)
    code: str = Field(min_length=6, max_length=6)
    new_password: str = Field(min_length=8, max_length=128)


@router.post("/register", status_code=201)
def register(body: RegisterIn):
    email = _normalize_email(body.email)
    name = body.name.strip()
    if not name:
        raise HTTPException(422, "Name is required")
    pw_hash = _hash_password(body.password)
    with store.db() as con:
        existing = con.execute("SELECT * FROM users WHERE email=?", (email,)).fetchone()
        if existing and existing["is_verified"]:
            raise HTTPException(409, "An account with this email already exists")
        if existing:
            user_id = existing["id"]
            con.execute(
                "UPDATE users SET name=?, password_hash=? WHERE id=?",
                (name, pw_hash, user_id),
            )
        else:
            cur = con.execute(
                "INSERT INTO users(email, name, password_hash, is_verified, created) VALUES(?, ?, ?, 0, ?)",
                (email, name, pw_hash, time.time()),
            )
            user_id = cur.lastrowid
    mode = _issue_otp(user_id, email, "verify", enforce_cooldown=bool(existing))
    msg = (
        "Verification code printed to server console (dev mode)."
        if mode == "console"
        else "Verification code sent to your email."
    )
    return {"ok": True, "email": email, "mail_mode": mode, "message": msg}


@router.post("/verify-email")
def verify_email(body: VerifyEmailIn, response: Response):
    email = _normalize_email(body.email)
    with store.db() as con:
        user = con.execute("SELECT * FROM users WHERE email=?", (email,)).fetchone()
    if not user:
        raise HTTPException(400, "Invalid email or code")
    _consume_otp(user["id"], "verify", body.code)
    with store.db() as con:
        con.execute("UPDATE users SET is_verified=1 WHERE id=?", (user["id"],))
        updated = con.execute("SELECT * FROM users WHERE id=?", (user["id"],)).fetchone()
    _create_session(response, user["id"])
    return {"ok": True, "user": _public_user(updated)}


@router.post("/resend-code")
def resend_code(body: ResendIn):
    email = _normalize_email(body.email)
    with store.db() as con:
        user = con.execute("SELECT * FROM users WHERE email=?", (email,)).fetchone()
    mode = mailer.mail_mode()
    if user:
        if body.kind == "verify" and user["is_verified"]:
            return {"ok": True, "mail_mode": mode, "message": "Email is already verified."}
        mode = _issue_otp(user["id"], email, body.kind)
    return {
        "ok": True,
        "mail_mode": mode,
        "message": (
            "If an account exists, a new code has been printed to the server console."
            if mode == "console"
            else "If an account exists, a new code has been sent."
        ),
    }


@router.post("/login")
def login(body: LoginIn, response: Response):
    email = _normalize_email(body.email)
    with store.db() as con:
        user = con.execute("SELECT * FROM users WHERE email=?", (email,)).fetchone()
    if not user or not _verify_password(body.password, user["password_hash"]):
        raise HTTPException(401, "Invalid email or password")
    if not user["is_verified"]:
        raise HTTPException(403, "Please verify your email before signing in")
    _create_session(response, user["id"])
    return {"ok": True, "user": _public_user(user)}


@router.post("/logout")
def logout(request: Request, response: Response):
    raw = request.cookies.get(SESSION_COOKIE)
    if raw:
        with store.db() as con:
            con.execute("DELETE FROM sessions WHERE token_hash=?", (_sha256(raw),))
    response.delete_cookie(SESSION_COOKIE, path="/")
    return {"ok": True}


@router.get("/me")
def me(request: Request):
    return {"user": current_user(request)}


@router.post("/forgot-password")
def forgot_password(body: ForgotIn):
    email = _normalize_email(body.email)
    with store.db() as con:
        user = con.execute("SELECT * FROM users WHERE email=?", (email,)).fetchone()
    mode = mailer.mail_mode()
    if user:
        mode = _issue_otp(user["id"], email, "reset")
    return {
        "ok": True,
        "mail_mode": mode,
        "message": (
            "If an account exists, a reset code has been printed to the server console."
            if mode == "console"
            else "If an account exists, a reset code has been sent."
        ),
    }


@router.post("/reset-password")
def reset_password(body: ResetIn):
    email = _normalize_email(body.email)
    with store.db() as con:
        user = con.execute("SELECT * FROM users WHERE email=?", (email,)).fetchone()
    if not user:
        raise HTTPException(400, "Invalid email or code")
    _consume_otp(user["id"], "reset", body.code)
    pw_hash = _hash_password(body.new_password)
    with store.db() as con:
        con.execute("UPDATE users SET password_hash=?, is_verified=1 WHERE id=?", (pw_hash, user["id"]))
        con.execute("DELETE FROM sessions WHERE user_id=?", (user["id"],))
    return {"ok": True, "message": "Password updated. You can now sign in."}


@router.get("/google/start")
def google_start():
    if not google_oauth_enabled():
        raise HTTPException(
            503,
            "Google sign-in is not configured: set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET",
        )
    state = secrets.token_urlsafe(32)
    params = urllib.parse.urlencode({
        "client_id": os.environ.get("GOOGLE_CLIENT_ID", "").strip(),
        "redirect_uri": _google_redirect_uri(),
        "response_type": "code",
        "scope": "openid email profile",
        "state": state,
        "prompt": "select_account",
    })
    resp = RedirectResponse(url=f"{GOOGLE_AUTH_URL}?{params}", status_code=302)
    resp.set_cookie(
        key=OAUTH_STATE_COOKIE,
        value=state,
        max_age=600,
        httponly=True,
        samesite="lax",
        secure=_cookie_secure(),
        path="/api/auth/google",
    )
    return resp


@router.get("/google/callback")
def google_callback(
    request: Request,
    code: str | None = None,
    state: str | None = None,
    error: str | None = None,
):
    cookie_state = request.cookies.get(OAUTH_STATE_COOKIE)

    def _clear_and_error(msg: str) -> RedirectResponse:
        r = _login_error_redirect(msg)
        r.delete_cookie(OAUTH_STATE_COOKIE, path="/api/auth/google")
        return r

    if error:
        return _clear_and_error(f"Google sign-in cancelled or failed ({error})")
    if not google_oauth_enabled():
        return _clear_and_error("Google sign-in is not configured on the server")
    if not code or not state or not cookie_state or not hmac.compare_digest(state, cookie_state):
        return _clear_and_error("Invalid Google sign-in state; please try again")

    try:
        access_token = _exchange_google_code(code)
        info = _fetch_google_userinfo(access_token)
    except RuntimeError:
        return _clear_and_error("Could not complete Google sign-in; please try again")

    raw_email = info.get("email") or ""
    if not raw_email or not info.get("email_verified"):
        return _clear_and_error("Google account email is missing or not verified")
    try:
        email = _normalize_email(raw_email)
    except HTTPException:
        return _clear_and_error("Google returned an invalid email address")

    display_name = (info.get("name") or email.split("@", 1)[0]).strip()[:80] or "User"
    with store.db() as con:
        user = con.execute("SELECT * FROM users WHERE email=?", (email,)).fetchone()
        if user:
            user_id = user["id"]
            if not user["is_verified"]:
                con.execute("UPDATE users SET is_verified=1 WHERE id=?", (user_id,))
        else:
            pw_hash = _hash_password(secrets.token_urlsafe(32))
            cur = con.execute(
                "INSERT INTO users(email, name, password_hash, is_verified, created) VALUES(?, ?, ?, 1, ?)",
                (email, display_name, pw_hash, time.time()),
            )
            user_id = cur.lastrowid

    resp = RedirectResponse(url="/dashboard/", status_code=302)
    resp.delete_cookie(OAUTH_STATE_COOKIE, path="/api/auth/google")
    _create_session(resp, user_id)
    return resp
