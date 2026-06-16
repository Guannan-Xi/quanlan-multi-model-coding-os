---
name: skill-optimizer-control-plane
description: Use when running QuanLan?'s skill optimizer, heartbeat monitor, cross-thread notification, thread inspection, automation management, Browser/control-plane validation, or sending instructions to other Codex conversations. Ensures these control-plane tasks run through a direct non-Headroom route because Headroom may drop Codex Desktop-only tools.
---

# Skill Optimizer Control Plane

Use this skill for skill-library optimization, heartbeat inspections, cross-thread coordination, and thread notifications.

## Routing rule

This is a control-plane task. It should run outside the default Headroom route.

Default QuanLan? route policy:

```text
Ordinary coding / large context / project implementation: Headroom route
Skill optimizer / thread monitor / send_message_to_thread / Browser / automation control: direct route bypass
```

Use the route switch helper:

```text
python C:\Users\QuanLan?\.codex\scripts\codex-route-switch.py direct
python C:\Users\QuanLan?\.codex\scripts\codex-route-switch.py headroom
python C:\Users\QuanLan?\.codex\scripts\codex-route-switch.py status
```

After switching routes, open a fresh Codex thread or restart/reload Codex Desktop so tool availability and provider routing refresh.

## Control-plane preflight

Before claiming to inspect or notify other threads:

- Verify thread tools are available in the current turn, such as list/read/send thread tools.
- If thread tools are unavailable, say so and do not pretend the notification was sent.
- Do not continue long reasoning loops to recover missing tools inside the same Headroom-routed conversation.

## Heartbeat monitor behavior

The 30-minute skill optimizer heartbeat should be run from a direct-route control-plane thread when possible. It should:

- inspect recent active/stuck threads only if thread tools are available
- check Headroom logs only as a symptom source, not as the route for control actions
- propose skill changes, but not modify skills unless the user confirms
- if confirmed, apply small skill patches and validate them

## Returning to default

When control-plane work is finished, switch the global default back to Headroom for ordinary project work:

```text
python C:\Users\QuanLan?\.codex\scripts\codex-route-switch.py headroom
```

Keep Headroom running for coding contexts; do not kill it just because the control-plane route bypasses it.
