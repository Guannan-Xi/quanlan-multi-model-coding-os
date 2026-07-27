from __future__ import annotations

import subprocess
import sys
from pathlib import Path


ROOT = Path(__file__).resolve().parent


def run_step(args: list[str]) -> int:
    print("$ " + " ".join(args))
    return subprocess.run(args, cwd=ROOT).returncode


def main() -> int:
    steps = [
        [sys.executable, "scripts/validate_skill.py", "."],
        [sys.executable, "scripts/validate_contracts.py", "."],
        [sys.executable, "scripts/validate_library_pool.py"],
    ]
    for step in steps:
        code = run_step(step)
        if code != 0:
            return code
    print("[PASS] quick validation passed")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
