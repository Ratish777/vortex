#!/usr/bin/env python3
"""
Non-destructive, detection-only DAST scanner for REST APIs.
Tests authentication, authorization/IDOR, security headers, CORS, injection handling,
rate limiting, and API docs exposure.
"""

from __future__ import annotations

import argparse
import json
import os
import time
import urllib.error
import urllib.request
from pathlib import Path
from typing import Any


def http_req(url: str, method: str = "GET", headers: dict[str, str] | None = None, body: bytes | None = None) -> tuple[int, dict[str, str], str]:
    req = urllib.request.Request(url, data=body, headers=headers or {}, method=method)
    try:
        with urllib.request.urlopen(req, timeout=15) as resp:
            hdrs = {k.lower(): v for k, v in resp.headers.items()}
            return resp.status, hdrs, resp.read().decode("utf-8", errors="ignore")
    except urllib.error.HTTPError as err:
        hdrs = {k.lower(): v for k, v in err.headers.items()} if err.headers else {}
        text = err.read().decode("utf-8", errors="ignore") if err.fp else str(err)
        return err.code, hdrs, text
    except Exception as exc:
        return 0, {}, str(exc)


def firebase_sign_in(api_key: str, email: str, password: str) -> str | None:
    if not (api_key and email and password):
        return None
    url = f"https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key={api_key}"
    payload = json.dumps({"email": email, "password": password, "returnSecureToken": True}).encode("utf-8")
    code, _, text = http_req(url, method="POST", headers={"Content-Type": "application/json"}, body=payload)
    if code == 200:
        return json.loads(text).get("idToken")
    return None


