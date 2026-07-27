---
name: preserve-deepseek-classification-route
description: "Preserve Quanlan/Xiaozhuli/Feishu message invariant: all incoming messages pass local DeepSeek classification before downstream handling; triggers include 分类链路/本地deepseek."
---

# Preserve DeepSeek Classification Route

For Quanlan/Xiaozhuli/Feishu bot optimizations, the local DeepSeek classification chain is a protected invariant.

## Hard Invariant

Every incoming Feishu/user message must pass through the local DeepSeek classifier before downstream handling, including:

- casual chat
- knowledge and price questions
- product/manual requests
- owner direct-message commands
- fallback and error paths
- deterministic templates or fast paths
- future optimization shortcuts

Optimizations may improve speed, reliability, prompts, caching, queue handling, or answer quality, but they must not bypass, remove, replace, or silently degrade the local DeepSeek classification step.

## Required Workflow

1. Locate the message entry point.
   - Identify where messages enter the system, such as listener, queue, dispatcher, or direct runtime.
   - Confirm where local DeepSeek classification is called and where the classification result is stored.

2. Preserve ordering.
   - Classification must happen before routing decisions, fast replies, deterministic templates, knowledge retrieval, Codex delegation, or fallback replies.
   - If adding a special-case route, it must consume an already-classified task or explicitly call the same local DeepSeek classifier first.

3. Preserve data.
   - Keep classification fields such as label, confidence, reason, needs_llm, conversation mode, or equivalent metadata.
   - Do not overwrite classifier results with regex-only labels unless the regex is only a secondary hint after DeepSeek classification.

4. Avoid unsafe shortcuts.
   - Do not answer directly from the listener before classification.
   - Do not skip classification because a message looks obvious, cached, repetitive, or matches a deterministic template.
   - Do not move classification to a remote model or non-local provider unless the user explicitly asks to replace the invariant.

5. Verify the route.
   - Add or update a narrow regression test, log assertion, or queue fixture showing the optimized path still includes local DeepSeek classification.
   - For deterministic templates, verify both: classified first, template applied second.

## Reporting

When finishing an optimization, briefly state:

- Where classification still happens.
- Which optimized path was checked.
- How you verified that messages still pass through local DeepSeek classification first.
