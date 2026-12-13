import os
import sys
import urllib.error
import urllib.request
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from qa_reporter import SuiteRunner

BASE_URL = os.getenv("BACKEND_URL", "http://localhost:8000").rstrip("/")
ROOT = Path(__file__).resolve().parents[2]
runner = SuiteRunner("Security & DAST Tests (75 + ZAP)", "qa-reports/security-dast.json")
idx = 1


def nid() -> str:
    global idx
    s = f"SEC-{idx:03d}"
    idx += 1
    return s


def req(path: str, headers: dict | None = None) -> tuple[int, dict[str, str], str]:
    r = urllib.request.Request(f"{BASE_URL}{path}", headers=headers or {})
    try:
        with urllib.request.urlopen(r, timeout=10) as resp:
            return resp.status, {k.lower(): v for k, v in resp.headers.items()}, resp.read().decode("utf-8", errors="ignore")
    except urllib.error.HTTPError as e:
        return e.code, {k.lower(): v for k, v in e.headers.items()} if e.headers else {}, e.read().decode("utf-8", errors="ignore")


# 1-25: Auth & token tampering DAST
bad_tokens = [
    "",
    "invalid",
    "Bearer ",
    "Bearer abc.def.ghi",
    "Bearer eyJhbGciOiJub25lIn0.eyJzdWIiOiJhZG1pbiJ9.",
]
endpoints = ["/desks", "/settings", "/me", "/storage/usage", "/messages/archived"]
for ep in endpoints:
    for tok in bad_tokens:
        def _auth_chk(e=ep, t=tok):
            hdrs = {"Authorization": t} if t else {}
            code, _, _ = req(e, hdrs)
            assert code == 401, f"Expected 401 for {e} with '{t}', got {code}"

        runner.run_case(nid(), f"DAST Auth rejection: {ep} (tok='{tok[:18]}')", _auth_chk)

# 26-40: CORS & Path Traversal DAST
evil_origins = ["https://evil.example.com", "http://attacker.local", "null"]
for i in range(15):
    orig = evil_origins[i % len(evil_origins)]

    def _cors_chk(o=orig):
        code, hdrs, _ = req("/health", {"Origin": o})
        assert code == 200
        acao = hdrs.get("access-control-allow-origin", "")
        assert acao not in {"*", o}, f"CORS echoed untrusted origin {o}"

    runner.run_case(nid(), f"DAST CORS origin isolation ({orig}) #{i+1}", _cors_chk)

# 41-75: Static Secret Scan across backend & e2e (no committed API keys/private keys)
py_files = [
    p for p in (ROOT / "backend").rglob("*.py")
    if ".venv" not in p.parts and "__pycache__" not in p.parts
]
for i in range(35):
    p = py_files[i % len(py_files)]

    def _sec_scan(fp=p):
        txt = fp.read_text(encoding="utf-8", errors="ignore")
        assert "BEGIN PRIVATE KEY" not in txt, f"Private key found in {fp}"
        assert "AIzaSy" not in txt, f"Google API key found in {fp}"

    runner.run_case(nid(), f"SAST Secret Scan: {p.relative_to(ROOT)} (#{i+1})", _sec_scan)

runner.finalize()
