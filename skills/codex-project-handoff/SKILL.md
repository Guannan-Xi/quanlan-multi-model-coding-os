---
name: codex-project-handoff
description: "Use for software project/Git work: develop, debug, refactor, review, deploy, hand off, commit, or push; enforce docs, scope, secrets, verification, and commits."
---

# Codex Project Handoff

Use this skill as a lightweight engineering hygiene loop for project development and maintenance.

## Start-of-Work Reminder

At the start of a project task, briefly remind the user that you are applying this workflow:

> I will use the project handoff workflow: read project docs, keep the change scoped, protect secrets, verify, then document/commit/push when appropriate.

Do not over-explain; one short sentence is enough.

## Default Workflow

1. Map the project narrowly.
   - Prefer `git status`, `rg --files`, shallow listings, and targeted reads.
   - Read `README.md`, `PRODUCT.md`, `AGENTS.md`, and relevant docs when present.
   - Check whether the repo has remotes and whether the working tree is dirty.

2. Implement with a tight scope.
   - Preserve existing patterns.
   - Do not refactor unrelated code.
   - Do not overwrite user changes.
   - Before edits, state what files or areas you are about to change.

3. Protect secrets and private data.
   - Never commit `.env`, API keys, tokens, SMTP passwords, OAuth credentials, customer data, real EEG data, Feishu chat logs, queues, generated logs, caches, or bulky runtime outputs.
   - If sensitive-looking files appear in `git status`, update `.gitignore` before staging.
   - Prefer `.env.example` and configuration templates for documentation.

4. Verify before finishing.
   - Run the narrowest meaningful check first: syntax check, unit test, build, local server smoke test, browser check, or script dry run.
   - If verification cannot run, state exactly why and what risk remains.

5. Update project memory when behavior changes.
   - Update `README.md` for run/setup changes.
   - Update `PRODUCT.md` for product scope, naming, or safety boundaries.
   - Update `CHANGELOG.md` or a compact handoff note for meaningful milestones.
   - Update `AGENTS.md` when a rule should persist for future Codex runs.

6. Use Git deliberately.
   - Before committing, run `git status` and inspect staged file names for secrets or private data.
   - Use clear commit messages, not `update` or `fix`.
   - Commit after a coherent unit of work.
   - Push when the user requested GitHub/Git sync, release/deployment readiness, or "工程收尾"; otherwise report the commit state and next command.

## Final Response Checklist

For development or maintenance tasks, include a compact checklist in the final answer:

- Files changed or main areas touched.
- Verification run and result.
- Git action: committed/pushed, or not committed with reason.
- Remaining risk or next step, if any.

Keep it concise. If the task was tiny, one sentence plus verification is enough.

## Useful User Shortcut

When the user says any of these, apply the full workflow automatically:

- `按工程收尾流程处理`
- `检查、验证、更新文档、commit、push`
- `完成后提交到 GitHub`
- `维护这个项目`
- `让其他模型也能继续做`
