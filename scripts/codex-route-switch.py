from __future__ import annotations

import re
import sys
from datetime import datetime
from pathlib import Path

CONFIG = Path.home() / ".codex" / "config.toml"
HEADROOM = 'http://127.0.0.1:8787/v1'
DIRECT = 'https://greatwalllink.top/v1'


def main() -> int:
    if len(sys.argv) != 2 or sys.argv[1] not in {"headroom", "direct", "status"}:
        print("usage: python codex-route-switch.py headroom|direct|status")
        return 2
    text = CONFIG.read_text(encoding="utf-8", errors="ignore")
    current = None
    m = re.search(r'base_url\s*=\s*"([^"]+)"', text)
    if m:
        current = m.group(1)
    if sys.argv[1] == "status":
        print(current or "<missing base_url>")
        return 0
    target = HEADROOM if sys.argv[1] == "headroom" else DIRECT
    if current == target:
        print(f"already {sys.argv[1]}: {target}")
        return 0
    backup = CONFIG.with_name("config.toml.route-backup-" + datetime.now().strftime("%Y%m%d-%H%M%S"))
    backup.write_text(text, encoding="utf-8")
    if current:
        new = text.replace(f'base_url = "{current}"', f'base_url = "{target}"', 1)
    else:
        new = text + f'\nbase_url = "{target}"\n'
    CONFIG.write_text(new, encoding="utf-8")
    print(f"switched to {sys.argv[1]}: {target}")
    print(f"backup: {backup}")
    print("Restart/reload Codex Desktop or open a new thread for the route change to fully apply.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
