#!/usr/bin/env python3
"""QuanLan fixed command runner for Windows Codex work.

This runner keeps PowerShell as a thin launcher and centralizes fragile
Unicode, JSON, grep, GLM, route, and handoff operations.
"""

from __future__ import annotations

import argparse
import json
import os
import re
import subprocess
import sys
import time
from pathlib import Path
from urllib.request import Request, urlopen
from urllib.error import URLError


CODEX_HOME = Path(os.environ.get("CODEX_HOME", Path.home() / ".codex"))
GLM_WORKER = CODEX_HOME / "scripts" / "glm-module-worker.py"
CONFIG_TOML = CODEX_HOME / "config.toml"


def read_text(path: Path) -> str:
    data = path.read_bytes()
    for enc in ("utf-8-sig", "utf-8", "gb18030"):
        try:
            return data.decode(enc)
        except UnicodeDecodeError:
            pass
    return data.decode("utf-8", errors="replace")


def cmd_read_structure(args: argparse.Namespace) -> int:
    path = Path(args.file)
    text = read_text(path)
    patterns = [
        r"^\s*(?:export\s+)?(?:async\s+)?function\s+[\w$]+\s*\([^)]*\)",
        r"^\s*(?:const|let|var)\s+[\w$]+\s*=\s*(?:async\s*)?\([^=]*\)\s*=>",
        r"^\s*class\s+[\w$]+",
        r"^\s*[\w$.]+\.addEventListener\s*\(",
        r"^\s*app\.(?:get|post|put|delete|patch)\s*\(",
        r"^\s*@(?:app|router)\.(?:get|post|put|delete|patch)\s*\(",
        r"^\s*def\s+[\w_]+\s*\(",
        r"^\s*async\s+def\s+[\w_]+\s*\(",
        r"^\s*class\s+[\w_]+\s*(?:\(|:)",
    ]
    rx = re.compile("|".join(f"(?:{p})" for p in patterns), re.MULTILINE)
    matches = []
    for m in rx.finditer(text):
        line_no = text.count("\n", 0, m.start()) + 1
        line = m.group(0).strip()
        matches.append({"line": line_no, "text": line[:240]})
    print(json.dumps({"file": str(path), "count": len(matches), "items": matches}, ensure_ascii=False, indent=2))
    return 0


def cmd_safe_grep(args: argparse.Namespace) -> int:
    root = Path(args.root)
    pattern = args.pattern
    flags = 0 if args.case_sensitive else re.IGNORECASE
    rx = re.compile(pattern, flags)
    suffixes = set(args.include.split(",")) if args.include else None
    results = []
    scanned = 0
    for path in root.rglob("*"):
        if not path.is_file():
            continue
        if suffixes and path.suffix.lower() not in suffixes:
            continue
        if any(part in {".git", "node_modules", "__pycache__", ".venv", "venv"} for part in path.parts):
            continue
        try:
            text = read_text(path)
        except OSError:
            continue
        scanned += 1
        for i, line in enumerate(text.splitlines(), start=1):
            if rx.search(line):
                results.append({"file": str(path), "line": i, "text": line[:300]})
                if len(results) >= args.limit:
                    print(json.dumps({"root": str(root), "scanned": scanned, "count": len(results), "items": results}, ensure_ascii=False, indent=2))
                    return 0
    print(json.dumps({"root": str(root), "scanned": scanned, "count": len(results), "items": results}, ensure_ascii=False, indent=2))
    return 0


def cmd_json_check(args: argparse.Namespace) -> int:
    path = Path(args.file)
    if not path.exists():
        print(json.dumps({"file": str(path), "ok": False, "error": "file not found"}, ensure_ascii=False, indent=2))
        return 2
    text = read_text(path)
    try:
        obj = json.loads(text)
    except json.JSONDecodeError as e:
        print(json.dumps({"file": str(path), "ok": False, "error": str(e)}, ensure_ascii=False, indent=2))
        return 1
    shape = "dict" if isinstance(obj, dict) else "list" if isinstance(obj, list) else type(obj).__name__
    keys = list(obj.keys())[:30] if isinstance(obj, dict) else None
    print(json.dumps({"file": str(path), "ok": True, "shape": shape, "keys": keys}, ensure_ascii=False, indent=2))
    return 0


def _headroom_live() -> dict:
    try:
        req = Request("http://127.0.0.1:8787/livez")
        with urlopen(req, timeout=5) as resp:
            return {"ok": resp.status == 200, "status": resp.status}
    except URLError as e:
        return {"ok": False, "error": str(e)}
    except Exception as e:
        return {"ok": False, "error": type(e).__name__ + ": " + str(e)}


def _codex_base_url() -> str | None:
    if not CONFIG_TOML.exists():
        return None
    text = read_text(CONFIG_TOML)
    provider = None
    m = re.search(r'(?m)^model_provider\s*=\s*"([^"]+)"', text)
    if m:
        provider = m.group(1)
    if provider:
        section = re.search(rf'(?ms)^\[model_providers\.{re.escape(provider)}\]\s*(.*?)(?=^\[|\Z)', text)
        if section:
            m2 = re.search(r'(?m)^base_url\s*=\s*"([^"]+)"', section.group(1))
            if m2:
                return m2.group(1)
    m3 = re.search(r'(?m)^base_url\s*=\s*"([^"]+)"', text)
    return m3.group(1) if m3 else None


