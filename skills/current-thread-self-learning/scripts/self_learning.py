from __future__ import annotations

import argparse
import json
import os
import signal
import subprocess
import sys
import time
from datetime import datetime
from pathlib import Path
from typing import Any


SKIP_DIRS = {
    ".git",
    "__pycache__",
    "node_modules",
    ".venv",
    "venv",
    "dist",
    "build",
    ".pytest_cache",
    ".mypy_cache",
    ".ruff_cache",
}
SECRET_PATTERNS = ("key", "token", "secret", "password", ".env", "smtp")


def now() -> str:
    return datetime.now().isoformat(timespec="seconds")


def runtime_dir(workspace: Path) -> Path:
    return workspace / ".codex_self_learning"


def state_path(workspace: Path) -> Path:
    return runtime_dir(workspace) / "state.json"


def events_path(workspace: Path) -> Path:
    return runtime_dir(workspace) / "events.jsonl"


def reports_dir(workspace: Path) -> Path:
    return runtime_dir(workspace) / "reports"


def read_json(path: Path, fallback: Any) -> Any:
    try:
        return json.loads(path.read_text(encoding="utf-8-sig"))
    except Exception:
        return fallback


def write_json(path: Path, data: Any) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def append_event(workspace: Path, data: dict[str, Any]) -> None:
    path = events_path(workspace)
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("a", encoding="utf-8") as file:
        file.write(json.dumps({"at": now(), **data}, ensure_ascii=False) + "\n")


def safe_file(path: Path) -> bool:
    lowered = str(path).lower()
    if any(part in SKIP_DIRS for part in path.parts):
        return False
    if any(pattern in lowered for pattern in SECRET_PATTERNS):
        return False
    if path.suffix.lower() in {".pyc", ".pyo", ".exe", ".dll", ".zip", ".7z", ".rar", ".mp4", ".mov", ".wav", ".mp3"}:
        return False
    return path.is_file()


def scan_workspace(workspace: Path, limit: int = 240) -> dict[str, Any]:
    files: list[Path] = []
    for root, dirs, names in os.walk(workspace):
        dirs[:] = [name for name in dirs if name not in SKIP_DIRS]
        root_path = Path(root)
        for name in names:
            path = root_path / name
            if safe_file(path):
                files.append(path)
                if len(files) >= limit:
                    break
        if len(files) >= limit:
            break
    by_ext: dict[str, int] = {}
    interesting: list[str] = []
    for path in files:
        ext = path.suffix.lower() or "(no extension)"
        by_ext[ext] = by_ext.get(ext, 0) + 1
        rel = str(path.relative_to(workspace))
        if path.name.lower() in {"readme.md", "product.md", "agents.md"} or path.suffix.lower() in {".py", ".md", ".json", ".toml", ".yaml", ".yml"}:
            interesting.append(rel)
    return {
        "scanned_files": len(files),
        "extensions": dict(sorted(by_ext.items(), key=lambda item: (-item[1], item[0]))[:12]),
        "interesting_files": interesting[:40],
    }


def daemon(workspace: Path, interval: int) -> int:
    runtime_dir(workspace).mkdir(parents=True, exist_ok=True)
    state = read_json(state_path(workspace), {})
    state.update({"status": "running", "pid": os.getpid(), "workspace": str(workspace), "started_at": state.get("started_at") or now(), "last_seen_at": now()})
    write_json(state_path(workspace), state)
    append_event(workspace, {"event": "learning-started", "pid": os.getpid(), "workspace": str(workspace)})
    while True:
        try:
            scan = scan_workspace(workspace)
            append_event(workspace, {"event": "workspace-scan", **scan})
            state = read_json(state_path(workspace), {})
            state.update({"status": "running", "pid": os.getpid(), "last_seen_at": now(), "last_scan": scan})
            write_json(state_path(workspace), state)
            time.sleep(interval)
        except KeyboardInterrupt:
            break
        except Exception as exc:
            append_event(workspace, {"event": "learning-error", "error": f"{type(exc).__name__}: {exc}"})
            time.sleep(interval)
    append_event(workspace, {"event": "learning-stopped"})
    state = read_json(state_path(workspace), {})
    state.update({"status": "stopped", "stopped_at": now()})
    write_json(state_path(workspace), state)
    return 0


def start(workspace: Path, interval: int) -> Path:
    workspace = workspace.resolve()
    runtime_dir(workspace).mkdir(parents=True, exist_ok=True)
    state = read_json(state_path(workspace), {})
    pid = int(state.get("pid") or 0)
    if pid and process_alive(pid):
        return make_report(workspace, note="学习已经在运行。")
    stdout = runtime_dir(workspace) / "daemon.stdout.log"
    stderr = runtime_dir(workspace) / "daemon.stderr.log"
    cmd = [sys.executable, str(Path(__file__).resolve()), "daemon", "--workspace", str(workspace), "--interval", str(interval)]
    with stdout.open("a", encoding="utf-8") as out, stderr.open("a", encoding="utf-8") as err:
        proc = subprocess.Popen(cmd, cwd=str(workspace), stdout=out, stderr=err, creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))
    write_json(state_path(workspace), {"status": "running", "pid": proc.pid, "workspace": str(workspace), "started_at": now(), "stdout": str(stdout), "stderr": str(stderr)})
    append_event(workspace, {"event": "learning-launch-requested", "pid": proc.pid})
    time.sleep(1)
    return make_report(workspace, note="学习已启动。")


