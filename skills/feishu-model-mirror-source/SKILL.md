---
name: feishu-model-mirror-source
description: Use when changing, testing, syncing, repairing, deduping, or explaining QuanLan/XGN model connection libraries, model routes, provider profiles, MiniMax/TTS/image/search/DeepSeek/Gemini/Grok entries, Feishu-sourced model docs, or any issue where local defaults may overwrite Feishu model connection fields.
---

# Feishu Model Mirror Source

Use this skill to enforce the user's model-library rule:

```text
Feishu is the source of truth for model connection fields.
Local files may preserve runtime state, but must not rewrite Feishu provider/model/base_url/role fields.
```

## Strict Mirror Rule

For model connections, treat these fields as Feishu-owned when the entry is sourced from Feishu:

- provider name
- display name
- model id
- base URL / endpoint
- role / capability mapping
- channel/source labels
- documentation notes and intended usage

Local project state may store only runtime overlays:

- key configured/not configured
- key file reference
- test status
- last tested time
- latency/error summaries
- selected active route derived from Feishu entries
- user-visible readiness notes

Do not let `defaults`, `DST`, fallback JSON, cached library rows, or old active routes overwrite Feishu-owned fields.

## Required Workflow

1. Find the Feishu source or Feishu mirror artifact first.
2. Find local defaults/cache/active route files second.
3. Compare by stable identity:
   - source/doc token when available
   - normalized base URL + model + provider
   - role/capability
   - key reference only as runtime overlay, not source identity
4. Rebuild route candidates from Feishu-sourced entries.
5. Preserve runtime overlays by merging them onto Feishu entries.
6. Drop or mark non-Feishu defaults as `fallback_stale` unless the user explicitly asks for fallback mode.
7. Verify public settings/API no longer choose a local default over a Feishu source entry.

## MiniMax / TTS Rule

For MiniMax voice/BGM, never conclude from local defaults alone.

If Feishu lists MiniMax entries such as official `minimaxi.com` routes, the model center must prefer those Feishu-sourced fields over local `DST` or other relay defaults unless Feishu itself says otherwise.

Readiness is separate from identity:

```text
Feishu identity: provider/model/base_url/role
Runtime readiness: key configured, probe passed, real TTS generated
```

A connection may be correctly mirrored from Feishu but still fail readiness because no real audio probe has succeeded.

## What To Report

For every model-route fix, report:

```text
Feishu source found: yes/no/path
Local overwrite found: yes/no/path
Fields restored from Feishu:
Runtime overlays preserved:
Non-Feishu defaults dropped/marked:
Verification:
```

Do not print secrets or key values. Report only configured/empty, key reference path if safe, and test status.

## Tooling

Use `quanlan-command-runner` for fragile Windows operations:

```powershell
python C:\Users\XGN\.codex\tools\quanlan-runner\qlrun.py safe-grep --root D:\Quanlan\Codes\Python\xgn-assistant-release --pattern "minimax|Feishu|source|step_routes"
python C:\Users\XGN\.codex\tools\quanlan-runner\qlrun.py json-check --file D:\path\model-library.json
```

Use project-specific scripts or narrow patches for actual sync changes. Do not solve mirror consistency by hand-editing one active route unless the code path that reintroduces the local default is also fixed or explicitly parked.
