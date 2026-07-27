import argparse
import json
import os
import sys
import urllib.error
import urllib.request
from pathlib import Path


DEFAULT_URL = "http://127.0.0.1:18765/generate"
DEFAULT_TOKEN_FILE = Path.home() / ".quanlan-license-service-token"


def read_token(path: Path) -> str:
    env_token = os.environ.get("QUANLAN_LICENSE_SERVICE_TOKEN")
    if env_token:
        return env_token
    if not path.exists():
        raise RuntimeError(
            "Local license service token is missing. Start the elevated license service first: "
            "powershell.exe -ExecutionPolicy Bypass -File "
            "C:\\Users\\XGN\\.codex\\skills\\quanlan-license-generator\\scripts\\start_license_service_admin.ps1"
        )
    return path.read_text(encoding="utf-8").strip()


def request_license(url: str, token: str, payload: dict) -> dict:
    data = json.dumps(payload, ensure_ascii=False).encode("utf-8")
    req = urllib.request.Request(
        url,
        data=data,
        method="POST",
        headers={
            "Content-Type": "application/json; charset=utf-8",
            "X-License-Service-Token": token,
        },
    )
    try:
        with urllib.request.urlopen(req, timeout=90) as resp:
            return json.loads(resp.read().decode("utf-8"))
    except urllib.error.HTTPError as exc:
        body = exc.read().decode("utf-8", errors="replace")
        raise RuntimeError(f"license service HTTP {exc.code}: {body}") from exc


def health_url(generate_url: str) -> str:
    if generate_url.endswith("/generate"):
        return generate_url[:-len("/generate")] + "/health"
    return generate_url.rstrip("/") + "/health"


def check_health(url: str) -> dict:
    with urllib.request.urlopen(health_url(url), timeout=5) as resp:
        return json.loads(resp.read().decode("utf-8"))


def main() -> int:
    parser = argparse.ArgumentParser(description="Request a license from the local elevated Quanlan license service.")
    parser.add_argument("--text", help="Raw request text.")
    parser.add_argument("--text-file", help="UTF-8 text file containing raw request text.")
    parser.add_argument("--machine-code", help="Machine/effective identifier.")
    parser.add_argument("--days", type=int, help="Validity days.")
    parser.add_argument("--url", default=os.environ.get("QUANLAN_LICENSE_SERVICE_URL", DEFAULT_URL))
    parser.add_argument("--token-file", default=os.environ.get("QUANLAN_LICENSE_SERVICE_TOKEN_FILE", str(DEFAULT_TOKEN_FILE)))
    args = parser.parse_args()

    text = args.text or ""
    if args.text_file:
        text += "\n" + Path(args.text_file).read_text(encoding="utf-8", errors="replace")

    payload = {"text": text}
    if args.machine_code:
        payload["machine_code"] = args.machine_code
    if args.days:
        payload["days"] = args.days

    try:
        health = check_health(args.url)
        if not health.get("admin"):
            raise RuntimeError(
                "local license service is running but not elevated. "
                "Close old service instances and start run_license_service_admin.cmd as administrator."
            )
        body = request_license(args.url, read_token(Path(args.token_file)), payload)
    except Exception as exc:
        raise SystemExit(str(exc)) from exc
    if not body.get("ok"):
        raise SystemExit(body.get("error") or "license service failed")
    sys.stdout.write(str(body.get("license") or ""))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
