---
name: headroom
description: Keep and repair chopratejas/headroom for Codex Desktop token optimization. Use at conversation start, when the user asks about token savings, says Headroom/Codex routing is broken, says conversations are stuck during thinking, asks to repair/fix Headroom, or mentions the local proxy on 127.0.0.1:8787. Avoid per-turn checks and repeated restarts because they can create avoidable background process churn.
---

# Headroom

Use this skill at most once near the start of a conversation, when the user asks about token savings, or when routing appears broken. Do not run it before and after every user turn.

## Resource guardrails

- Do not repeatedly start Headroom in a loop. If startup fails once, report the failure and continue without retry storms.
- Do not stop or reinstall the Headroom process until you know whether the active Codex session depends on `http://127.0.0.1:8787/v1`. If it does, preserve the current process and repair via a side path first.
- Do not run `perf --hours 24` unless the user asks for a detailed report; it is optional and heavier than a status check.
- A normal coding turn should not run Headroom status scripts unless this conversation has not checked Headroom yet or token routing is the topic.
- Keep status output short. Do not tail large logs unless debugging a concrete failure.

## Required Checks

1. Run `C:\Users\QuanLan?\.headroom\headroom-status.ps1`.
2. If it reports Headroom is not enabled or has no listener, run `C:\Users\QuanLan?\.headroom\start-headroom.ps1`, then run the status script again.
3. Confirm whether `C:\Users\QuanLan?\.codex\config.toml` routes the active OpenAI-compatible provider through `http://127.0.0.1:8787/v1` or directly to `https://greatwalllink.top/v1`.
4. Report the latest available savings numbers from the status script:
   - original tokens
   - optimized tokens
   - saved tokens
   - savings rate

## Repair Mode

Use this section when the user asks to fix Headroom, Codex gets stuck in the thinking step, or logs show repeated Headroom warnings.

1. First read `C:\Users\QuanLan?\.codex\config.toml`.
   - If the active provider `base_url` is direct `https://greatwalllink.top/v1`, it is safe for the current Codex turn to stop/restart Headroom.
   - If the active provider `base_url` is `http://127.0.0.1:8787/v1`, do not kill the current listener first. Repair a separate environment or prepare a replacement process, then switch only after a health check passes.
2. Check the current listener:
   - `Invoke-WebRequest http://127.0.0.1:8787/livez -UseBasicParsing -TimeoutSec 5`
   - `Get-CimInstance Win32_Process | Where-Object { $_.CommandLine -match 'headroom|8787' }`
3. Inspect only the recent log tail unless deeper debugging is required:
   - `Get-Content C:\Users\QuanLan?\.headroom\logs\proxy.log -Tail 120`
4. If logs show `No module named 'headroom._core'`, do not assume this alone is fatal. The startup script intentionally sets `HEADROOM_REQUIRE_RUST_CORE=false`, allowing Python-only degraded mode.
5. If logs show requests going to `https://api.openai.com/v1` with `401`, verify startup uses `--openai-api-url https://greatwalllink.top/v1` and that the process was started by `C:\Users\QuanLan?\.headroom\start-headroom.ps1`.
6. Avoid `pip install --upgrade headroom-ai` as a first repair step on Windows. Newer source distributions may try to compile Rust with maturin and fail if MSVC/Rust prerequisites are incomplete. Prefer restoring the known working `headroom-ai==0.20.15` first, then consider upgrades only after preserving a rollback path.
7. After any restart, validate:
   - `/livez` returns HTTP 200.
   - `headroom-status.ps1` reports enabled and savings numbers.
   - The log shows `Headroom Proxy started` and no repeated upstream `401` for normal Codex requests.

## Operating Notes

- The upstream OpenAI-compatible API target is `https://greatwalllink.top/v1`.
- The local Headroom proxy listens on `http://127.0.0.1:8787`.
- The startup script sets `HEADROOM_REQUIRE_RUST_CORE=false` so Headroom may run in Python-only degraded mode if the optional Rust extension is unavailable.
- Use `C:\Users\QuanLan?\.local\bin\headroom.cmd perf --hours 24` for a fuller report.
- Use `C:\Users\QuanLan?\.headroom\logs\proxy.log` only when debugging startup or routing failures.

Keep reports concise. Mention that new Codex Desktop sessions may need a restart/reload before config changes take effect.

## Codex Desktop tool compatibility warning

Headroom is good for token optimization, but on the current OpenAI-compatible relay path it may sanitize Responses tools and drop Codex Desktop-only tools such as `codex_app`, Browser, `web_search`, tool search, or Node REPL helpers.

When the user asks to manage/inspect other Codex threads, run Browser validation, or coordinate automations, first check `C:\Users\QuanLan?\.headroom\logs\proxy.log` for `Responses relay tool sanitizer` warnings. If warnings show dropped desktop tools, do not keep retrying the same control-plane task through Headroom; explain the limitation and recommend either a native tool-enabled Codex route or a temporary non-Headroom route for control-plane work.

Safe default: use Headroom for long coding context; avoid relying on it for desktop-control tasks until tool passthrough is confirmed.
