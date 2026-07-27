---
name: preserve-model-connection-fields
description: Preserve model connection fields when updating provider profiles, keys, base URLs, relay channels, or MiniMax/DeepSeek/OpenAI/GPT Image/GPT-Pro settings.
---

# Preserve Model Connection Fields

Use this skill for any task that changes model connection information, including:

- Provider/profile JSON such as GreatWall Link, DST, FHL, DeepSeek, MiniMax, OpenAI, GPT Image, GPT-Pro.
- API base URLs, model names, provider names, and key files.
- Copying shared relay config between Quanlan/XGN projects.
- Running a connection update based on user-provided channel snippets.

## Core Rule

Treat every user-provided update as a patch, not a replacement.

- Only change providers, channels, fields, or key files the user explicitly mentioned.
- Preserve every existing provider, channel, field, key, model name, URL, fallback, and profile setting that the update did not mention.
- Do not clear a field merely because it is absent from the new update.
- Do not replace a whole profile object unless the user explicitly asks to reset or overwrite that entire profile.
- Do not infer that an omitted channel is removed, disabled, invalid, or deprecated.
- Never print, summarize, or expose secret values. Report only configured/not configured, path, length, or test status.

## Merge Workflow

1. Identify the exact target profile/channel names in the user request.
2. Read the current config narrowly and map existing fields for only those targets.
3. Build a field-level patch from the user request:
   - If the user gives a URL, update only the relevant base URL field(s).
   - If the user gives a key, update only that channel's key file.
   - If the user gives a model, update only that model field.
   - If the user gives a new provider/profile name, add or update that named profile without deleting sibling profiles.
4. Apply the patch while preserving all unrelated and unmentioned values.
5. Verify with a structural/status check that no unmentioned profiles or key files disappeared.

## Safety Checks

Before editing:

- Note which profile IDs and key files are in scope.
- If a requested mapping is ambiguous, choose the least destructive interpretation and preserve existing values.

After editing:

- Compare profile IDs before/after; unmentioned IDs must remain.
- Compare key-file existence before/after; unmentioned key files must remain.
- If testing live APIs, do not spend quota unless the user explicitly requested real generation/audio.

## Reporting

In the final response, say:

- Which named profiles/channels were updated.
- Which categories were intentionally preserved.
- Which checks ran.

Do not include plaintext keys.
