from __future__ import annotations

import argparse
import concurrent.futures as cf
import hashlib
import json
import os
import sys
import time
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

try:
    from openai import OpenAI
except ImportError as exc:
    raise SystemExit(
        "Missing dependency: openai. Install with: python -m pip install openai"
    ) from exc

DEFAULT_BASE_URL = "https://open.bigmodel.cn/api/paas/v4/"
CACHE_DIR = Path.home() / ".codex" / "glm-cache"
METRICS_DIR = Path.home() / ".codex" / "metrics"
METRICS_PATH = METRICS_DIR / "glm-worker-runs.jsonl"

MODEL_BY_RISK = {
    "mechanical": "glm-4.7",
    "low": "glm-5",
    "medium": "glm-5.1",
    "high": "glm-5.2",
}

SYSTEM_BY_MODE = {
    "diff": "Return ONLY a unified diff. No Markdown fences. No explanation.",
    "code": "Return ONLY the requested code. Use a code block only if the user explicitly requested one.",
    "json": "Return ONLY valid compact JSON matching the requested schema. No Markdown fences.",
    "free": "Follow the requested output format exactly. Keep output compact.",
}


def approx_tokens(text: str) -> int:
    return max(1, round(len(text) / 4))


def read_user_env(name: str) -> str | None:
    value = os.getenv(name)
    if value:
        return value
    # Windows user env is not always inherited by already-running Codex/shell processes.
    if os.name == "nt":
        try:
            import winreg
            with winreg.OpenKey(winreg.HKEY_CURRENT_USER, "Environment") as key:
                value, _ = winreg.QueryValueEx(key, name)
                return value
        except Exception:
            return None
    return None


def read_task(path: str | None) -> str:
    if path:
        return Path(path).read_text(encoding="utf-8")
    data = sys.stdin.read()
    if not data.strip():
        raise SystemExit("No task provided. Use --task task.md, --batch-dir dir, --template, or pipe prompt on stdin.")
    return data


def task_hash(*, base_url: str, model: str, mode: str, task: str, temperature: float, max_tokens: int) -> str:
    h = hashlib.sha256()
    payload = json.dumps(
        {
            "base_url": base_url,
            "model": model,
            "mode": mode,
            "task": task,
            "temperature": temperature,
            "max_tokens": max_tokens,
        },
        ensure_ascii=False,
        sort_keys=True,
    )
    h.update(payload.encode("utf-8"))
    return h.hexdigest()


def extract_content(response: Any) -> str:
    if isinstance(response, str):
        return response
    if isinstance(response, dict):
        try:
            return response["choices"][0]["message"].get("content") or ""
        except Exception:
            return json.dumps(response, ensure_ascii=False)
    try:
        return response.choices[0].message.content or ""
    except AttributeError:
        return str(response)


def write_metric(record: dict[str, Any]) -> None:
    METRICS_DIR.mkdir(parents=True, exist_ok=True)
    with METRICS_PATH.open("a", encoding="utf-8") as f:
        f.write(json.dumps(record, ensure_ascii=False, sort_keys=True) + "\n")


def call_glm(
    *,
    task: str,
    task_name: str,
    api_key: str,
    base_url: str,
    model: str,
    mode: str,
    temperature: float,
    max_tokens: int,
    use_cache: bool,
    metrics: bool,
) -> tuple[int, str, dict[str, Any]]:
    started = time.perf_counter()
    key = task_hash(base_url=base_url, model=model, mode=mode, task=task, temperature=temperature, max_tokens=max_tokens)
    cache_path = CACHE_DIR / f"{key}.txt"
    status = "success"
    cache_hit = False
    error = ""
    output = ""

    try:
        if use_cache and cache_path.exists():
            output = cache_path.read_text(encoding="utf-8")
            cache_hit = True
        else:
            client = OpenAI(api_key=api_key, base_url=base_url)
            response = client.chat.completions.create(
                model=model,
                temperature=temperature,
                max_tokens=max_tokens,
                messages=[
                    {
                        "role": "system",
                        "content": (
                            "You are a direct GLM module worker for Codex/GPT-5.5. "
                            "Codex is the architect and final integrator. "
                            "Do not claim to run commands or edit files. "
                            "Do not redesign architecture. "
                            + SYSTEM_BY_MODE[mode]
                        ),
                    },
                    {"role": "user", "content": task},
                ],
            )
            output = extract_content(response)
            if use_cache:
                CACHE_DIR.mkdir(parents=True, exist_ok=True)
                cache_path.write_text(output, encoding="utf-8")
    except Exception as exc:  # keep batch workers isolated
        status = "failed"
        error = f"{type(exc).__name__}: {exc}"
        output = error

    seconds = time.perf_counter() - started
    record = {
        "time": datetime.now(timezone.utc).isoformat(),
        "task_name": task_name,
        "task_hash": key,
        "model": model,
        "base_url": base_url,
        "mode": mode,
        "status": status,
        "cache_hit": cache_hit,
        "seconds": round(seconds, 3),
        "prompt_chars": len(task),
        "output_chars": len(output),
        "prompt_tokens_est": approx_tokens(task),
        "output_tokens_est": approx_tokens(output),
        "error": error,
    }
    if metrics:
        write_metric(record)
    return (0 if status == "success" else 1), output, record


