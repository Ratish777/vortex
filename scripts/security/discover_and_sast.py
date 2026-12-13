#!/usr/bin/env python3
"""
Framework-agnostic Backend Discovery, API Inventory, SAST, Secret & Dependency Scanner.
Outputs JSON report to stdout or --out <path>.
"""

from __future__ import annotations

import argparse
import ast
import importlib
import json
import os
import re
import sys
import urllib.request
from pathlib import Path
from typing import Any


SECRET_PATTERNS = [
    ("Google/Firebase API Key", re.compile(r"AIza[0-9A-Za-z\-_]{35}")),
    ("Private Key Block", re.compile(r"-----BEGIN (?:RSA |EC |DSA |OPENSSH )?PRIVATE KEY-----")),
    ("OpenAI / OpenRouter Key", re.compile(r"sk-(?:or-v1-)?[A-Za-z0-9\-_]{20,}")),
    ("GitHub Token", re.compile(r"gh[pousr]_[A-Za-z0-9]{20,}")),
    ("Hardcoded Password Assignment", re.compile(r"""(?i)\b(?:password|passwd|secret_key|jwt_secret)\s*=\s*["'][^"']{4,}["']""")),
]

SAST_PATTERNS = [
    ("SAST-DESER", "High", "Unsafe Deserialization", re.compile(r"\b(pickle\.loads?|yaml\.load\s*\(|marshal\.loads?)\b")),
    ("SAST-CMD", "Critical", "Command Injection Risk", re.compile(r"\b(os\.system|subprocess\.(run|Popen|call)\s*\([^)]*shell\s*=\s*True|eval\(|exec\()\b")),
    ("SAST-SQL", "High", "Potential Raw SQL String Formatting", re.compile(r"""(?i)\b(execute|raw)\s*\(\s*f["']|\bSELECT\b.*\+.*\bFROM\b""")),
    ("SAST-REGEX", "Medium", "Unescaped Regex in MongoDB/Query ($regex)", re.compile(r"\$regex")),
    ("SAST-CORS-STAR", "Medium", "Wildcard CORS Configuration", re.compile(r"""allow_origins\s*=\s*\[\s*["']\*["']\s*\]|allow_methods\s*=\s*\[\s*["']\*["']\s*\]""")),
    ("SAST-DEBUG", "Medium", "Debug Mode Enabled", re.compile(r"""(?i)\bdebug\s*=\s*True\b""")),
    ("SAST-CRYPTO", "Medium", "Weak Hash Algorithm (MD5/SHA1)", re.compile(r"\bhashlib\.(md5|sha1)\b")),
    ("SAST-ERR-LEAK", "Low", "Exception Details Returned to Client", re.compile(r"""detail\s*=\s*f?["'][^"']*\{(?:exc|e|err)\}|detail\s*=\s*str\((?:exc|e|err)\)""")),
]


def detect_stack(repo_root: Path) -> dict[str, Any]:
    backend_dir = repo_root / "backend"
    if not backend_dir.exists():
        backend_dir = repo_root

    stack = {
        "backend_dir": str(backend_dir),
        "language": "Unknown",
        "framework": "Unknown",
        "database": [],
        "auth": [],
        "third_party": [],
        "files_scanned": 0,
    }

    req_file = backend_dir / "requirements.txt"
    pkg_file = backend_dir / "package.json"
    pom_file = backend_dir / "pom.xml"
    go_mod = backend_dir / "go.mod"

    if req_file.exists():
        stack["language"] = "Python"
        req_text = req_file.read_text(encoding="utf-8", errors="ignore").lower()
        if "fastapi" in req_text:
            stack["framework"] = "FastAPI (ASGI / Uvicorn)"
        elif "django" in req_text:
            stack["framework"] = "Django"
        elif "flask" in req_text:
            stack["framework"] = "Flask"
        if "motor" in req_text or "pymongo" in req_text:
            stack["database"].append("MongoDB (Motor / PyMongo)")
        if "sqlalchemy" in req_text:
            stack["database"].append("SQLAlchemy")
        if "redis" in req_text:
            stack["database"].append("Redis (optional)")
        if "firebase-admin" in req_text:
            stack["auth"].append("Firebase Admin SDK (Bearer ID Token / JWT)")
        if "pyjwt" in req_text:
            stack["auth"].append("PyJWT")
        if "google-genai" in req_text:
            stack["third_party"].append("Google Gemini (google-genai)")
        if "boto3" in req_text:
            stack["third_party"].append("S3 / Boto3")
        if "sentry-sdk" in req_text:
            stack["third_party"].append("Sentry")
    elif pkg_file.exists():
        stack["language"] = "JavaScript / TypeScript"
        pkg_text = pkg_file.read_text(encoding="utf-8", errors="ignore").lower()
        if "@nestjs/core" in pkg_text:
            stack["framework"] = "NestJS"
        elif "express" in pkg_text:
            stack["framework"] = "Express"
    elif pom_file.exists():
        stack["language"] = "Java"
        stack["framework"] = "Spring Boot"
    elif go_mod.exists():
        stack["language"] = "Go"
        stack["framework"] = "Go REST"

    return stack


