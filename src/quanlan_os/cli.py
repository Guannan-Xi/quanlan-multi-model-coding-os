from __future__ import annotations

import argparse
import json
import os
import sys
from pathlib import Path

from .runtime import QuanLanRuntime


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        prog="quanlan",
        description="QuanLan Multi-Model Coding OS runner",
    )
    sub = parser.add_subparsers(dest="command", required=True)

    doctor = sub.add_parser("doctor", help="Check project files and environment")
    doctor.add_argument("--config", default="config/router.toml", help="Router config path")

    run = sub.add_parser("run", help="Run the multi-model workflow")
    run.add_argument("task", help="Task text")
    run.add_argument("--config", default="config/router.toml", help="Router config path")
    run.add_argument("--json", action="store_true", help="Print raw JSON result")

    return parser


def main(argv: list[str] | None = None) -> None:
    parser = build_parser()
    args = parser.parse_args(argv)
    root = Path.cwd()

    try:
        runtime = QuanLanRuntime(root=root, config_path=Path(args.config))
        if args.command == "doctor":
            result = runtime.doctor()
            print(result.to_text())
            if not result.ok:
                sys.exit(1)
            return

        if args.command == "run":
            result = runtime.run(args.task)
            if args.json:
                print(json.dumps(result, ensure_ascii=False, indent=2))
            else:
                print(format_run_result(result))
            return
    except KeyboardInterrupt:
        print("Interrupted.", file=sys.stderr)
        sys.exit(130)
    except Exception as exc:  # noqa: BLE001
        print(f"Error: {exc}", file=sys.stderr)
        sys.exit(1)


def format_run_result(result: dict) -> str:
    lines: list[str] = []
    lines.append("# QuanLan Run Result")
    lines.append("")
    lines.append(f"Task: {result['task']}")
    lines.append("")
    for step in result["steps"]:
        lines.append(f"## {step['role']} / {step['model']}")
        lines.append(step["content"].strip())
        lines.append("")
    lines.append("## Final")
    lines.append(result["final"].strip())
    return "\n".join(lines)


if __name__ == "__main__":
    main()
