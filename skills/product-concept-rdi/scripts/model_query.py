import argparse
import json
import os
import subprocess
import sys
import urllib.request
from pathlib import Path


RESOLVER = Path(r"D:\QuanLanKnowledgeBase\tools\model-env\quanlan_model_env_resolver.py")


def _ps_env(name: str, scope: str) -> str | None:
    cmd = f"[Environment]::GetEnvironmentVariable('{name}','{scope}')"
    cp = subprocess.run(
        ["powershell", "-NoProfile", "-Command", cmd],
        capture_output=True,
        text=True,
        timeout=10,
    )
    value = cp.stdout.strip()
    return value or None


def _actual_env(item: dict) -> str | None:
    name = item.get("name")
    if not name:
        return None
    value = os.environ.get(name)
    if value:
        return value
    scope = item.get("scope")
    if scope in {"User", "Machine"}:
        return _ps_env(name, scope)
    return None


def resolve(profile: str) -> tuple[dict, str, str, str]:
    cp = subprocess.run(
        [sys.executable, str(RESOLVER), profile, "--json"],
        capture_output=True,
        text=True,
        timeout=20,
    )
    if cp.returncode != 0:
        raise SystemExit(cp.stderr or cp.stdout)
    meta = json.loads(cp.stdout)
    if not meta.get("ok"):
        raise SystemExit(f"{profile.upper()}_ENV_NOT_READY: " + json.dumps(meta, ensure_ascii=False))
    key = _actual_env(meta["api_key"])
    base_url = _actual_env(meta["base_url"]) or meta["base_url"].get("masked")
    model = meta["model"].get("value")
    if not key or not base_url or not model:
        raise SystemExit(f"{profile.upper()}_ENV_VALUES_MISSING_AFTER_RESOLVE")
    return meta, key, base_url.rstrip("/"), model


def chat(base_url: str, key: str, payload: dict, timeout: int) -> dict:
    if not base_url.endswith("/v1"):
        base_url = base_url + "/v1"
    req = urllib.request.Request(
        base_url + "/chat/completions",
        data=json.dumps(payload).encode("utf-8"),
        headers={
            "Authorization": f"Bearer {key}",
            "Content-Type": "application/json",
            "Accept": "application/json",
            "User-Agent": "quanlan-product-concept-rdi/1.0",
        },
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            return json.loads(resp.read().decode("utf-8"))
    except urllib.error.HTTPError as exc:
        body = exc.read().decode("utf-8", "replace")
        raise SystemExit(f"MODEL_HTTP_ERROR {exc.code}: {body[:1000]}")


def main() -> None:
    parser = argparse.ArgumentParser(description="Call a QuanLan model profile through raw OpenAI-compatible HTTP without printing secrets.")
    parser.add_argument("--profile", required=True, choices=["gemini", "grok", "deepseek", "glm", "polish"])
    parser.add_argument("--prompt-file", required=True)
    parser.add_argument("--output-file", required=True)
    parser.add_argument("--system", default="你是产品概念到研发输入包的审稿助手。只根据证据判断，区分事实、推导、假设和待确认项。")
    parser.add_argument("--temperature", type=float, default=0.2)
    parser.add_argument("--max-tokens", type=int, default=2000)
    parser.add_argument("--timeout", type=int, default=120)
    args = parser.parse_args()

    prompt = Path(args.prompt_file).read_text(encoding="utf-8")
    meta, key, base_url, model = resolve(args.profile)
    payload = {
        "model": model,
        "messages": [
            {"role": "system", "content": args.system},
            {"role": "user", "content": prompt},
        ],
        "temperature": args.temperature,
        "max_tokens": args.max_tokens,
    }
    response = chat(base_url, key, payload, args.timeout)
    content = response["choices"][0]["message"].get("content") or ""
    out = Path(args.output_file)
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(content, encoding="utf-8")
    receipt = {
        "profile": args.profile,
        "model": model,
        "base_url_var": meta["base_url"].get("name"),
        "api_key_var": meta["api_key"].get("name"),
        "output_file": str(out),
        "chars": len(content),
        "secrets_printed": False,
    }
    print(json.dumps(receipt, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