def discover_fastapi_endpoints(backend_dir: Path) -> list[dict[str, Any]]:
    endpoints: list[dict[str, Any]] = []
    sys.path.insert(0, str(backend_dir))
    try:
        main_mod = importlib.import_module("app.main")
        from fastapi.routing import APIRoute

        app = getattr(main_mod, "app", None)
        if app is None:
            return endpoints

        def _has_auth_dep(dependant: Any) -> bool:
            for d in getattr(dependant, "dependencies", []) or []:
                fn = getattr(d, "call", None) or getattr(d, "dependency", None)
                name = getattr(fn, "__name__", str(d)).lower()
                if "current_user" in name or "owned_desk" in name or "auth" in name:
                    return True
                if _has_auth_dep(d):
                    return True
            return False

        def _walk_routes(route_list: list[Any], prefix: str = "") -> None:
            for r in route_list:
                if hasattr(r, "original_router") and hasattr(r.original_router, "routes"):
                    _walk_routes(r.original_router.routes, prefix + getattr(r, "prefix", ""))
                elif hasattr(r, "router") and hasattr(r.router, "routes"):
                    _walk_routes(r.router.routes, prefix + getattr(r, "prefix", ""))
                elif isinstance(r, APIRoute):
                    auth_req = _has_auth_dep(r.dependant)
                    mod_name = r.endpoint.__module__
                    file_rel = mod_name.replace(".", "/") + ".py"
                    endpoints.append({
                        "endpoint": prefix + r.path,
                        "methods": ", ".join(sorted(m for m in r.methods if m != "HEAD")),
                        "auth_required": "Yes (Firebase Bearer)" if auth_req else "No (Public)",
                        "expected_roles": "Authenticated User (Owner)" if auth_req else "Public / Unauthenticated",
                        "controller_path": f"backend/{file_rel}",
                        "handler": r.endpoint.__name__,
                    })
                elif hasattr(r, "path") and getattr(r, "path", "") in {"/openapi.json", "/docs", "/redoc"}:
                    endpoints.append({
                        "endpoint": r.path,
                        "methods": "GET",
                        "auth_required": "No (Public)",
                        "expected_roles": "Public / Swagger UI",
                        "controller_path": "backend/app/main.py",
                        "handler": "fastapi_builtin",
                    })

        _walk_routes(app.routes)
    except Exception as exc:
        endpoints.append({"error": f"FastAPI introspection failed: {exc}"})
    return endpoints


