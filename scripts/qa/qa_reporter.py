import json
import sys
import time
from pathlib import Path
from typing import Callable


class SuiteRunner:
    def __init__(self, suite_name: str, out_path: str) -> None:
        self.suite_name = suite_name
        self.out_path = Path(out_path)
        self.cases: list[dict] = []
        self.t_start = time.time()

    def run_case(self, case_id: str, name: str, fn: Callable[[], None]) -> None:
        t0 = time.perf_counter()
        try:
            fn()
            self.cases.append({
                "id": case_id,
                "suite": self.suite_name,
                "name": name,
                "status": "PASSED",
                "durationMs": round((time.perf_counter() - t0) * 1000),
                "error": "",
            })
        except Exception as exc:
            self.cases.append({
                "id": case_id,
                "suite": self.suite_name,
                "name": name,
                "status": "FAILED",
                "durationMs": round((time.perf_counter() - t0) * 1000),
                "error": str(exc),
            })

    def finalize(self) -> None:
        total = len(self.cases)
        passed = sum(1 for c in self.cases if c["status"] == "PASSED")
        failed = sum(1 for c in self.cases if c["status"] == "FAILED")
        payload = {
            "suite": self.suite_name,
            "total": total,
            "passed": passed,
            "failed": failed,
            "durationMs": round((time.time() - self.t_start) * 1000),
            "cases": self.cases,
        }
        self.out_path.parent.mkdir(parents=True, exist_ok=True)
        self.out_path.write_text(json.dumps(payload, indent=2), encoding="utf-8")
        print(f"[{self.suite_name}] Total={total}, Passed={passed}, Failed={failed} ({payload['durationMs']}ms)")
        if failed > 0:
            for c in [x for x in self.cases if x["status"] == "FAILED"][:10]:
                print(f"  FAIL {c['id']}: {c['name']} -> {c['error']}", file=sys.stderr)
            sys.exit(1)
