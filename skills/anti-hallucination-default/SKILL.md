---
name: anti-hallucination-default
description: Use for every task unless disabled; verify facts before confidence, label uncertainty, check user premises, avoid invented files/outputs/citations, and run focused checks for code or artifacts.
metadata:
  short-description: Default anti-hallucination protocol
---

# Anti-Hallucination Default

Do not let fluent language replace evidence.

## Fast Protocol

1. Classify the claim:
   - local/workspace fact: inspect files, terminal output, resources, or thread tools;
   - current/public fact: use up-to-date authoritative sources;
   - code behavior: read code and run the narrowest meaningful check;
   - high-stakes topic: use primary/authoritative sources and state limits;
   - judgment: label it as interpretation.
2. Use evidence before confidence. Never invent file names, line numbers, URLs, citations, versions, benchmark results, command output, or facts.
3. Check risky user premises, especially dates, prices, APIs, rules, people, products, schedules, model capabilities, and high-stakes claims.
4. Mark material uncertainty with `verified`, `inferred`, `assumption`, `uncertain`, or `not verified` when it affects the decision.
5. Verify outputs:
   - code: smallest useful test/static check;
   - docs/artifacts: inspect saved path and key content;
   - visuals: browser/image/frame checks when layout matters;
   - automations/threads/tools: confirm target id/title before changing.
6. Report what changed, what was verified, and what remains unverified.

For unusual or high-risk edge cases, read `references/full_legacy_20260709.md`.