def scan_source_files(backend_dir: Path) -> tuple[list[dict[str, Any]], int]:
    findings: list[dict[str, Any]] = []
    count = 0
    skip_dirs = {".venv", "venv", "node_modules", "__pycache__", ".git", ".pytest_cache", "local_storage"}

    for path in sorted(backend_dir.rglob("*")):
        if any(part in skip_dirs for part in path.parts):
            continue
        if not path.is_file() or path.suffix not in {".py", ".js", ".ts", ".java", ".go", ".rb", ".cs", ".php", ".yml", ".yaml"}:
            continue
        if "tests" in path.parts or path.name.startswith("test_"):
            continue
        count += 1
        rel = str(path.relative_to(backend_dir.parent if (backend_dir.parent / "backend").exists() else backend_dir)).replace("\\", "/")
        text = path.read_text(encoding="utf-8", errors="ignore")
        lines = text.splitlines()

        for line_no, line in enumerate(lines, start=1):
            for name, pat in SECRET_PATTERNS:
                if pat.search(line) and "example" not in rel.lower() and "test" not in rel.lower():
                    findings.append({
                        "rule": "SECRET-EXPOSURE",
                        "severity": "Critical",
                        "type": name,
                        "file": rel,
                        "line": line_no,
                        "snippet": line.strip()[:140],
                    })

            for rule_id, sev, vuln_type, pat in SAST_PATTERNS:
                if pat.search(line):
                    # Skip $regex if re.escape is clearly used on the same or preceding lines
                    if rule_id == "SAST-REGEX":
                        ctx = "\n".join(lines[max(0, line_no - 4):line_no + 1])
                        if "re.escape" in ctx:
                            continue
                    if rule_id == "SAST-CRYPTO" and ("usedforsecurity=False" in line or "cache" in rel.lower() or "hash" in line):
                        # Still record Low informational if non-security hash
                        findings.append({
                            "rule": rule_id,
                            "severity": "Low",
                            "type": f"{vuln_type} (non-password cache/checksum check)",
                            "file": rel,
                            "line": line_no,
                            "snippet": line.strip()[:140],
                        })
                        continue
                    findings.append({
                        "rule": rule_id,
                        "severity": sev,
                        "type": vuln_type,
                        "file": rel,
                        "line": line_no,
                        "snippet": line.strip()[:140],
                    })

    return findings, count


def parse_requirements(req_path: Path) -> list[tuple[str, str]]:
    pkgs: list[tuple[str, str]] = []
    if not req_path.exists():
        return pkgs
    for raw in req_path.read_text(encoding="utf-8", errors="ignore").splitlines():
        line = raw.strip()
        if not line or line.startswith("#"):
            continue
        m = re.match(r"^([A-Za-z0-9_.\-]+)(?:\[[^\]]+\])?==([^\s;#]+)", line)
        if m:
            pkgs.append((m.group(1), m.group(2)))
        else:
            m2 = re.match(r"^([A-Za-z0-9_.\-]+)", line)
            if m2:
                pkgs.append((m2.group(1), ""))
    return pkgs


def check_osv_pypi(pkgs: list[tuple[str, str]]) -> list[dict[str, Any]]:
    pinned = [(n, v) for n, v in pkgs if v]
    if not pinned:
        return []
    queries = [{"package": {"name": n, "ecosystem": "PyPI"}, "version": v} for n, v in pinned]
    payload = json.dumps({"queries": queries}).encode("utf-8")
    req = urllib.request.Request(
        "https://api.osv.dev/v1/querybatch",
        data=payload,
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    vulns: list[dict[str, Any]] = []
    try:
        with urllib.request.urlopen(req, timeout=20) as resp:
            data = json.loads(resp.read().decode("utf-8"))
        for (pkg, ver), res in zip(pinned, data.get("results", [])):
            for v in res.get("vulns", []):
                vulns.append({
                    "package": pkg,
                    "version": ver,
                    "id": v.get("id", ""),
                    "summary": v.get("summary", "Known vulnerability"),
                    "modified": v.get("modified", ""),
                })
    except Exception as exc:
        vulns.append({"error": f"OSV lookup failed: {exc}"})
    return vulns


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--repo", default=".", help="Path to repo root")
    parser.add_argument("--out", default="", help="Output JSON file")
    args = parser.parse_args()

    repo_root = Path(args.repo).resolve()
    stack = detect_stack(repo_root)
    backend_dir = Path(stack["backend_dir"])

    endpoints = discover_fastapi_endpoints(backend_dir) if "FastAPI" in stack["framework"] else []
    sast_hits, files_scanned = scan_source_files(backend_dir)
    stack["files_scanned"] = files_scanned

    reqs = parse_requirements(backend_dir / "requirements.txt")
    dep_vulns = check_osv_pypi(reqs)

    result = {
        "stack": stack,
        "endpoints": endpoints,
        "sast_hits": sast_hits,
        "requirements_count": len(reqs),
        "requirements": [{"name": n, "version": v or "unpinned"} for n, v in reqs],
        "dependency_vulns": dep_vulns,
    }

    text = json.dumps(result, indent=2)
    if args.out:
        out_path = Path(args.out)
        out_path.parent.mkdir(parents=True, exist_ok=True)
        out_path.write_text(text, encoding="utf-8")
        print(f"Wrote {out_path}")
    else:
        print(text)


if __name__ == "__main__":
    main()
