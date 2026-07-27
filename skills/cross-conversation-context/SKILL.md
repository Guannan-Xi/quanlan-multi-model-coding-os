---
name: cross-conversation-context
description: Use when the user asks to reference, recover, compare, continue, remember, or stay consistent with previous/other Codex conversations or threads.
---

# Cross Conversation Context

Use this skill to bring relevant context from other Codex conversations into the current task without flooding the context window or exposing unrelated private material.

## When To Use

- The user explicitly asks to reference another conversation, thread, previous chat, or earlier work.
- The user says "last time", "as before", "continue that", "same as the other conversation", or similar wording and local context is insufficient.
- A task depends on a decision, path, command, artifact, bug, or preference that likely exists in another Codex thread.
- The user asks for persistent or cross-conversation memory behavior.

Do not search other conversations for ordinary standalone tasks when the current thread has enough context.

## Core Workflow

1. Identify the missing context.
   - State the specific fact or artifact needed, such as a thread title, file path, decision, command output, generated file, or project status.
   - If the target conversation is ambiguous, first search thread metadata/titles when tools are available.

2. Use thread tools when available.
   - Search for `list_threads`, `read_thread`, `send_message_to_thread`, or related thread tools with `tool_search`.
   - Prefer listing/searching thread summaries or titles before reading full thread content.
   - Read only the most likely matching thread(s), then only the slices needed for the current task.

3. Keep scope narrow.
   - Avoid bulk-reading unrelated conversations.
   - Ignore secrets, credentials, personal content, or unrelated details unless the user specifically asks for them and they are required.
   - If multiple possible matches remain, ask one concise clarifying question or use the most recent/highest-confidence match and say so.

4. Extract a compact handoff.
   - Preserve exact paths, command names, IDs, dates, error messages, user preferences, and decisions.
   - Summarize narrative context instead of copying long messages.
   - Distinguish verified facts from inferences.

5. Apply the recovered context.
   - Use it to continue the work, answer the question, or keep style/decisions consistent.
   - Mention the source thread briefly when helpful, for example by title/date/ID if available.

## If Thread Tools Are Unavailable

- Say briefly that cross-thread lookup is not available in the current toolset.
- Use any context the user provided in the current conversation.
- Ask the user for the thread title, copied summary, file path, or concrete detail that would let the task proceed.

## Response Pattern

When reporting recovered context, keep it short:

- `Found:` the relevant thread or artifact.
- `Relevant context:` 2-5 bullets with exact facts.
- `Next:` the action taken or the question that remains.

For coding work, fold this into the normal implementation update and final answer rather than making a separate report.
