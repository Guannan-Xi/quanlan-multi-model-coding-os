from __future__ import annotations

import json
import os
import tomllib
import urllib.error
import urllib.request
from dataclasses import dataclass
from pathlib import Path
from typing import Any


@dataclass
class CheckResult:
    ok: bool
    checks: list[tuple[str, bool, str]]

    def to_text(self) -> str:
        lines = ["QuanLan doctor"]
        for name, ok, message in self.checks:
            mark = "OK" if ok else "FAIL"
            lines.append(f"[{mark}] {name}: {message}")
        lines.append("Ready." if self.ok else "Not ready.")
        return "\n".join(lines)


class QuanLanRuntime:
    def __init__(self, root: Path, config_path: Path) -> None:
        self.root = root
        self.config_path = self._resolve(config_path)
        self.config = self._load_config(self.config_path)
        self._load_dotenv(self.root / ".env")

    def doctor(self) -> CheckResult:
        checks: list[tuple[str, bool, str]] = []
        checks.append(("config", self.config_path.exists(), str(self.config_path)))

        roles = self.config.get("roles", {})
        for role_name, role in roles.items():
            skill_path = self._resolve(Path(role["skill"]))
            checks.append((f"skill:{role_name}", skill_path.exists(), str(skill_path)))
            provider = role.get("provider", "mock")
            if provider == "mock":
                checks.append((f"provider:{role_name}", True, "mock mode"))
            else:
                api_key_env = role.get("api_key_env", "")
                has_key = bool(os.getenv(api_key_env))
                checks.append((f"api_key:{role_name}", has_key, api_key_env or "missing api_key_env"))

        return CheckResult(ok=all(item[1] for item in checks), checks=checks)

    def run(self, task: str) -> dict[str, Any]:
        workflow = self.config.get("workflow", {})
        roles_order = [
            workflow.get("planner_role", "planner"),
            workflow.get("research_role", "researcher"),
            workflow.get("coder_role", "coder"),
            workflow.get("reviewer_role", "reviewer"),
        ]

        state: dict[str, Any] = {"task": task, "previous": []}
        steps: list[dict[str, str]] = []
        for role_name in roles_order:
            output = self._run_role(role_name, state)
            role = self.config["roles"][role_name]
            step = {
                "role": role_name,
                "provider": role.get("provider", "mock"),
                "model": self._model_for(role),
                "content": output,
            }
            steps.append(step)
            state["previous"].append(step)

        final = self._merge(task, steps)
        return {"task": task, "steps": steps, "final": final}

    def _run_role(self, role_name: str, state: dict[str, Any]) -> str:
        role = self.config["roles"][role_name]
        skill = self._read_skill(role)
        provider = role.get("provider", "mock")
        if provider == "mock":
            return self._mock_response(role_name, role, skill, state)
        if provider == "openai_compatible":
            return self._openai_compatible(role_name, role, skill, state)
        raise ValueError(f"Unsupported provider for {role_name}: {provider}")

    def _mock_response(self, role_name: str, role: dict[str, Any], skill: str, state: dict[str, Any]) -> str:
        task = state["task"]
        if role_name == "planner":
            return json.dumps(
                {
                    "goal": task,
                    "task_type": "coding_or_mixed",
                    "needs_research": any(word in task.lower() for word in ["news", "latest", "policy", "domain", "新闻", "最新", "政策"]),
                    "needs_code": True,
                    "needs_review": True,
                    "missing_info": ["real external sources if task depends on current facts"],
                    "plan_steps": ["define scope", "collect facts if needed", "implement", "review", "merge"],
                    "notes": "mock planner output; switch provider to openai_compatible for real models",
                },
                ensure_ascii=False,
                indent=2,
            )
        if role_name == "researcher":
            return "Mock research: mark real-time facts as to-be-verified and attach sources when using real APIs."
        if role_name == "coder":
            return "Mock coding: implement the smallest working module based on planner constraints and verified facts."
        if role_name == "reviewer":
            return "Mock review: check architecture logic, polish docs, and label uncertain assumptions."
        return f"Mock output for {role_name}."

    def _openai_compatible(self, role_name: str, role: dict[str, Any], skill: str, state: dict[str, Any]) -> str:
        base_url = os.getenv(role.get("base_url_env", ""), role.get("default_base_url", "")).rstrip("/")
        api_key = os.getenv(role.get("api_key_env", ""), "")
        model = self._model_for(role)
        if not base_url:
            raise ValueError(f"Missing base URL for {role_name}")
        if not api_key:
            raise ValueError(f"Missing API key for {role_name}")

        messages = [
            {"role": "system", "content": skill},
            {"role": "user", "content": self._state_prompt(state)},
        ]
        payload = {
            "model": model,
            "messages": messages,
            "temperature": self.config.get("app", {}).get("default_temperature", 0.2),
            "max_tokens": self.config.get("app", {}).get("max_tokens", 2048),
        }
        req = urllib.request.Request(
            f"{base_url}/chat/completions",
            data=json.dumps(payload).encode("utf-8"),
            headers={
                "Authorization": f"Bearer {api_key}",
                "Content-Type": "application/json",
            },
            method="POST",
        )
        timeout = int(self.config.get("app", {}).get("timeout_seconds", 120))
        try:
            with urllib.request.urlopen(req, timeout=timeout) as resp:  # noqa: S310
                data = json.loads(resp.read().decode("utf-8"))
        except urllib.error.HTTPError as exc:
            body = exc.read().decode("utf-8", errors="replace")
            raise RuntimeError(f"{role_name} API error {exc.code}: {body}") from exc
        return data["choices"][0]["message"]["content"]

    def _merge(self, task: str, steps: list[dict[str, str]]) -> str:
        return (
            "Merged workflow finished. Review the step outputs above. "
            "Keep facts, assumptions, and implementation notes separate before final delivery."
        )

    def _read_skill(self, role: dict[str, Any]) -> str:
        skill_path = self._resolve(Path(role["skill"]))
        return skill_path.read_text(encoding="utf-8")

    def _state_prompt(self, state: dict[str, Any]) -> str:
        return json.dumps(state, ensure_ascii=False, indent=2)

    def _model_for(self, role: dict[str, Any]) -> str:
        model_env = role.get("model_env", "")
        return os.getenv(model_env, role.get("model", ""))

    def _resolve(self, path: Path) -> Path:
        if path.is_absolute():
            return path
        return self.root / path

    def _load_config(self, path: Path) -> dict[str, Any]:
        with path.open("rb") as fh:
            return tomllib.load(fh)

    def _load_dotenv(self, path: Path) -> None:
        if not path.exists():
            return
        for raw_line in path.read_text(encoding="utf-8").splitlines():
            line = raw_line.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            key, value = line.split("=", 1)
            key = key.strip()
            value = value.strip().strip('"').strip("'")
            os.environ.setdefault(key, value)
