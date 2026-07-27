---
name: quanlan-email-delivery
description: "Use for QuanLan SMTP/email delivery: config copy, smtp_password.txt, 运行开关 email settings, test sends, packaged materials, and SMTP failures."
---

# QuanLan Email Delivery

Use this skill when the user asks for 邮件发送, SMTP, email delivery, 邮箱测试, 自动发邮件, sending generated assets by email, or copying email config between QuanLan projects.

## Rules

- Never print SMTP authorization codes or password file contents.
- Prefer `scripts/email_tool.py` for deterministic copy/test/send operations.
- Default source project is `D:\Quanlan\Codes\Python\著作解读`.
- Default password file is `smtp_password.txt`; environment variable `AMP_SMTP_PASSWORD` takes precedence when configured.
- Keep email failures non-destructive: report stage, error type, and hint; do not delete generated packages.

## Copy Email Config

Copy `email_delivery` config and `smtp_password.txt` from the source project to a target project:

```powershell
& python "C:\Users\XGN\.agents\skills\quanlan-email-delivery\scripts\email_tool.py" copy-config --target "D:\Quanlan\Codes\Python\视频号\new2"
```

Options:

- `--source PATH`: override source project.
- `--overwrite-password`: replace existing target `smtp_password.txt`.
- `--dry-run`: show actions without writing.

## Test SMTP

```powershell
& python "C:\Users\XGN\.agents\skills\quanlan-email-delivery\scripts\email_tool.py" test --project "D:\Quanlan\Codes\Python\著作解读" --send-test
```

Without `--send-test`, it only connects and logs in.

## Send A File Or Folder

```powershell
& python "C:\Users\XGN\.agents\skills\quanlan-email-delivery\scripts\email_tool.py" send --project "D:\Quanlan\Codes\Python\著作解读" --path "D:\path\to\output.zip" --subject "素材包"
```

If `--path` is a folder, the script zips it into `_邮件发送/<folder>.zip` before sending.

## Config Shape

Expected config is under `config/运行开关.json`:

```json
{
  "email_delivery": {
    "enabled": true,
    "smtp_host": "smtp.qq.com",
    "smtp_port": 465,
    "use_ssl": true,
    "username": "sender@qq.com",
    "from": "sender@qq.com",
    "to": ["receiver@qq.com"],
    "password_env": "AMP_SMTP_PASSWORD",
    "password_file": "smtp_password.txt",
    "max_attachment_mb": 500,
    "subject_template": "著作解读分集完成：{part_name}"
  }
}
```

Do not include the actual authorization code in JSON. Keep it in `smtp_password.txt` or an environment variable.
