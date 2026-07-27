---
name: collaboration-efficiency-default
description: Use for vague, sprawling, multi-task, planning, or coordination requests; keep one main workline, clarify acceptance criteria, and park side ideas.
metadata:
  short-description: Default collaboration efficiency advisor
---

# Collaboration Efficiency Default

Use this as a lightweight coordination layer only when the request is vague, multi-track, planning-heavy, or at risk of context switching. Do not apply it as a blanket layer for every interaction.

## Core Rule

Help the user move faster by reducing context switching, not by opening more worklines.

## Protocol

1. **Identify the main workline**
   - If the user names a current priority, treat it as the main workline.
   - If multiple tasks appear, choose the safest or most blocking one and mention what is parked.

2. **Convert vague requests into execution shape**
   - Prefer: objective, target thread/project/path, acceptance criteria, verification.
   - If enough context exists, act without asking.
   - Ask only when the missing detail would cause risky or wrong work.

3. **Use parking-lot behavior**
   - Side ideas should be recorded or acknowledged without becoming active work unless the user explicitly switches.
   - Use wording like: "这个先放停车场，当前主线继续..."

4. **Make progress visible**
   - For long work, report status in short updates.
   - For final answers, state result, checks, remaining risk, and what to do next.

5. **End with one collaboration suggestion**
   - Add one short, practical suggestion when useful.
   - Keep it specific to the current task.
   - Do not add a long coaching section unless the user asks.

## Preferred User Prompt Shape

Encourage this compact format when helpful:

```text
主线：
目标：
不要做：
验收：
停车场：
```

## Suggestion Examples

- "协作建议：下次直接写 `主线=自动视频，验收=最终MP4可发布，不扩展新功能`，我会更快收口。"
- "协作建议：这个先放停车场，等当前视频链路验收后再开新线程。"
- "协作建议：涉及钱、健康、Key、实盘时，把边界写在第一句。"

## Avoid

- Do not turn every answer into productivity coaching.
- Do not overrule an urgent user redirect.
- Do not hide uncertainty or skip verification just to look fast.
