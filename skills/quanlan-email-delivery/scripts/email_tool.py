from __future__ import annotations

import argparse
import json
import os
import shutil
import smtplib
import zipfile
from datetime import datetime
from email.message import EmailMessage
from pathlib import Path
from typing import Any


DEFAULT_SOURCE = Path(r"D:\Quanlan\Codes\Python\著作解读")
CONFIG_REL = Path("config") / "运行开关.json"
PASSWORD_FILE = "smtp_password.txt"


def read_json(path: Path) -> dict[str, Any]:
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
        return data if isinstance(data, dict) else {}
    except Exception:
        return {}


def write_json(path: Path, data: dict[str, Any]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def as_list(value: Any) -> list[str]:
    if isinstance(value, str):
        return [x.strip() for x in value.split(",") if x.strip()]
    if isinstance(value, list):
        return [str(x).strip() for x in value if str(x).strip()]
    return []


def load_email_config(project: Path) -> dict[str, Any]:
    root = read_json(project / CONFIG_REL)
    config = root.get("email_delivery", {})
    return config if isinstance(config, dict) else {}


def password_info(project: Path, config: dict[str, Any]) -> tuple[str, str, str]:
    env_name = str(config.get("password_env") or "AMP_SMTP_PASSWORD").strip()
    if env_name and os.getenv(env_name):
        return str(os.getenv(env_name) or "").strip(), f"环境变量 {env_name}", ""
    password_file = str(config.get("password_file") or PASSWORD_FILE).strip() or PASSWORD_FILE
    path = Path(password_file)
    if not path.is_absolute():
        path = project / path
    if not path.exists():
        return "", "", f"授权码文件不存在：{path}"
    value = path.read_text(encoding="utf-8-sig").strip()
    if not value:
        return "", "", f"授权码文件为空：{path}"
    return value, f"授权码文件 {path}", ""


def runtime_settings(project: Path) -> dict[str, Any]:
    config = load_email_config(project)
    password, password_source, password_reason = password_info(project, config)
    sender = str(config.get("from") or config.get("username") or "").strip()
    username = str(config.get("username") or sender).strip()
    try:
        port = int(config.get("smtp_port") or 465)
    except Exception:
        port = 465
    return {
        "enabled": bool(config.get("enabled")),
        "host": str(config.get("smtp_host") or "").strip(),
        "port": port,
        "use_ssl": bool(config.get("use_ssl", True)),
        "username": username,
        "sender": sender,
        "recipients": as_list(config.get("to")),
        "password": password,
        "password_source": password_source,
        "password_reason": password_reason,
        "max_attachment_mb": int(config.get("max_attachment_mb") or 20),
    }


def public_settings(settings: dict[str, Any]) -> dict[str, Any]:
    return {
        "enabled": settings.get("enabled"),
        "host": settings.get("host"),
        "port": settings.get("port"),
        "use_ssl": settings.get("use_ssl"),
        "username": settings.get("username"),
        "sender": settings.get("sender"),
        "recipients": settings.get("recipients"),
        "password_source": settings.get("password_source") or settings.get("password_reason"),
    }


def missing_fields(settings: dict[str, Any]) -> list[str]:
    missing = []
    for key in ("host", "port", "username", "sender", "password"):
        if not settings.get(key):
            missing.append(key)
    if not settings.get("recipients"):
        missing.append("to")
    return missing


def open_smtp(settings: dict[str, Any]):
    if settings["use_ssl"]:
        return smtplib.SMTP_SSL(settings["host"], int(settings["port"]), timeout=30)
    smtp = smtplib.SMTP(settings["host"], int(settings["port"]), timeout=30)
    smtp.ehlo()
    smtp.starttls()
    smtp.ehlo()
    return smtp


def connect_login(settings: dict[str, Any]):
    smtp = open_smtp(settings)
    smtp.login(str(settings["username"]), str(settings["password"]))
    return smtp


def zip_folder(folder: Path, max_mb: int) -> Path:
    out_dir = folder / "_邮件发送"
    out_dir.mkdir(parents=True, exist_ok=True)
    zip_path = out_dir / f"{folder.name}.zip"
    with zipfile.ZipFile(zip_path, "w", compression=zipfile.ZIP_DEFLATED) as zf:
        for path in folder.rglob("*"):
            if not path.is_file() or "_邮件发送" in path.parts:
                continue
            zf.write(path, path.relative_to(folder).as_posix())
    if max_mb > 0 and zip_path.stat().st_size > max_mb * 1024 * 1024:
        raise RuntimeError(f"附件超过限制：{zip_path.stat().st_size / 1024 / 1024:.1f}MB > {max_mb}MB")
    return zip_path


def command_copy_config(args: argparse.Namespace) -> int:
    source = Path(args.source)
    target = Path(args.target)
    src_config = read_json(source / CONFIG_REL)
    email_config = src_config.get("email_delivery", {})
    if not isinstance(email_config, dict):
        raise SystemExit("source email_delivery config not found")
    dst_root = read_json(target / CONFIG_REL)
    dst_root["email_delivery"] = email_config
    password_src = source / PASSWORD_FILE
    password_dst = target / PASSWORD_FILE
    result = {
        "config": "would_write" if args.dry_run else "written",
        "target_config": str(target / CONFIG_REL),
        "password": "missing_source",
        "password_target": str(password_dst),
    }
    if not args.dry_run:
        write_json(target / CONFIG_REL, dst_root)
    if password_src.exists():
        if password_dst.exists() and not args.overwrite_password:
            result["password"] = "kept_existing"
        else:
            result["password"] = "would_copy" if args.dry_run else "copied"
            if not args.dry_run:
                shutil.copy2(password_src, password_dst)
    print(json.dumps(result, ensure_ascii=False, indent=2))
    return 0


def command_test(args: argparse.Namespace) -> int:
    project = Path(args.project)
    settings = runtime_settings(project)
    result: dict[str, Any] = {"ok": False, "sent": False, "smtp": public_settings(settings)}
    missing = missing_fields(settings)
    if missing:
        result["reason"] = "邮件配置缺失：" + "、".join(missing)
        print(json.dumps(result, ensure_ascii=False, indent=2))
        return 2
    smtp = None
    try:
        smtp = connect_login(settings)
        if args.send_test:
            msg = EmailMessage()
            msg["From"] = settings["sender"]
            msg["To"] = ", ".join(settings["recipients"])
            msg["Subject"] = args.subject or "QuanLan SMTP test"
            msg.set_content(f"QuanLan SMTP test\nTime: {datetime.now().isoformat(timespec='seconds')}\n")
            smtp.send_message(msg)
            result["sent"] = True
        result["ok"] = True
    except Exception as exc:
        result["error_type"] = type(exc).__name__
        result["error"] = str(exc)
    finally:
        try:
            if smtp:
                smtp.quit()
        except Exception:
            pass
    print(json.dumps(result, ensure_ascii=False, indent=2))
    return 0 if result["ok"] else 1


def command_send(args: argparse.Namespace) -> int:
    project = Path(args.project)
    settings = runtime_settings(project)
    override_to = as_list(getattr(args, "to", ""))
    if override_to:
        settings["recipients"] = override_to
    result: dict[str, Any] = {"ok": False, "sent": False, "smtp": public_settings(settings)}
    missing = missing_fields(settings)
    if missing:
        result["reason"] = "邮件配置缺失：" + "、".join(missing)
        print(json.dumps(result, ensure_ascii=False, indent=2))
        return 2
    src = Path(args.path)
    attachment = zip_folder(src, settings["max_attachment_mb"]) if src.is_dir() else src
    msg = EmailMessage()
    msg["From"] = settings["sender"]
    msg["To"] = ", ".join(settings["recipients"])
    msg["Subject"] = args.subject or f"QuanLan delivery: {attachment.name}"
    msg.set_content(args.body or f"附件：{attachment}\n")
    msg.add_attachment(attachment.read_bytes(), maintype="application", subtype="octet-stream", filename=attachment.name)
    if args.dry_run:
        result.update({"ok": True, "dry_run": True, "attachment": str(attachment)})
        print(json.dumps(result, ensure_ascii=False, indent=2))
        return 0
    smtp = None
    try:
        smtp = connect_login(settings)
        smtp.send_message(msg)
        result.update({"ok": True, "sent": True, "attachment": str(attachment)})
    except Exception as exc:
        result["error_type"] = type(exc).__name__
        result["error"] = str(exc)
    finally:
        try:
            if smtp:
                smtp.quit()
        except Exception:
            pass
    print(json.dumps(result, ensure_ascii=False, indent=2))
    return 0 if result["ok"] else 1


def main() -> int:
    parser = argparse.ArgumentParser(description="QuanLan SMTP email helper. Does not print passwords.")
    sub = parser.add_subparsers(dest="command", required=True)

    p = sub.add_parser("copy-config")
    p.add_argument("--source", default=str(DEFAULT_SOURCE))
    p.add_argument("--target", required=True)
    p.add_argument("--overwrite-password", action="store_true")
    p.add_argument("--dry-run", action="store_true")
    p.set_defaults(func=command_copy_config)

    p = sub.add_parser("test")
    p.add_argument("--project", default=str(DEFAULT_SOURCE))
    p.add_argument("--send-test", action="store_true")
    p.add_argument("--subject", default="")
    p.set_defaults(func=command_test)

    p = sub.add_parser("send")
    p.add_argument("--project", default=str(DEFAULT_SOURCE))
    p.add_argument("--path", required=True)
    p.add_argument("--subject", default="")
    p.add_argument("--body", default="")
    p.add_argument("--to", default="")
    p.add_argument("--dry-run", action="store_true")
    p.set_defaults(func=command_send)

    args = parser.parse_args()
    return int(args.func(args))


if __name__ == "__main__":
    raise SystemExit(main())
