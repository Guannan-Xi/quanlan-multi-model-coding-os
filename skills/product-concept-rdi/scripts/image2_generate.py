import argparse
import base64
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


def resolve_image2() -> tuple[dict, str, str, str]:
    cp = subprocess.run(
        [sys.executable, str(RESOLVER), "image2", "--json"],
        capture_output=True,
        text=True,
        timeout=20,
    )
    if cp.returncode != 0:
        raise SystemExit(cp.stderr or cp.stdout)
    meta = json.loads(cp.stdout)
    if not meta.get("ok"):
        raise SystemExit("IMAGE2_ENV_NOT_READY: " + json.dumps(meta, ensure_ascii=False))
    key = _actual_env(meta["api_key"])
    base_url = _actual_env(meta["base_url"]) or meta["base_url"].get("masked")
    model = meta["model"].get("value")
    if not key or not base_url or not model:
        raise SystemExit("IMAGE2_ENV_VALUES_MISSING_AFTER_RESOLVE")
    return meta, key, base_url.rstrip("/"), model


def request_image(base_url: str, key: str, payload: dict, timeout: int) -> dict:
    if not base_url.endswith("/v1"):
        base_url = base_url + "/v1"
    url = base_url + "/images/generations"
    data = json.dumps(payload).encode("utf-8")
    req = urllib.request.Request(
        url,
        data=data,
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
        raise SystemExit(f"IMAGE2_HTTP_ERROR {exc.code}: {body[:1000]}")


def write_image(response: dict, output_file: Path) -> str:
    data = response.get("data") or []
    if not data:
        raise SystemExit("IMAGE2_RESPONSE_MISSING_DATA")
    first = data[0]
    if first.get("b64_json"):
        output_file.parent.mkdir(parents=True, exist_ok=True)
        output_file.write_bytes(base64.b64decode(first["b64_json"]))
        return "b64_json"
    if first.get("url"):
        output_file.parent.mkdir(parents=True, exist_ok=True)
        with urllib.request.urlopen(first["url"], timeout=120) as resp:
            output_file.write_bytes(resp.read())
        return "url"
    raise SystemExit("IMAGE2_RESPONSE_HAS_NO_B64_OR_URL")


def main() -> None:
    parser = argparse.ArgumentParser(description="Generate an image with the QuanLan image2 route without printing secrets.")
    parser.add_argument("--prompt-file", required=True)
    parser.add_argument("--output-file", required=True)
    parser.add_argument("--size", default="1024x1024")
    parser.add_argument("--quality", default=None)
    parser.add_argument("--timeout", type=int, default=300)
    parser.add_argument("--dry-run", action="store_true", help="Resolve image2 route without generating an image.")
    args = parser.parse_args()

    prompt = Path(args.prompt_file).read_text(encoding="utf-8").strip()
    if not prompt:
        raise SystemExit("PROMPT_EMPTY")

    meta, key, base_url, model = resolve_image2()
    receipt = {
        "profile": "image2",
        "model": model,
        "base_url_var": meta["base_url"].get("name"),
        "api_key_var": meta["api_key"].get("name"),
        "output_file": args.output_file,
        "dry_run": bool(args.dry_run),
        "secrets_printed": False,
    }
    if args.dry_run:
        print(json.dumps(receipt, ensure_ascii=False, indent=2))
        return

    payload = {
        "model": model,
        "prompt": prompt,
        "size": args.size,
    }
    if args.quality:
        payload["quality"] = args.quality
    response = request_image(base_url, key, payload, args.timeout)
    source = write_image(response, Path(args.output_file))
    receipt["source"] = source
    receipt["response_model"] = response.get("model")
    print(json.dumps(receipt, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