def cmd_route_check(args: argparse.Namespace) -> int:
    env_names = [
        "GLM_BASE_URL",
        "GLM_MODEL",
        "KNOWLEDGE_MODEL_BASE_URL",
        "SEARCH_MODEL_BASE_URL",
        "POLISH_MODEL_BASE_URL",
    ]
    env = {name: os.environ.get(name) or "" for name in env_names}
    result = {
        "codex_base_url": _codex_base_url(),
        "headroom_livez": _headroom_live(),
        "env": env,
        "expected": {
            "codex_gpt": "http://127.0.0.1:8787/v1",
            "consultants": "http://127.0.0.1:8787/v1",
            "glm": "https://jisu.wbizh.top/v1",
        },
    }
    result["ok"] = (
        result["codex_base_url"] == result["expected"]["codex_gpt"]
        and env.get("GLM_BASE_URL") == result["expected"]["glm"]
        and env.get("KNOWLEDGE_MODEL_BASE_URL") == result["expected"]["consultants"]
        and env.get("SEARCH_MODEL_BASE_URL") == result["expected"]["consultants"]
        and env.get("POLISH_MODEL_BASE_URL") == result["expected"]["consultants"]
        and bool(result["headroom_livez"].get("ok"))
    )
    print(json.dumps(result, ensure_ascii=False, indent=2))
    return 0 if result["ok"] else 2


def cmd_glm_packet(args: argparse.Namespace) -> int:
    if not GLM_WORKER.exists():
        print(json.dumps({"ok": False, "error": f"missing GLM worker: {GLM_WORKER}"}, ensure_ascii=False))
        return 2
    cmd = [
        sys.executable,
        str(GLM_WORKER),
        "--task",
        str(Path(args.task)),
        "--base-url",
        os.environ.get("GLM_BASE_URL", "https://jisu.wbizh.top/v1"),
        "--model",
        os.environ.get("GLM_MODEL", "glm-5.2"),
        "--mode",
        args.mode,
        "--risk",
        args.risk,
        "--no-metrics" if args.no_metrics else "",
    ]
    cmd = [x for x in cmd if x]
    start = time.time()
    proc = subprocess.run(cmd, text=True, encoding="utf-8", errors="replace", capture_output=True, timeout=args.timeout)
    payload = {
        "ok": proc.returncode == 0,
        "returncode": proc.returncode,
        "seconds": round(time.time() - start, 3),
        "stdout": proc.stdout[-args.max_output :],
        "stderr": proc.stderr[-2000:],
    }
    print(json.dumps(payload, ensure_ascii=False, indent=2))
    return proc.returncode


def cmd_handoff_write(args: argparse.Namespace) -> int:
    root = Path(args.dir)
    root.mkdir(parents=True, exist_ok=True)
    handoff = root / "CODEX_HANDOFF.md"
    status = root / "CODEX_STATUS.json"
    now = time.strftime("%Y-%m-%dT%H:%M:%S%z")
    md = (
        f"\n## {now}\n\n"
        f"Current target: {args.target}\n\n"
        f"Current slice: {args.slice}\n\n"
        f"GLM used/skipped: {args.glm}\n\n"
        f"Verification: {args.verification}\n\n"
        f"Next action: {args.next}\n"
    )
    with handoff.open("a", encoding="utf-8", newline="\n") as f:
        f.write(md)
    payload = {
        "updated_at": now,
        "target": args.target,
        "slice": args.slice,
        "glm": args.glm,
        "verification": args.verification,
        "next": args.next,
    }
    status.write_text(json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8")
    print(json.dumps({"ok": True, "handoff": str(handoff), "status": str(status)}, ensure_ascii=False, indent=2))
    return 0


def build_parser() -> argparse.ArgumentParser:
    p = argparse.ArgumentParser(prog="qlrun", description="QuanLan fixed command runner")
    sub = p.add_subparsers(dest="cmd", required=True)

    s = sub.add_parser("read-structure")
    s.add_argument("--file", required=True)
    s.set_defaults(func=cmd_read_structure)

    s = sub.add_parser("safe-grep")
    s.add_argument("--root", required=True)
    s.add_argument("--pattern", required=True)
    s.add_argument("--include", default=".py,.js,.ts,.tsx,.jsx,.json,.md,.txt,.html,.css")
    s.add_argument("--limit", type=int, default=80)
    s.add_argument("--case-sensitive", action="store_true")
    s.set_defaults(func=cmd_safe_grep)

    s = sub.add_parser("json-check")
    s.add_argument("--file", required=True)
    s.set_defaults(func=cmd_json_check)

    s = sub.add_parser("route-check")
    s.set_defaults(func=cmd_route_check)

    s = sub.add_parser("glm-packet")
    s.add_argument("--task", required=True)
    s.add_argument("--mode", default="json", choices=["json", "diff", "code", "free"])
    s.add_argument("--risk", default="low", choices=["mechanical", "low", "medium", "high"])
    s.add_argument("--timeout", type=int, default=180)
    s.add_argument("--max-output", type=int, default=6000)
    s.add_argument("--no-metrics", action="store_true", default=True)
    s.set_defaults(func=cmd_glm_packet)

    s = sub.add_parser("handoff-write")
    s.add_argument("--dir", required=True)
    s.add_argument("--target", required=True)
    s.add_argument("--slice", required=True)
    s.add_argument("--glm", default="not recorded")
    s.add_argument("--verification", default="not recorded")
    s.add_argument("--next", default="not recorded")
    s.set_defaults(func=cmd_handoff_write)
    return p


def main() -> int:
    parser = build_parser()
    args = parser.parse_args()
    return args.func(args)


if __name__ == "__main__":
    raise SystemExit(main())