def load_dotenv_file(path: Path) -> dict[str, str]:
    env: dict[str, str] = {}
    if not path.exists():
        return env
    for line in path.read_text(encoding="utf-8", errors="ignore").splitlines():
        line = line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        k, v = line.split("=", 1)
        env[k.strip()] = v.strip().strip('"').strip("'")
    return env


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--base-url", default="http://localhost:8000")
    parser.add_argument("--out", default="Vulnerability Test Results/dast-results.json")
    args = parser.parse_args()

    base = args.base_url.rstrip("/")
    e2e_env = load_dotenv_file(Path("e2e/.env"))

    checks: list[dict[str, Any]] = []

    # 1. Health & Security Headers
    code, hdrs, body = http_req(f"{base}/health")
    required_sec_headers = [
        "x-content-type-options",
        "x-frame-options",
        "strict-transport-security",
        "content-security-policy",
        "referrer-policy",
    ]
    missing_hdrs = [h for h in required_sec_headers if h not in hdrs]
    checks.append({
        "category": "API Security",
        "check": "Health & Security Headers",
        "endpoint": "/health",
        "status_code": code,
        "passed": code == 200 and len(missing_hdrs) == 0,
        "details": f"Missing security headers: {', '.join(missing_hdrs)}" if missing_hdrs else "All security headers present",
        "missing_headers": missing_hdrs,
    })

    # 2. CORS Origin Reflection
    _, cors_hdrs, _ = http_req(f"{base}/health", headers={"Origin": "https://evil.example.com"})
    acao = cors_hdrs.get("access-control-allow-origin", "")
    checks.append({
        "category": "API Security",
        "check": "CORS Untrusted Origin Check",
        "endpoint": "/health",
        "status_code": 200,
        "passed": acao not in {"*", "https://evil.example.com"},
        "details": f"Access-Control-Allow-Origin='{acao or '(not echoed)'}'",
    })

    # 3. Swagger / OpenAPI Public Exposure
    docs_code, _, _ = http_req(f"{base}/docs")
    openapi_code, _, _ = http_req(f"{base}/openapi.json")
    checks.append({
        "category": "API Security",
        "check": "OpenAPI / Swagger Docs Exposure",
        "endpoint": "/docs, /openapi.json",
        "status_code": docs_code,
        "passed": docs_code != 200 and openapi_code != 200,
        "details": f"/docs={docs_code}, /openapi.json={openapi_code} (publicly accessible without auth)",
    })

    # 4. Authentication checks (missing, malformed, tampered JWT)
    for ep in ["/desks", "/settings", "/me", "/storage/usage"]:
        c_missing, _, _ = http_req(f"{base}{ep}")
        c_bad, _, _ = http_req(f"{base}{ep}", headers={"Authorization": "Bearer invalid.jwt.token"})
        checks.append({
            "category": "Authentication",
            "check": f"Unauthenticated / Invalid Token Rejected ({ep})",
            "endpoint": ep,
            "status_code": c_missing,
            "passed": c_missing == 401 and c_bad == 401,
            "details": f"no_token={c_missing}, invalid_token={c_bad}",
        })

    # 5. Rate limiting check (30 rapid requests to /desks without auth)
    rate_codes = []
    rate_hdrs: dict[str, str] = {}
    for _ in range(30):
        rc, rh, _ = http_req(f"{base}/desks")
        rate_codes.append(rc)
        rate_hdrs = rh
    has_429 = 429 in rate_codes
    has_rl_hdr = any(k.startswith("x-ratelimit") or k == "retry-after" for k in rate_hdrs)
    checks.append({
        "category": "Rate Limiting",
        "check": "HTTP Endpoint Throttling (30 rapid requests)",
        "endpoint": "/desks",
        "status_code": rate_codes[-1],
        "passed": has_429 or has_rl_hdr,
        "details": f"429_triggered={has_429}, rate_limit_headers={has_rl_hdr}, codes_sample={set(rate_codes)}",
    })

    # 6. Authenticated non-destructive checks (Regex injection probe, Path traversal, IDOR)
    api_key = os.getenv("FIREBASE_API_KEY") or e2e_env.get("FIREBASE_API_KEY", "")
    token_a = firebase_sign_in(
        api_key,
        os.getenv("TEST_USER_A_EMAIL") or e2e_env.get("TEST_USER_A_EMAIL", ""),
        os.getenv("TEST_USER_A_PASSWORD") or e2e_env.get("TEST_USER_A_PASSWORD", ""),
    )
    token_b = firebase_sign_in(
        api_key,
        os.getenv("TEST_USER_B_EMAIL") or e2e_env.get("TEST_USER_B_EMAIL", ""),
        os.getenv("TEST_USER_B_PASSWORD") or e2e_env.get("TEST_USER_B_PASSWORD", ""),
    )

    if token_a:
        # Unescaped regex probe (non-destructive GET)
        c_rx, _, b_rx = http_req(
            f"{base}/desks?q=%5Binvalid_regex",
            headers={"Authorization": f"Bearer {token_a}"},
        )
        checks.append({
            "category": "Injection Detection",
            "check": "Unescaped Regex Search Probe (GET /desks?q=[invalid_regex)",
            "endpoint": "/desks",
            "status_code": c_rx,
            "passed": c_rx in {200, 400, 422},
            "details": f"status={c_rx}, body={b_rx[:160]}",
        })

        # Path traversal probe on source page endpoint
        c_pt, _, b_pt = http_req(
            f"{base}/sources/..%2F..%2Fetc%2Fpasswd/page/1",
            headers={"Authorization": f"Bearer {token_a}"},
        )
        checks.append({
            "category": "Injection Detection",
            "check": "Path Traversal Probe on Source ID",
            "endpoint": "/sources/{source_id}/page/1",
            "status_code": c_pt,
            "passed": c_pt in {400, 404, 422},
            "details": f"status={c_pt}, body={b_pt[:120]}",
        })

        # IDOR check (non-destructive read of User A's desk if User A has one, or list check)
        if token_b:
            c_list, _, b_list = http_req(f"{base}/desks", headers={"Authorization": f"Bearer {token_a}"})
            desks = json.loads(b_list) if c_list == 200 else []
            if desks:
                desk_id = desks[0]["id"]
                c_idor, _, _ = http_req(
                    f"{base}/desks/{desk_id}",
                    headers={"Authorization": f"Bearer {token_b}"},
                )
                checks.append({
                    "category": "IDOR / Authorization",
                    "check": "Cross-user Desk Access (User B -> User A Desk)",
                    "endpoint": f"/desks/{desk_id}",
                    "status_code": c_idor,
                    "passed": c_idor in {403, 404},
                    "details": f"User B GET User A desk returned {c_idor}",
                })

    out_path = Path(args.out)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text(json.dumps({"base_url": base, "timestamp": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()), "checks": checks}, indent=2), encoding="utf-8")
    print(f"Wrote {out_path} ({len(checks)} checks)")
    for c in checks:
        print(f"  [{'PASS' if c['passed'] else 'FINDING'}] {c['category']} - {c['check']}: {c['details']}")


if __name__ == "__main__":
    main()
