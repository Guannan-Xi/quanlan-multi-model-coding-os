---
name: cross-thread-reuse-check
description: Use for every new user instruction, task, bugfix, optimization, code change, document creation, research request, or continuation request unless the user explicitly disables cross-thread lookup. Before doing fresh work, search other Codex conversations/threads for prior progress, decisions, artifacts, file paths, commands, measurements, failures, or reusable outputs so Codex can continue existing work and avoid rebuilding from scratch. Trigger especially for requests meaning "check other conversations first", "what was done before", "do not repeat work", "reuse prior results", "continue previous progress", "kua duihua fuyong", or "bu yao chongfu zao lunzi".
---

# Cross Thread Reuse Check

## Purpose

Run a small cross-thread reuse check before starting substantive work. The goal is to find prior progress from other Codex conversations, reuse it when relevant, and avoid repeating work the user already paid for.

## Default Workflow

1. Identify the current work target.
   - Extract compact search keys: project name, repo path, feature, product, file name, error text, artifact type, Chinese/English aliases, and user-stated objective.
   - If the task is trivial and self-contained, keep the check lightweight but still consider whether a known prior artifact could exist.

2. Look for related conversations first.
   - Use `tool_search` to find thread tools such as `list_threads`, `read_thread`, `send_message_to_thread`, `create_thread`, or related thread-management tools.
   - Prefer thread titles, metadata, summaries, and recency before reading full conversations.
   - Search for 2-5 strongest keys rather than broad terms like "code" or "project".

3. Read only likely matches.
   - Open the most relevant thread summaries or slices, not entire unrelated histories.
   - Stop reading once enough reusable context is found.
   - Do not expose secrets, credentials, private unrelated content, or irrelevant personal details.

4. Extract reusable handoff facts.
   - Preserve exact paths, thread IDs, artifact names, commands, dates, measurements, error messages, decisions, open TODOs, and user preferences.
   - Mark each item as `verified` when it came from a read thread or local artifact, and `inferred` when it is a best guess.
   - Prefer a compact handoff over copying long messages.

5. Reuse before rebuilding.
   - Continue from existing files, outputs, branches, reports, plans, measurements, or decisions when they fit the current task.
   - If prior work conflicts with the current request, let the newest user instruction win and mention the conflict briefly.
   - If no relevant prior work is found, continue normally and avoid over-searching.

## Tool Fallback

- If thread tools are unavailable, say briefly that cross-thread lookup is not available in the current toolset.
- Then use local workspace search, current conversation context, and any paths or artifacts the user supplied.
- Ask one concise question only when the missing prior context is necessary and cannot be discovered.

## Reporting Pattern

Keep user-facing reporting short:

- During work: mention the found prior thread or say no relevant prior thread was found.
- Final answer: include reused artifacts or decisions only when they affected the result.
- For coding tasks, fold this into the normal implementation summary instead of creating a separate report.

## Guardrails

- Do not bulk-read unrelated conversations.
- Do not treat old progress as authoritative when newer user instructions disagree.
- Do not invent prior work. If lookup fails or tools are missing, say so plainly.
- Do not repeat work when a prior artifact or decision is clearly reusable.
