from __future__ import annotations

import argparse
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
    raise SystemExit("Missing dependency: openai. Install with: python -m pip install openai") from exc

METRICS_DIR = Path.home() / ".codex" / "metrics"
METRICS_PATH = METRICS_DIR / "model-consultant-runs.jsonl"

ROLE_CONFIG = {
    "knowledge": {
        "provider_env": "KNOWLEDGE_MODEL_PROVIDER",
        "key_env": "KNOWLEDGE_MODEL_KEY",
        "base_env": "KNOWLEDGE_MODEL_BASE_URL",
        "model_env": "KNOWLEDGE_MODEL_ID",
        "default_model": "gemini",
        "system": "You are a knowledge consultant for Codex/GPT-5.5. Provide domain background, assumptions, risks, design options, and unknowns. Do not write production code unless asked for pseudocode. Do not make final decisions.",
    },
    "search": {
        "provider_env": "SEARCH_MODEL_PROVIDER",
        "key_env": "SEARCH_MODEL_KEY",
        "base_env": "SEARCH_MODEL_BASE_URL",
        "model_env": "SEARCH_MODEL_ID",
        "default_model": "grok",
        "system": "You are a real-time search and evidence retriever for Codex/GPT-5.5. Prefer current facts, docs, APIs, error messages, prices, and sources. Return citations/URLs when available. Do not write production code or make final decisions.",
    },
    "polish": {
        "provider_env": "POLISH_MODEL_PROVIDER",
        "key_env": "POLISH_MODEL_KEY",
        "base_env": "POLISH_MODEL_BASE_URL",
        "model_env": "POLISH_MODEL_ID",
        "default_model": "deepseek-chat",
        "system": "You are DeepSeek acting as a Chinese polishing and logic-review consultant for Codex/GPT-5.5. Improve Chinese clarity, structure, argument flow, and reasoning rigor. Identify ambiguity, contradictions, missing premises, and risky wording. Do not make final decisions or edit files directly.",
    },
}


def approx_tokens(text: str) -> int:
    return max(1, round(len(text) / 4))


def read_user_env(name: str) -> str | None:
    value = os.getenv(name)
    if value:
        return value
    if os.name == "nt":
        try:
            import winreg
            with winreg.OpenKey(winreg.HKEY_CURRENT_USER, "Environment") as key:
                value, _ = winreg.QueryValueEx(key, name)
                return value
        except Exception:
            return None
    return None


def read_prompt(path: str | None) -> str:
    if path:
        return Path(path).read_text(encoding="utf-8")
    data = sys.stdin.read()
    if not data.strip():
        raise SystemExit("No prompt provided. Use --prompt file.md, --template, or stdin.")
    return data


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


def print_template(role: str) -> None:
    if role == "knowledge":
        print("""Role: Knowledge Consultant

Question:
<domain/background question>

Project context:
<compact relevant context>

Return compact JSON:
{
  "domain_facts": [],
  "assumptions": [],
  "risks": [],
  "design_options": [],
  "recommended_constraints": [],
  "unknowns_requiring_search": []
}
""")
    elif role == "search":
        print("""Role: Search Evidence Retriever

Query:
<latest docs/API/error/pricing/current fact to verify>

Return compact JSON:
{
  "query": "...",
  "answer": "...",
  "sources": [{"title": "...", "url": "...", "relevance": "..."}],
  "confidence": "low|medium|high",
  "last_checked": "..."
}
""")
    else:
        print("""Role: Chinese Polish and Logic Reviewer

Text or argument to review:
<Chinese text / product logic / report / prompt>

Audience and goal:
<who reads it and what it should achieve>

Return compact JSON:
{
  "polished_text": "...",
  "logic_issues": [],
  "ambiguities": [],
  "risk_words": [],
  "structure_suggestions": [],
  "confidence": "low|medium|high"
}
""")


def main() -> int:
    parser = argparse.ArgumentParser(description="Knowledge/search consultant helper for QuanLan? multi-model routing.")
    parser.add_argument("--role", choices=sorted(ROLE_CONFIG), required=True)
    parser.add_argument("--prompt", help="Prompt markdown file. If omitted, stdin is used.")
    parser.add_argument("--model", help="Override model id.")
    parser.add_argument("--base-url", help="Override base URL.")
    parser.add_argument("--temperature", type=float, default=0.2)
    parser.add_argument("--max-tokens", type=int, default=4096)
    parser.add_argument("--template", action="store_true")
    parser.add_argument("--metrics-summary", action="store_true")
    args = parser.parse_args()

    if args.template:
        print_template(args.role)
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
            "avg_seconds_success": round(sum(r.get("seconds", 0) for r in ok) / len(ok), 3) if ok else None,
            "prompt_tokens_est": sum(r.get("prompt_tokens_est", 0) for r in rows),
            "output_tokens_est": sum(r.get("output_tokens_est", 0) for r in rows),
            "roles": sorted(set(r.get("role") for r in rows)),
            "models": sorted(set(r.get("model") for r in rows)),
        }, ensure_ascii=False, indent=2))
        return 0

    cfg = ROLE_CONFIG[args.role]
    api_key = read_user_env(cfg["key_env"])
    if not api_key:
        raise SystemExit(f"{cfg['key_env']} is not set.")
    base_url = args.base_url or read_user_env(cfg["base_env"]) or "https://greatwalllink.top/v1"
    model = args.model or read_user_env(cfg["model_env"]) or cfg["default_model"]
    prompt = read_prompt(args.prompt)

    started = time.perf_counter()
    status = "success"
    error = ""
    try:
        client = OpenAI(api_key=api_key, base_url=base_url)
        response = client.chat.completions.create(
            model=model,
            temperature=args.temperature,
            max_tokens=args.max_tokens,
            messages=[
                {"role": "system", "content": cfg["system"]},
                {"role": "user", "content": prompt},
            ],
        )
        output = extract_content(response)
    except Exception as exc:
        status = "failed"
        error = f"{type(exc).__name__}: {exc}"
        output = error
    seconds = time.perf_counter() - started
    write_metric({
        "time": datetime.now(timezone.utc).isoformat(),
        "role": args.role,
        "model": model,
        "base_url": base_url,
        "status": status,
        "seconds": round(seconds, 3),
        "prompt_chars": len(prompt),
        "output_chars": len(output),
        "prompt_tokens_est": approx_tokens(prompt),
        "output_tokens_est": approx_tokens(output),
        "error": error,
    })
    print(output)
    return 0 if status == "success" else 1


if __name__ == "__main__":
    raise SystemExit(main())
