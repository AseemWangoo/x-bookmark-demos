#!/usr/bin/env python3
"""Persistent local Python kernel for the demo harness. Not a sandbox."""

from __future__ import annotations

import json
import os
import sys
import traceback
from io import StringIO

SAMPLES = os.environ.get("RLM_SAMPLES", os.getcwd())
os.chdir(SAMPLES)

NS: dict[str, object] = {"__name__": "__kernel__"}


def snapshot() -> list[dict[str, str]]:
    rows: list[dict[str, str]] = []
    for name, value in NS.items():
        if name.startswith("_"):
            continue
        try:
            rendered = repr(value)
        except Exception:
            rendered = "<unreprable>"
        if len(rendered) > 160:
            rendered = rendered[:157] + "..."
        rows.append({"name": name, "type": type(value).__name__, "repr": rendered})
    rows.sort(key=lambda row: row["name"])
    return rows


def run_code(code: str) -> dict[str, object]:
    stdout = StringIO()
    stderr = StringIO()
    error = None
    old_out, old_err = sys.stdout, sys.stderr
    sys.stdout, sys.stderr = stdout, stderr
    try:
        exec(compile(code, "<kernel>", "exec"), NS, NS)
    except Exception:
        error = traceback.format_exc()
        stderr.write(error)
    finally:
        sys.stdout, sys.stderr = old_out, old_err
    return {
        "stdout": stdout.getvalue(),
        "stderr": stderr.getvalue(),
        "error": error,
        "variables": snapshot(),
    }


def main() -> None:
    for line in sys.stdin:
        line = line.strip()
        if not line:
            continue
        try:
            request = json.loads(line)
        except json.JSONDecodeError as exc:
            sys.stdout.write(json.dumps({"ok": False, "error": str(exc)}) + "\n")
            sys.stdout.flush()
            continue
        op = request.get("op", "exec")
        req_id = request.get("id")
        if op == "snapshot":
            payload = {"id": req_id, "ok": True, "variables": snapshot()}
        elif op == "reset":
            NS.clear()
            NS["__name__"] = "__kernel__"
            payload = {"id": req_id, "ok": True, "variables": snapshot()}
        else:
            result = run_code(str(request.get("code", "")))
            payload = {"id": req_id, "ok": result["error"] is None, **result}
        sys.stdout.write(json.dumps(payload) + "\n")
        sys.stdout.flush()


if __name__ == "__main__":
    main()