def process_alive(pid: int) -> bool:
    if pid <= 0:
        return False
    try:
        os.kill(pid, 0)
        return True
    except Exception:
        return False


def stop(workspace: Path) -> Path:
    workspace = workspace.resolve()
    state = read_json(state_path(workspace), {})
    pid = int(state.get("pid") or 0)
    if pid and process_alive(pid):
        try:
            os.kill(pid, signal.CTRL_BREAK_EVENT if os.name == "nt" else signal.SIGTERM)
        except Exception:
            try:
                os.kill(pid, signal.SIGTERM)
            except Exception:
                pass
        append_event(workspace, {"event": "learning-stop-requested", "pid": pid})
        time.sleep(1)
    state = read_json(state_path(workspace), state)
    state.update({"status": "stopped", "stopped_at": now()})
    write_json(state_path(workspace), state)
    return make_report(workspace, note="学习已停止。")


def load_events(workspace: Path, limit: int = 500) -> list[dict[str, Any]]:
    path = events_path(workspace)
    if not path.exists():
        return []
    rows: list[dict[str, Any]] = []
    for line in path.read_text(encoding="utf-8-sig", errors="replace").splitlines()[-limit:]:
        try:
            rows.append(json.loads(line))
        except Exception:
            continue
    return rows


def make_report(workspace: Path, note: str = "") -> Path:
    workspace = workspace.resolve()
    state = read_json(state_path(workspace), {})
    events = load_events(workspace)
    reports_dir(workspace).mkdir(parents=True, exist_ok=True)
    report = reports_dir(workspace) / f"learning_report_{datetime.now().strftime('%Y%m%d_%H%M%S')}.txt"
    scans = [event for event in events if event.get("event") == "workspace-scan"]
    last_scan = scans[-1] if scans else state.get("last_scan") or {}
    errors = [event for event in events if event.get("event") == "learning-error"][-10:]
    lines = [
        "当前对话自主学习报告",
        "",
        f"状态：{state.get('status') or 'unknown'}",
        f"说明：{note or '生成学习报告。'}",
        f"工作目录：{workspace}",
        f"开始时间：{state.get('started_at') or '未知'}",
        f"最后活动：{state.get('last_seen_at') or '未知'}",
        f"停止时间：{state.get('stopped_at') or '尚未停止'}",
        "",
        "一、这次学习查看了什么",
        f"累计记录事件：{len(events)} 条",
        f"最近一次扫描文件数：{last_scan.get('scanned_files', 0)}",
        "最近看到的主要文件类型：",
    ]
    extensions = last_scan.get("extensions") if isinstance(last_scan, dict) else {}
    if isinstance(extensions, dict) and extensions:
        lines.extend(f"  {key}: {value}" for key, value in extensions.items())
    else:
        lines.append("  暂无。")
    lines.extend(["", "二、值得以后优先看的文件"])
    interesting = last_scan.get("interesting_files") if isinstance(last_scan, dict) else []
    if isinstance(interesting, list) and interesting:
        lines.extend(f"  {item}" for item in interesting[:40])
    else:
        lines.append("  暂无。")
    lines.extend(["", "三、目前学到的结论"])
    if scans:
        lines.append("  已建立当前工作目录的轻量文件地图，可继续围绕入口文件、配置文件、README 和代码变更做优化。")
    else:
        lines.append("  还没有完成有效扫描。")
    lines.extend(["", "四、未完成或受阻"])
    if errors:
        lines.extend(f"  {item.get('at', '')}: {item.get('error', '')}" for item in errors)
    else:
        lines.append("  暂无明显错误。")
    lines.extend([
        "",
        "五、详细日志位置",
        f"事件日志：{events_path(workspace)}",
        f"状态文件：{state_path(workspace)}",
        f"报告目录：{reports_dir(workspace)}",
        "",
        "安全说明：报告不会记录 .env、密钥、授权码、SMTP 密码或 token 内容。",
    ])
    report.write_text("\n".join(lines) + "\n", encoding="utf-8")
    return report


def main() -> int:
    parser = argparse.ArgumentParser()
    sub = parser.add_subparsers(dest="cmd", required=True)
    for name in ("start", "stop", "report", "daemon"):
        p = sub.add_parser(name)
        p.add_argument("--workspace", default=os.getcwd())
        p.add_argument("--interval", type=int, default=300)
    args = parser.parse_args()
    workspace = Path(args.workspace).resolve()
    if args.cmd == "start":
        print(start(workspace, args.interval))
    elif args.cmd == "stop":
        print(stop(workspace))
    elif args.cmd == "report":
        print(make_report(workspace))
    elif args.cmd == "daemon":
        return daemon(workspace, args.interval)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
