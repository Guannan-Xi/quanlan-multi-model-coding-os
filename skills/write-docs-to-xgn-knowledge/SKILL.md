---
name: write-docs-to-xgn-knowledge
description: Use when XGN asks to create/update docs, Feishu wiki, reports, plans, templates, RFQ/requirements, or teammate material; default destination is 郤冠楠知识库.
---

# Write Docs To XGN Knowledge

## Rule

When the user asks to create or write a document, treat the Feishu wiki space **郤冠楠知识库** as the default final destination.

Do not treat `outputs/`, the current thread folder, or a local Codex knowledge base as the final document location unless the user explicitly asks for a local artifact.

## Target

Default Feishu wiki space:

- Space name: `郤冠楠知识库`
- Space ID: `7458641325701775361`
- Known homepage node: `Guannan的主页`
- Homepage URL: `https://quanland.feishu.cn/wiki/RrBUwUYLTilWLek2a0JcXiwGnCa`
- Known local index: `C:\Users\XGN\Documents\Codex\2026-07-05\new-chat-8\work\xgn_wiki_target_index.json`

## Workflow

1. Draft locally only as a temporary staging step when useful.
2. Create the final document in 郤冠楠知识库, preferably under the known homepage node unless a more specific existing node is identified.
3. If the Feishu tool cannot create directly in the wiki node, create a docx first, then clearly report that it is a standalone docx and needs moving/shortcutting into 郤冠楠知识库.
4. Always return the Feishu document/wiki link in the final answer.
5. If the user is working around an existing project master document, include both:
   - the newly created document link;
   - the current project master document link.

## Before Writing

For ambiguous requests, infer a sensible document title and destination in 郤冠楠知识库. Ask only if the destination choice could cause meaningful confusion, such as multiple project folders or a sensitive document.

## Feishu Notes

Use the existing Feishu tooling in `C:\Users\XGN\feishu-direct` and the `feishu-docs-ops` skill when operating Feishu docs/wiki pages.

Prefer `wiki-create` under `https://quanland.feishu.cn/wiki/RrBUwUYLTilWLek2a0JcXiwGnCa` for new knowledge-base pages. If permission blocks wiki creation, use `create` as fallback and say so plainly.
