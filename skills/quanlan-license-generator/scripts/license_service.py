import argparse
import ctypes
import json
import os
import secrets
import sys
import traceback
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Lock

from generate_license import extract_request, generate_with_gui


DEFAULT_HOST = "127.0.0.1"
DEFAULT_PORT = 18765
DEFAULT_TOOL = Path("D:\\Quanlan\\\u4ea7\u54c1\u548c\u516c\u53f8\u8d44\u6599\\C64RS\\license_tool\\license_gen.exe")
DEFAULT_TOKEN_FILE = Path.home() / ".quanlan-license-service-token"
SERVICE_BUILD = "hidden-controls-20260604"


def is_admin() -> bool:
    try:
        return bool(ctypes.windll.shell32.IsUserAnAdmin())
    except Exception:
        return False


def load_or_create_token(path: Path) -> str:
    if path.exists():
        return path.read_text(encoding="utf-8").strip()
    token = secrets.token_urlsafe(32)
    path.write_text(token, encoding="utf-8")
    return token


def json_response(handler: BaseHTTPRequestHandler, status: int, body: dict):
    data = json.dumps(body, ensure_ascii=False).encode("utf-8")
    handler.send_response(status)
    handler.send_header("Content-Type", "application/json; charset=utf-8")
    handler.send_header("Content-Length", str(len(data)))
    handler.end_headers()
    handler.wfile.write(data)


def make_handler(token: str, tool_path: Path, timeout: float, lock: Lock):
    class Handler(BaseHTTPRequestHandler):
        server_version = "QuanlanLicenseService/1.0"

        def log_message(self, fmt, *args):
            sys.stderr.write("%s - %s\n" % (self.address_string(), fmt % args))

        def do_GET(self):
            if self.path == "/health":
                json_response(self, 200, {
                    "ok": True,
                    "admin": is_admin(),
                    "pid": os.getpid(),
                    "build": SERVICE_BUILD,
                    "foreground_fallback": os.environ.get("QUANLAN_LICENSE_ALLOW_FOREGROUND_FALLBACK") == "true",
                })
                return
            json_response(self, 404, {"ok": False, "error": "not found"})

        def do_POST(self):
            if self.path != "/generate":
                json_response(self, 404, {"ok": False, "error": "not found"})
                return

            if self.headers.get("X-License-Service-Token", "") != token:
                json_response(self, 401, {"ok": False, "error": "unauthorized"})
                return

            try:
                if not is_admin():
                    raise PermissionError(
                        "Quanlan license service is running without administrator privileges. "
                        "Restart it with run_license_service_admin.cmd."
                    )

                length = int(self.headers.get("Content-Length", "0"))
                payload = json.loads(self.rfile.read(length).decode("utf-8"))
                raw_text = str(payload.get("text") or "")
                machine_code = str(payload.get("machine_code") or "").strip().upper()
                days = payload.get("days")
                if machine_code:
                    request_text = f"{machine_code} {days or ''}"
                    machine_code, parsed_days = extract_request(request_text, 365)
                    days = int(days or parsed_days)
                else:
                    machine_code, days = extract_request(raw_text, int(payload.get("default_days") or 365))

                with lock:
                    license_text = generate_with_gui(tool_path, machine_code, int(days), timeout)

                json_response(self, 200, {
                    "ok": True,
                    "machine_code": machine_code,
                    "days": int(days),
                    "license": license_text,
                })
            except Exception as exc:
                traceback.print_exc()
                json_response(self, 500, {"ok": False, "error": str(exc)})

    return Handler


def main() -> int:
    parser = argparse.ArgumentParser(description="Local elevated Quanlan license generation service.")
    parser.add_argument("--host", default=os.environ.get("QUANLAN_LICENSE_SERVICE_HOST", DEFAULT_HOST))
    parser.add_argument("--port", type=int, default=int(os.environ.get("QUANLAN_LICENSE_SERVICE_PORT", DEFAULT_PORT)))
    parser.add_argument("--tool", default=os.environ.get("QUANLAN_LICENSE_TOOL", str(DEFAULT_TOOL)))
    parser.add_argument("--timeout", type=float, default=float(os.environ.get("QUANLAN_LICENSE_TIMEOUT", "45")))
    parser.add_argument("--token-file", default=os.environ.get("QUANLAN_LICENSE_SERVICE_TOKEN_FILE", str(DEFAULT_TOKEN_FILE)))
    args = parser.parse_args()

    token = os.environ.get("QUANLAN_LICENSE_SERVICE_TOKEN") or load_or_create_token(Path(args.token_file))
    server = ThreadingHTTPServer((args.host, args.port), make_handler(token, Path(args.tool), args.timeout, Lock()))
    print(f"Quanlan license service listening on http://{args.host}:{args.port}", flush=True)
    print(f"Token file: {args.token_file}", flush=True)
    server.serve_forever()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
