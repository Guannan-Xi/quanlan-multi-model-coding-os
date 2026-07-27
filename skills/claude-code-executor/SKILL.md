---
name: claude-code-executor
description: Use Claude Code CLI as a bounded local executor from Codex; Codex plans, delegates implementation, then reviews the diff and decisions.
---

# Claude Code Executor

Use Codex as the controller. Claude Code is only the bounded implementation subprocess.

## Role split

Codex:
- understand the request
- interpret multimodal inputs
- extract requirements and constraints
- design the approach
- split the work into a small task
- write the Claude task file
- decide whether Claude Code is needed
- review `git diff`
- validate the final result

Claude Code:
- read the current repository
- implement only the bounded task
- run relevant tests
- report changed files, tests, and risks

## Multimodal inputs

When the request comes from an image, screenshot, UI design, audio, video, PDF, document, table, or uploaded file, Codex must extract the actual task and write it into `.ai/CLAUDE_TASK.md`.

Codex must do the interpretation work. Claude Code must not be asked to infer requirements from raw multimodal artifacts.

## Workflow

1. Choose the repository.
   - Prefer the current directory.
   - If it is not the target repo, use `scripts\select_repo.ps1` to search the configured roots.
2. Check the working tree with `git status --short`.
3. Preserve any unrelated user changes.
4. Create `.ai/` if needed.
5. Write `.ai/CLAUDE_TASK.md` with goal, context, constraints, likely files, implementation steps, acceptance criteria, do-not-change rules, test command, and final report format.
6. Run Claude non-interactively through `scripts\run_claude_task.ps1`.
7. Read `.ai/CLAUDE_RESULT.md`, `git diff`, and `git status --short`.
8. Review the diff directly and decide accept, revise, or stop.

## Task file shape

Use this structure in `.ai/CLAUDE_TASK.md`:

```markdown
Implement the task described below.

Goal:
- ...

Context:
- ...

Multimodal interpretation:
- ...

Constraints:
- Keep changes minimal.
- Do not refactor unrelated code.
- Do not modify formatting-only files.
- Stay inside the current repository.
- Preserve existing user changes.

Files likely involved:
- ...

Implementation steps:
- ...

Acceptance criteria:
- ...

Do not change:
- ...

Test command:
- ...

Final report:
- Changed files
- Tests run
- Risks
- Remaining gaps
```

## Never do

- Do not start interactive `claude`.
- Do not let Claude Code pick the architecture.
- Do not expand a bounded task into a broad refactor.
- Do not bundle unrelated tasks into one Claude call.
- Do not accept changes without reviewing the diff.
- Do not ask Claude Code to interpret raw images, audio, video, PDF, or documents for requirement discovery.

## Environment

If Headroom is in use, check `http://127.0.0.1:8787/livez` first.
Prefer one-shot non-interactive CLI calls such as `claude -p "<task prompt>"`.