def print_template(batch: bool = False) -> None:
    if batch:
        print("""# GLM batch task packet\n\nShared context:\n<only context common to every subtask>\n\nReturn format:\nReturn compact JSON array. Each item: {id, status, output, risks}.\n\nSubtasks:\n1. id: <id-1>\n   objective: <bounded task>\n   allowed scope: <file/snippet>\n   output: <diff|code|json>\n\n2. id: <id-2>\n   objective: <bounded task>\n   allowed scope: <file/snippet>\n   output: <diff|code|json>\n""")
        return
    print("""You are a direct GLM module worker. Codex/GPT-5.5 is the architect and final integrator.\nDo not redesign architecture. Do not claim to run commands. Do not edit files directly.\n\nOverall objective:\n<one sentence>\n\nCodex-owned decisions:\n<interfaces, constraints, style, invariants>\n\nExisting context:\n<only relevant excerpts, not the full conversation>\n\nYour bounded task:\n<specific implementation/test/review goal>\n\nAllowed files or snippet:\n<paths/snippets>\n\nValidation Codex will run:\n<commands/checks>\n\nOutput format:\n<unified diff | code block | JSON summary>\n""")


def resolve_model(args: argparse.Namespace) -> str:
    if args.model:
        return args.model
    env_model = read_user_env("GLM_MODEL")
    if env_model and not args.auto_model:
        return env_model
    return MODEL_BY_RISK.get(args.risk, env_model or "glm-5.2")


def main() -> int:
    parser = argparse.ArgumentParser(description="Direct GLM bounded module worker for Codex.")
    parser.add_argument("--task", help="Path to a UTF-8 task prompt file. If omitted, stdin is used.")
    parser.add_argument("--batch-dir", help="Directory of *.md task files to run concurrently.")
    parser.add_argument("--out-dir", help="Directory for batch outputs. Defaults to <batch-dir>/out.")
    parser.add_argument("--parallel", type=int, default=1, help="Batch concurrency. Suggested 1-3, hard cap 4.")
    parser.add_argument("--model", default=None, help="Explicit model. Overrides risk routing.")
    parser.add_argument("--auto-model", action="store_true", help="Choose model from --risk even if GLM_MODEL is set.")
    parser.add_argument("--risk", choices=sorted(MODEL_BY_RISK), default="high")
    parser.add_argument("--mode", choices=sorted(SYSTEM_BY_MODE), default="free")
    parser.add_argument("--base-url", default=None)
    parser.add_argument("--temperature", type=float, default=0.2)
    parser.add_argument("--max-tokens", type=int, default=4096)
    parser.add_argument("--no-cache", action="store_true")
    parser.add_argument("--no-metrics", action="store_true")
    parser.add_argument("--template", action="store_true", help="Print a compact GLM worker task template and exit.")
    parser.add_argument("--batch-template", action="store_true", help="Print a compact batch task template and exit.")
    parser.add_argument("--metrics-summary", action="store_true", help="Print recent metrics summary and exit.")
    args = parser.parse_args()

    if args.template or args.batch_template:
        print_template(batch=args.batch_template)
        return 0

    if args.metrics_summary:
        if not METRICS_PATH.exists():
            print("No metrics yet.")
            return 0
        rows = [json.loads(line) for line in METRICS_PATH.read_text(encoding="utf-8").splitlines() if line.strip()]
        rows = rows[-50:]
        ok = [r for r in rows if r.get("status") == "success"]
        print(json.dumps({
            "recent_rows": len(rows),
            "success": len(ok),
            "cache_hits": sum(1 for r in rows if r.get("cache_hit")),
            "avg_seconds_success": round(sum(r.get("seconds", 0) for r in ok) / len(ok), 3) if ok else None,
            "prompt_tokens_est": sum(r.get("prompt_tokens_est", 0) for r in rows),
            "output_tokens_est": sum(r.get("output_tokens_est", 0) for r in rows),
            "models": sorted(set(r.get("model") for r in rows)),
        }, ensure_ascii=False, indent=2))
        return 0

    api_key = read_user_env("GLM_API_KEY")
    if not api_key:
        raise SystemExit("GLM_API_KEY is not set.")
    base_url = args.base_url or read_user_env("GLM_BASE_URL") or DEFAULT_BASE_URL
    model = resolve_model(args)
    use_cache = not args.no_cache
    metrics = not args.no_metrics

    if args.batch_dir:
        batch_dir = Path(args.batch_dir)
        tasks = sorted(batch_dir.glob("*.md"))
        if not tasks:
            raise SystemExit(f"No *.md tasks found in {batch_dir}")
        parallel = max(1, min(args.parallel, 4))
        out_dir = Path(args.out_dir) if args.out_dir else batch_dir / "out"
        out_dir.mkdir(parents=True, exist_ok=True)
        failures = 0
        with cf.ThreadPoolExecutor(max_workers=parallel) as ex:
            futs = {
                ex.submit(
                    call_glm,
                    task=path.read_text(encoding="utf-8"),
                    task_name=path.name,
                    api_key=api_key,
                    base_url=base_url,
                    model=model,
                    mode=args.mode,
                    temperature=args.temperature,
                    max_tokens=args.max_tokens,
                    use_cache=use_cache,
                    metrics=metrics,
                ): path
                for path in tasks
            }
            for fut in cf.as_completed(futs):
                path = futs[fut]
                code, output, record = fut.result()
                failures += 1 if code else 0
                (out_dir / f"{path.stem}.out.txt").write_text(output, encoding="utf-8")
                print(json.dumps(record, ensure_ascii=False, sort_keys=True))
        return 1 if failures else 0

    task = read_task(args.task)
    code, output, _record = call_glm(
        task=task,
        task_name=Path(args.task).name if args.task else "stdin",
        api_key=api_key,
        base_url=base_url,
        model=model,
        mode=args.mode,
        temperature=args.temperature,
        max_tokens=args.max_tokens,
        use_cache=use_cache,
        metrics=metrics,
    )
    print(output)
    return code


if __name__ == "__main__":
    raise SystemExit(main())
