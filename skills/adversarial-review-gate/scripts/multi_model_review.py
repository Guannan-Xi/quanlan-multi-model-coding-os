#!/usr/bin/env python3
"""Run independent adversarial reviews through configured model routes."""

from __future__ import annotations

import argparse
import concurrent.futures
import hashlib
import json
import math
import os
import re
import subprocess
import sys
import tempfile
import time
import urllib.error
import urllib.request
from dataclasses import asdict, dataclass, field
from pathlib import Path
from typing import Callable, Mapping, Sequence


REVIEW_SYSTEM_PROMPT = (
    "You are an independent adversarial reviewer. Find evidence-backed defects, "
    "not compliments. Do not assume facts that are not present in the supplied "
    "brief or artifact."
)
QUANLAN_MODEL_ENV_DIR = Path(
    os.getenv(
        "QUANLAN_MODEL_ENV_DIR",
        r"D:\QuanLanKnowledgeBase\tools\model-env",
    )
)
QUANLAN_RESOLVER = QUANLAN_MODEL_ENV_DIR / "quanlan_model_env_resolver.py"
QUANLAN_CALLER = QUANLAN_MODEL_ENV_DIR / "quanlan_model_call.py"
QUANLAN_REVIEW_PROFILES = ("deepseek", "glm", "gemini", "grok", "minimax")
VERIFIED_ROUTES_PATH = Path(__file__).with_name("verified_routes.json")
ISSUE_FIELDS = (
    "issue_id",
    "severity",
    "claim",
    "evidence",
    "trigger",
    "impact",
    "proposed_fix",
)
UGLINESS_FIELD = "current_ugliness_one_sentence"
UGLINESS_REJECTIONS = ("没有明显问题", "无明显问题", "整体不错", "可以发布", "looks good", "no obvious issues")
REVIEW_TOOL_NAME = "submit_adversarial_review"
OPUS48_ROUTE_ID = "opus48"
OPUS48_BASE_URL = "https://llm-all.pro/v1"


@dataclass(frozen=True)
class Route:
    route_id: str
    provider: str
    protocol: str
    api_key: str = field(repr=False)
    base_url: str = field(repr=False)
    model: str
    source: str
    profile: str | None = None
    json_mode: bool = False
    json_schema: bool = False
    review_tool_call: bool = False
    model_identity: str | None = None


@dataclass(frozen=True)
class UnavailableRoute:
    route_id: str
    missing: tuple[str, ...]
    source: str


@dataclass(frozen=True)
class ExcludedRoute:
    route_id: str
    reason: str
    source: str = "verified-registry"


@dataclass(frozen=True)
class BlockedRoute:
    route_id: str
    reason: str
    source: str = "verified-registry"


@dataclass
class Discovery:
    usable: list[Route]
    unavailable: list[UnavailableRoute]
    excluded: list[ExcludedRoute] = field(default_factory=list)
    blocked: list[BlockedRoute] = field(default_factory=list)


@dataclass(frozen=True)
class DuplicateRoute:
    route_id: str
    duplicate_of: str


@dataclass
class ReviewResult:
    route_id: str
    status: str
    latency_ms: int
    prompt_sha256: str
    review: dict[str, object] | None = None
    error: str | None = None
    attempts: int = 1
    repair_prompt_sha256: str | None = None
    raw_response_sha256: str | None = None
    raw_response_chars: int = 0
    raw_response: str | None = field(default=None, repr=False)


class ProviderCallError(RuntimeError):
    def __init__(self, message: str, *, retryable: bool = False) -> None:
        super().__init__(message)
        self.retryable = retryable


CallFunction = Callable[[Route, str, float, int], str]


def _clean(value: str | None) -> str:
    return value.strip() if value else ""


def _normalize_route_id(value: str | None) -> str:
    normalized = _clean(value).casefold().replace("_", "-")
    if not re.fullmatch(r"[a-z0-9]+(?:-[a-z0-9]+)*", normalized):
        raise ValueError("route_id must contain only letters, digits, and hyphens")
    return normalized


def _positive_int(value: str) -> int:
    try:
        parsed = int(value)
    except ValueError as exc:
        raise argparse.ArgumentTypeError("must be an integer") from exc
    if parsed <= 0:
        raise argparse.ArgumentTypeError("must be greater than zero")
    return parsed


def _positive_float(value: str) -> float:
    try:
        parsed = float(value)
    except ValueError as exc:
        raise argparse.ArgumentTypeError("must be a number") from exc
    if not math.isfinite(parsed) or parsed <= 0:
        raise argparse.ArgumentTypeError("must be finite and greater than zero")
    return parsed


def _protocol_for(provider: str) -> str:
    normalized = provider.casefold()
    if "anthropic" in normalized or "claude" in normalized:
        return "anthropic"
    return "openai"


def _route_from_values(
    *,
    route_id: str,
    provider: str,
    api_key: str,
    base_url: str,
    model: str,
    source: str,
) -> Route | UnavailableRoute:
    normalized_route_id = _normalize_route_id(route_id)
    fields = {
        "provider": _clean(provider),
        "api_key": _clean(api_key),
        "base_url": _clean(base_url),
        "model": _clean(model),
    }
    missing = tuple(name for name, value in fields.items() if not value)
    if missing:
        return UnavailableRoute(
            route_id=normalized_route_id,
            missing=missing,
            source=source,
        )
    return Route(
        route_id=normalized_route_id,
        provider=fields["provider"],
        protocol=_protocol_for(fields["provider"]),
        api_key=fields["api_key"],
        base_url=fields["base_url"],
        model=fields["model"],
        source=source,
    )


def _discover_canonical(env: Mapping[str, str]) -> list[Route | UnavailableRoute]:
    grouped: dict[str, dict[str, str]] = {}
    pattern = re.compile(
        r"^REVIEW_MODEL_(?P<id>.+)_(?P<field>PROVIDER|API_KEY|BASE_URL|MODEL)$"
    )
    for name, value in env.items():
        match = pattern.match(name)
        if not match:
            continue
        route_id = _normalize_route_id(match.group("id"))
        grouped.setdefault(route_id, {})[match.group("field").casefold()] = value

    return [
        _route_from_values(
            route_id=route_id,
            provider=values.get("provider", ""),
            api_key=values.get("api_key", ""),
            base_url=values.get("base_url", ""),
            model=values.get("model", ""),
            source="canonical",
        )
        for route_id, values in sorted(grouped.items())
    ]


def _discover_known(env: Mapping[str, str]) -> list[Route | UnavailableRoute]:
    routes: list[Route | UnavailableRoute] = []
    specs = (
        (
            "deepseek",
            "deepseek",
            "DEEPSEEK_CLAUDECC_API_KEY",
            "DEEPSEEK_CLAUDECC_BASE_URL",
            "DEEPSEEK_CLAUDECC_MODEL",
        ),
        ("glm", "glm", "GLM_API_KEY", "GLM_BASE_URL", "GLM_MODEL"),
        (
            "anthropic",
            "anthropic",
            "ANTHROPIC_API_KEY",
            "ANTHROPIC_BASE_URL",
            "ANTHROPIC_MODEL",
        ),
        (
            "openai",
            "openai",
            "OPENAI_API_KEY",
            "OPENAI_BASE_URL",
            "OPENAI_MODEL",
        ),
    )
    for route_id, provider, key_name, base_name, model_name in specs:
        related_names = (key_name, base_name, model_name)
        if not any(name in env for name in related_names):
            continue
        api_key = env.get(key_name, "")
        if route_id == "anthropic" and not _clean(api_key):
            api_key = env.get("ANTHROPIC_AUTH_TOKEN", "")
        routes.append(
            _route_from_values(
                route_id=route_id,
                provider=provider,
                api_key=api_key,
                base_url=env.get(base_name, ""),
                model=env.get(model_name, ""),
                source="known",
            )
        )

    lane_pattern = re.compile(
        r"^LLM_ALL_HEADROOM_LANE_(?P<lane>\d+)_(?P<field>API_KEY|BASE_URL|MODEL)$"
    )
    lanes: dict[str, dict[str, str]] = {}
    for name, value in env.items():
        match = lane_pattern.match(name)
        if not match:
            continue
        lanes.setdefault(match.group("lane"), {})[
            match.group("field").casefold()
        ] = value
    for lane, values in sorted(lanes.items(), key=lambda item: int(item[0])):
        routes.append(
            _route_from_values(
                route_id=f"headroom-lane-{lane}",
                provider="openai-compatible",
                api_key=values.get("api_key", ""),
                base_url=values.get("base_url", ""),
                model=values.get("model", ""),
                source="known-headroom",
            )
        )
    return routes


def discover_quanlan_routes(
    *,
    resolver_path: Path = QUANLAN_RESOLVER,
    profiles: Sequence[str] = QUANLAN_REVIEW_PROFILES,
    run_command: Callable[..., subprocess.CompletedProcess[str]] = subprocess.run,
) -> list[Route | UnavailableRoute]:
    """Read status and model identity from the existing QuanLan resolver."""
    if run_command is subprocess.run and not resolver_path.is_file():
        return []
    routes: list[Route | UnavailableRoute] = []
    for profile in profiles:
        try:
            completed = run_command(
                [sys.executable, str(resolver_path), profile, "--json"],
                capture_output=True,
                text=True,
                timeout=20,
                check=False,
            )
            if completed.returncode != 0:
                raise ValueError("resolver returned a non-zero status")
            payload = json.loads(completed.stdout)
            model_data = payload.get("model", {})
            model = model_data.get("value", "") if isinstance(model_data, dict) else ""
            if payload.get("ok") and _clean(model):
                routes.append(
                    Route(
                        route_id=_normalize_route_id(profile),
                        provider=profile,
                        protocol="quanlan-helper",
                        api_key="",
                        base_url="",
                        model=model,
                        source="quanlan-resolver",
                        profile=profile,
                    )
                )
                continue
            missing = payload.get("missing")
            if not isinstance(missing, list) or not missing:
                missing = ["resolver_status"]
            routes.append(
                UnavailableRoute(
                    route_id=_normalize_route_id(profile),
                    missing=tuple(str(item) for item in missing),
                    source="quanlan-resolver",
                )
            )
        except (json.JSONDecodeError, OSError, subprocess.SubprocessError, ValueError):
            routes.append(
                UnavailableRoute(
                    route_id=_normalize_route_id(profile),
                    missing=("resolver_status",),
                    source="quanlan-resolver",
                )
            )
    return routes


def _load_verified_registry(
    env: Mapping[str, str],
    registry_path: Path | None,
) -> tuple[
    list[Route | UnavailableRoute],
    list[ExcludedRoute],
    list[BlockedRoute],
]:
    if registry_path is None or not registry_path.is_file():
        return [], [], []
    payload = json.loads(registry_path.read_text(encoding="utf-8"))
    if not isinstance(payload, dict) or payload.get("version") != 1:
        raise ValueError("verified route registry must use version 1")

    routes: list[Route | UnavailableRoute] = []
    for item in payload.get("routes", []):
        if not isinstance(item, dict):
            raise ValueError("verified route entries must be objects")
        route_id_value = _clean(item.get("route_id"))
        provider = _clean(item.get("provider"))
        protocol = _clean(item.get("protocol"))
        key_env = _clean(item.get("api_key_env"))
        base_env = _clean(item.get("base_url_env"))
        model_env = _clean(item.get("model_env"))
        model_id = _clean(item.get("model_id"))
        profile = _clean(item.get("profile"))
        if not all((route_id_value, provider, protocol)) or not (model_env or model_id):
            raise ValueError("verified route entry is missing routing metadata")
        route_id = _normalize_route_id(route_id_value)
        if protocol not in {"openai", "anthropic", "quanlan-helper"}:
            raise ValueError(f"verified route uses unsupported protocol: {protocol}")
        model = model_id or env.get(model_env, "")
        if protocol == "quanlan-helper":
            if not profile:
                raise ValueError("verified quanlan-helper route requires profile")
            if not _clean(model):
                routes.append(
                    UnavailableRoute(
                        route_id=route_id,
                        missing=("model",),
                        source="verified-registry",
                    )
                )
                continue
            routes.append(
                Route(
                    route_id=route_id,
                    provider=provider,
                    protocol=protocol,
                    api_key="",
                    base_url="",
                    model=model,
                    source="verified-registry",
                    profile=profile,
                    json_mode=bool(item.get("json_mode")),
                    json_schema=bool(item.get("json_schema")),
                    review_tool_call=bool(item.get("review_tool_call")),
                    model_identity=_clean(item.get("model_identity")) or model,
                )
            )
            continue
        if not key_env or not base_env:
            raise ValueError("verified route entry is missing connection metadata")
        api_key = env.get(key_env, "")
        base_url = env.get(base_env, "")
        missing = tuple(
            name
            for name, value in (
                ("api_key", api_key),
                ("base_url", base_url),
                ("model", model),
            )
            if not _clean(value)
        )
        if missing:
            routes.append(
                UnavailableRoute(
                    route_id=route_id,
                    missing=missing,
                    source="verified-registry",
                )
            )
            continue
        routes.append(
            Route(
                route_id=route_id,
                provider=provider,
                protocol=protocol,
                api_key=api_key,
                base_url=base_url,
                model=model,
                source="verified-registry",
                json_mode=bool(item.get("json_mode")),
                json_schema=bool(item.get("json_schema")),
                review_tool_call=bool(item.get("review_tool_call")),
                model_identity=_clean(item.get("model_identity")) or model,
            )
        )

    excluded = [
        ExcludedRoute(
            route_id=_normalize_route_id(item.get("route_id")),
            reason=_clean(item.get("reason")) or "excluded",
        )
        for item in payload.get("excluded_routes", [])
        if isinstance(item, dict) and _clean(item.get("route_id"))
    ]
    blocked = [
        BlockedRoute(
            route_id=_normalize_route_id(item.get("route_id")),
            reason=_clean(item.get("reason")) or "verification failed",
        )
        for item in payload.get("blocked_routes", [])
        if isinstance(item, dict) and _clean(item.get("route_id"))
    ]
    return routes, excluded, blocked


def discover_routes(
    env: Mapping[str, str] | None = None,
    *,
    registry_path: Path | None = None,
) -> Discovery:
    """Discover routes without returning secret values in unavailable statuses."""
    values = os.environ if env is None else env
    if registry_path is None and env is None:
        registry_path = VERIFIED_ROUTES_PATH
    verified, excluded, blocked = _load_verified_registry(values, registry_path)
    quanlan_routes = discover_quanlan_routes() if env is None else []
    discovered = (
        verified
        + quanlan_routes
        + _discover_canonical(values)
        + _discover_known(values)
    )
    by_id: dict[str, Route | UnavailableRoute] = {}
    for item in discovered:
        existing = by_id.get(item.route_id)
        if existing is None or (
            isinstance(existing, UnavailableRoute) and isinstance(item, Route)
            and existing.source != "verified-registry"
        ):
            by_id[item.route_id] = item

    suppressed = {item.route_id for item in excluded} | {
        item.route_id for item in blocked
    }
    for route_id in suppressed:
        by_id.pop(route_id, None)

    usable = sorted(
        (item for item in by_id.values() if isinstance(item, Route)),
        key=lambda route: route.route_id,
    )
    unavailable = sorted(
        (item for item in by_id.values() if isinstance(item, UnavailableRoute)),
        key=lambda route: route.route_id,
    )
    return Discovery(
        usable=usable,
        unavailable=unavailable,
        excluded=sorted(excluded, key=lambda item: item.route_id),
        blocked=sorted(blocked, key=lambda item: item.route_id),
    )


def build_route_report(discovery: Discovery) -> dict[str, object]:
    """Build a status-only report safe for logs and saved artifacts."""
    return {
        "usable": [
            {
                "route_id": route.route_id,
                "protocol": route.protocol,
                "source": route.source,
                "model_fingerprint": hashlib.sha256(
                    (route.model_identity or route.model).encode("utf-8")
                ).hexdigest()[:12],
                "json_mode": route.json_mode,
                "json_schema": route.json_schema,
                "review_tool_call": route.review_tool_call,
                "configured": True,
            }
            for route in discovery.usable
        ],
        "unavailable": [
            {
                "route_id": item.route_id,
                "missing": list(item.missing),
                "source": item.source,
                "configured": False,
            }
            for item in discovery.unavailable
        ],
        "excluded": [asdict(item) for item in discovery.excluded],
        "blocked": [asdict(item) for item in discovery.blocked],
    }


def deduplicate_routes(
    routes: Sequence[Route],
) -> tuple[list[Route], list[DuplicateRoute]]:
    """Keep one route per model identifier, regardless of relay channel."""
    selected: list[Route] = []
    duplicates: list[DuplicateRoute] = []
    seen: dict[str, str] = {}
    for route in routes:
        model_key = (route.model_identity or route.model).strip().casefold()
        if model_key in seen:
            duplicates.append(
                DuplicateRoute(route_id=route.route_id, duplicate_of=seen[model_key])
            )
            continue
        seen[model_key] = route.route_id
        selected.append(route)
    return selected, duplicates


def build_review_prompt(
    brief: str,
    artifact: str,
    *,
    visual_review: bool = False,
) -> str:
    """Build the immutable prompt sent independently to every reviewer."""
    visual_contract = ""
    visual_schema_field = ""
    if visual_review:
        visual_contract = """
- Required visual-aesthetic checkpoint: answer `目前丑在哪？` in exactly one concrete,
  artifact-specific sentence. Return it in `current_ugliness_one_sentence` even when
  there are no P0/P1 issues and automated gates pass. Do not use praise or generic taste
  language; name the strongest remaining professional or aesthetic weakness.
"""
        visual_schema_field = (
            '  "current_ugliness_one_sentence": '
            '"one concrete sentence answering 目前丑在哪？",\n'
        )
    return f"""# Review Brief
{brief.strip()}

# Artifact
{artifact.strip()}

# Independent Review Contract
- Review the complete artifact without assuming what other reviewers may find.
- Support every issue with concrete evidence from the supplied material.
- Use P0 only for false, unsafe, broken, unreadable, or release-blocking defects.
- Use P1 for material harm to trust, comprehension, task success, or maintenance.
- Use P2 only for optional polish.
- Do not vote, praise, or rewrite the artifact unless a proposed fix is needed.
- Report only the single highest-impact issue. Keep every field concise and use at
  most one short unknown. Later rounds will request additional non-duplicate issues.
- Keep the entire response under 900 characters. For an issue, keep claim under 100,
  evidence under 180, trigger under 80, impact under 100, and proposed_fix under 140.
{visual_contract.rstrip()}

Return one JSON object only with this shape:
{{
  "decision": "PASS | FAIL | INCOMPLETE",
{visual_schema_field.rstrip()}
  "issues": [
    {{
      "issue_id": "short stable id",
      "severity": "P0 | P1 | P2",
      "claim": "specific defect",
      "evidence": "quoted or precisely located evidence",
      "trigger": "condition under which it matters",
      "impact": "concrete consequence",
      "proposed_fix": "smallest effective correction"
    }}
  ],
  "unknowns": ["material evidence gaps"]
}}
"""


def _read_text_limited(path: Path, max_chars: int) -> str:
    with path.open("r", encoding="utf-8") as stream:
        text = stream.read(max_chars + 1)
    if len(text) > max_chars:
        raise ValueError("review input exceeds --max-input-chars")
    return text


def prompt_digest(
    prompt: str,
    *,
    system_prompt: str = REVIEW_SYSTEM_PROMPT,
) -> str:
    envelope = json.dumps(
        {"system": system_prompt, "user": prompt},
        ensure_ascii=False,
        separators=(",", ":"),
        sort_keys=True,
    )
    return hashlib.sha256(envelope.encode("utf-8")).hexdigest()


def _decode_embedded_object(text: str) -> dict[str, object]:
    candidate = text.strip()
    fence = re.fullmatch(r"```(?:json)?\s*(.*?)\s*```", candidate, re.DOTALL)
    if fence:
        candidate = fence.group(1)
    parsed = json.loads(candidate)
    if not isinstance(parsed, dict):
        raise ValueError("review response must be a JSON object")
    return parsed


def extract_review_json(
    text: str,
    *,
    visual_review: bool = False,
) -> dict[str, object]:
    """Parse a plain or fenced JSON object and validate its minimum contract."""
    parsed = _decode_embedded_object(text)
    required_fields = ["decision", "issues", "unknowns"]
    if visual_review:
        required_fields.append(UGLINESS_FIELD)
    for key in required_fields:
        if key not in parsed:
            raise ValueError(f"review response is missing {key}")
    if parsed["decision"] not in {"PASS", "FAIL", "INCOMPLETE"}:
        raise ValueError("review decision is invalid")
    if not isinstance(parsed["issues"], list) or not isinstance(parsed["unknowns"], list):
        raise ValueError("review issues and unknowns must be arrays")
    if len(parsed["issues"]) > 1:
        raise ValueError("review must contain at most one highest-impact issue")
    if len(parsed["unknowns"]) > 1:
        raise ValueError("review must contain at most one unknown")
    if visual_review:
        ugliness = parsed[UGLINESS_FIELD]
        if (not isinstance(ugliness, str) or not ugliness.strip()
                or "\n" in ugliness or "\r" in ugliness
                or len(ugliness.strip()) > 180
                or any(rejection in ugliness.strip().lower() for rejection in UGLINESS_REJECTIONS)):
            raise ValueError("current_ugliness_one_sentence must be one concrete non-generic sentence")
    for index, issue in enumerate(parsed["issues"]):
        if not isinstance(issue, dict):
            raise ValueError(f"issue {index} must be an object")
        missing = [
            field_name
            for field_name in ISSUE_FIELDS
            if not isinstance(issue.get(field_name), str)
            or not issue[field_name].strip()
        ]
        if missing:
            raise ValueError(
                f"issue {index} is missing valid fields: {', '.join(missing)}"
            )
        if issue["severity"] not in {"P0", "P1", "P2"}:
            raise ValueError(f"issue {index} has invalid severity")
    if any(not isinstance(item, str) for item in parsed["unknowns"]):
        raise ValueError("review unknowns must contain only strings")
    return parsed


def _endpoint(base_url: str, protocol: str) -> str:
    base = base_url.rstrip("/")
    suffix = "/messages" if protocol == "anthropic" else "/chat/completions"
    if base.endswith(suffix):
        return base
    if base.endswith("/v1"):
        return f"{base}{suffix}"
    return f"{base}/v1{suffix}"


def preflight_opus48_model(route: Route, timeout: float) -> None:
    """Require the configured Opus model to be advertised before dispatch."""
    if route.route_id != OPUS48_ROUTE_ID:
        return
    if route.base_url != OPUS48_BASE_URL:
        raise ProviderCallError("Opus route base URL does not match policy")

    request = urllib.request.Request(
        f"{route.base_url}/models",
        headers={
            "Accept": "application/json",
            "User-Agent": "Codex-Multi-Model-Review/1.0",
            "Authorization": f"Bearer {route.api_key}",
        },
        method="GET",
    )
    with urllib.request.urlopen(request, timeout=timeout) as response:
        payload = json.loads(response.read().decode("utf-8"))
    models = payload.get("data") if isinstance(payload, dict) else None
    advertised = {
        item.get("id")
        for item in models
        if isinstance(item, dict) and isinstance(item.get("id"), str)
    } if isinstance(models, list) else set()
    if route.model not in advertised:
        raise ProviderCallError("Opus route did not advertise the configured model")


def preflight_routes(
    routes: Sequence[Route], timeout: float, max_attempts: int = 2
) -> tuple[list[Route], list[ReviewResult]]:
    """Preflight route-specific invariants without preventing peer evidence collection."""
    runnable: list[Route] = []
    failures: list[ReviewResult] = []
    attempts_allowed = max(1, min(max_attempts, 2))
    for route in routes:
        if route.route_id != OPUS48_ROUTE_ID:
            runnable.append(route)
            continue
        started = time.perf_counter()
        error: str | None = None
        for attempt in range(1, attempts_allowed + 1):
            try:
                preflight_opus48_model(route, timeout)
                runnable.append(route)
                break
            except Exception as exc:
                error = _sanitize_error(exc, route)
                if attempt < attempts_allowed and _is_retryable(exc):
                    continue
                failures.append(
                    ReviewResult(
                        route_id=route.route_id,
                        status="preflight_failed",
                        latency_ms=round((time.perf_counter() - started) * 1000),
                        prompt_sha256="",
                        error=error,
                        attempts=attempt,
                    )
                )
                break
    return runnable, failures


def _request_for(route: Route, prompt: str, max_tokens: int) -> urllib.request.Request:
    if route.protocol == "anthropic":
        payload = {
            "model": route.model,
            "max_tokens": max_tokens,
            "temperature": 0,
            "system": REVIEW_SYSTEM_PROMPT,
            "messages": [{"role": "user", "content": prompt}],
        }
        headers = {
            "Content-Type": "application/json",
            "User-Agent": "Codex-Multi-Model-Review/1.0",
            "x-api-key": route.api_key,
            "anthropic-version": "2023-06-01",
        }
    else:
        payload = {
            "model": route.model,
            "temperature": 0,
            "max_tokens": max_tokens,
            "messages": [
                {"role": "system", "content": REVIEW_SYSTEM_PROMPT},
                {"role": "user", "content": prompt},
            ],
        }
        review_schema = _review_json_schema()
        if route.review_tool_call:
            payload["tools"] = [
                {
                    "type": "function",
                    "function": {
                        "name": REVIEW_TOOL_NAME,
                        "description": "Submit the complete adversarial review result.",
                        "strict": True,
                        "parameters": review_schema,
                    },
                }
            ]
            payload["tool_choice"] = {
                "type": "function",
                "function": {"name": REVIEW_TOOL_NAME},
            }
        elif route.json_schema:
            payload["response_format"] = {
                "type": "json_schema",
                "json_schema": {
                    "name": "adversarial_review_response",
                    "strict": True,
                    "schema": review_schema,
                },
            }
        elif route.json_mode:
            payload["response_format"] = {"type": "json_object"}
        headers = {
            "Content-Type": "application/json",
            "User-Agent": "Codex-Multi-Model-Review/1.0",
            "Authorization": f"Bearer {route.api_key}",
        }
    # Some OpenAI-compatible relays silently drop long UTF-8 JSON bodies. JSON
    # Unicode escapes preserve the prompt exactly while keeping transport ASCII.
    request_body = json.dumps(payload, ensure_ascii=True).encode("ascii")
    return urllib.request.Request(
        _endpoint(route.base_url, route.protocol),
        data=request_body,
        headers=headers,
        method="POST",
    )


def _response_text(route: Route, payload: object) -> str:
    if isinstance(payload, str):
        if not payload.strip():
            raise ValueError("model response contained no review text")
        return payload
    if not isinstance(payload, dict):
        raise ValueError("model response must be a JSON object or string")
    if route.protocol == "anthropic":
        blocks = payload.get("content")
        if not isinstance(blocks, list):
            raise ValueError("anthropic response has no content array")
        text_blocks = [
            block.get("text", "")
            for block in blocks
            if isinstance(block, dict) and block.get("type") == "text"
        ]
        text = "".join(text_blocks)
    else:
        choices = payload.get("choices")
        if not isinstance(choices, list) or not choices:
            raise ValueError("openai-compatible response has no choices")
        first = choices[0]
        if not isinstance(first, dict) or not isinstance(first.get("message"), dict):
            raise ValueError("openai-compatible response has no message")
        message = first["message"]
        if route.review_tool_call:
            tool_calls = message.get("tool_calls")
            if not isinstance(tool_calls, list) or len(tool_calls) != 1:
                raise ValueError("openai-compatible response has no required review tool call")
            tool_call = tool_calls[0]
            function = tool_call.get("function") if isinstance(tool_call, dict) else None
            if not isinstance(function, dict) or function.get("name") != REVIEW_TOOL_NAME:
                raise ValueError("openai-compatible response has an unexpected review tool")
            arguments = function.get("arguments")
            if not isinstance(arguments, str) or not arguments.strip():
                raise ValueError("openai-compatible response has no review tool arguments")
            return arguments
        content = message.get("content")
        if isinstance(content, list):
            text = "".join(
                item.get("text", "")
                for item in content
                if isinstance(item, dict) and item.get("type") == "text"
            )
        else:
            text = content if isinstance(content, str) else ""
    if not text.strip():
        raise ValueError("model response contained no review text")
    return text


def _review_json_schema() -> dict[str, object]:
    return {
        "type": "object",
        "additionalProperties": False,
        "required": ["decision", UGLINESS_FIELD, "issues", "unknowns"],
        "properties": {
            "decision": {
                "type": "string",
                "enum": ["PASS", "FAIL", "INCOMPLETE"],
            },
            UGLINESS_FIELD: {"type": "string", "minLength": 1, "maxLength": 180},
            "issues": {
                "type": "array",
                "items": {
                    "type": "object",
                    "additionalProperties": False,
                    "required": list(ISSUE_FIELDS),
                    "properties": {
                        field_name: (
                            {"type": "string", "enum": ["P0", "P1", "P2"]}
                            if field_name == "severity"
                            else {"type": "string"}
                        )
                        for field_name in ISSUE_FIELDS
                    },
                },
            },
            "unknowns": {"type": "array", "items": {"type": "string"}},
        },
    }


def call_route(route: Route, prompt: str, timeout: float, max_tokens: int) -> str:
    if route.protocol == "quanlan-helper":
        return call_quanlan_helper(route, prompt, timeout, max_tokens)
    request = _request_for(route, prompt, max_tokens)
    with urllib.request.urlopen(request, timeout=timeout) as response:
        payload = json.loads(response.read().decode("utf-8"))
    return _response_text(route, payload)


def call_quanlan_helper(
    route: Route,
    prompt: str,
    timeout: float,
    max_tokens: int,
    *,
    caller_path: Path = QUANLAN_CALLER,
    run_command: Callable[..., subprocess.CompletedProcess[str]] = subprocess.run,
) -> str:
    """Call a resolved QuanLan profile without handling its secret values here."""
    if not route.profile:
        raise ValueError("quanlan-helper route has no profile")
    if run_command is subprocess.run and not caller_path.is_file():
        raise FileNotFoundError("QuanLan model caller is unavailable")
    with tempfile.TemporaryDirectory(prefix="adversarial-review-") as temp_dir:
        prompt_path = Path(temp_dir) / "prompt.txt"
        output_path = Path(temp_dir) / "review.txt"
        prompt_path.write_text(prompt, encoding="utf-8")
        completed = run_command(
            [
                sys.executable,
                str(caller_path),
                "--profile",
                route.profile,
                "--prompt-file",
                str(prompt_path),
                "--output-file",
                str(output_path),
                "--system",
                REVIEW_SYSTEM_PROMPT,
                "--temperature",
                "0",
                "--max-tokens",
                str(max_tokens),
            ],
            capture_output=True,
            text=True,
            timeout=timeout + 30,
            check=False,
        )
        if completed.returncode != 0:
            summary, retryable = _subprocess_failure_summary(
                completed.stderr or completed.stdout,
                completed.returncode,
            )
            raise ProviderCallError(summary, retryable=retryable)
        if not output_path.is_file():
            raise RuntimeError("QuanLan profile call produced no output file")
        return output_path.read_text(encoding="utf-8")


def _subprocess_failure_summary(output: str, returncode: int) -> tuple[str, bool]:
    error_types = re.findall(
        r"(AuthenticationError|PermissionDeniedError|InternalServerError|"
        r"RateLimitError|APIConnectionError|APIStatusError|TimeoutError)",
        output,
    )
    status_match = re.search(r"(?:Error code:|status(?:_code)?[=: ]+)\s*(\d{3})", output)
    error_type = error_types[-1] if error_types else "ProviderProcessError"
    status = int(status_match.group(1)) if status_match else None
    retryable = error_type in {
        "InternalServerError",
        "RateLimitError",
        "APIConnectionError",
        "TimeoutError",
    } or status in {408, 409, 429, 500, 502, 503, 504, 524}
    status_text = f" http_status={status}" if status is not None else ""
    return f"{error_type}{status_text} process_status={returncode}", retryable


def _sanitize_error(error: Exception, route: Route) -> str:
    if isinstance(error, urllib.error.HTTPError):
        return f"HTTPError: http_status={error.code}"
    message = f"{type(error).__name__}: {error}"
    for secret in (route.api_key, route.base_url):
        if secret:
            message = message.replace(secret, "<redacted>")
    message = re.sub(r"https?://[^\s]+", "<endpoint>", message)
    return message[:500]


def _is_retryable(error: Exception) -> bool:
    if isinstance(error, ProviderCallError):
        return error.retryable
    if isinstance(error, urllib.error.HTTPError):
        return error.code in {408, 409, 429, 500, 502, 503, 504, 524}
    if isinstance(error, (TimeoutError, ConnectionError, urllib.error.URLError)):
        return True
    return False


def _format_retry_prompt(prompt: str, *, visual_review: bool = False) -> str:
    visual_repair = ""
    clean_shape = '{"decision":"PASS","issues":[],"unknowns":[]}'
    if visual_review:
        visual_repair = (
            " If there is no P0 or P1 issue, still provide a concrete "
            "current_ugliness_one_sentence; never omit it."
        )
        clean_shape = (
            '{"decision":"PASS","issues":[],"unknowns":[],'
            '"current_ugliness_one_sentence":"one concrete artifact-specific sentence"}'
        )
    return (
        f"{prompt}\n\n"
        "# Format Repair\n"
        "Your previous response was empty or failed the JSON contract. Review the same "
        "artifact again and return exactly one valid JSON object matching the required "
        "schema in under 900 characters. Do not add markdown fences, headings, "
        "commentary, or extra keys. The decision value must be exactly one of the "
        "uppercase strings PASS, FAIL, or INCOMPLETE. PAS, PASSED, lowercase values, "
        "and translated decision words are invalid."
        f"{visual_repair} A valid clean response has the shape {clean_shape}. "
    )


def run_reviews(
    routes: Sequence[Route],
    prompt: str,
    *,
    call_fn: CallFunction = call_route,
    max_workers: int = 4,
    timeout: float = 120,
    max_tokens: int = 2500,
    max_attempts: int = 1,
    keep_raw_invalid: bool = False,
    visual_review: bool = False,
) -> list[ReviewResult]:
    """Call reviewers concurrently while keeping each response isolated."""
    digest = prompt_digest(prompt)

    def run_one(route: Route) -> ReviewResult:
        started = time.perf_counter()
        attempts_allowed = max(1, min(max_attempts, 2))
        active_prompt = prompt
        repair_digest: str | None = None
        raw = ""
        review: dict[str, object] | None = None
        error: str | None = None
        status = "failed"
        attempts = 0
        for attempt in range(1, attempts_allowed + 1):
            attempts = attempt
            raw = ""
            try:
                token_limit = max_tokens
                raw = call_fn(route, active_prompt, timeout, token_limit)
                review = extract_review_json(raw, visual_review=visual_review)
                status = "ok"
                error = None
                break
            except (json.JSONDecodeError, ValueError) as exc:
                status = "invalid_response"
                error = _sanitize_error(exc, route)
                if attempt < attempts_allowed:
                    active_prompt = _format_retry_prompt(
                        prompt,
                        visual_review=visual_review,
                    )
                    repair_digest = prompt_digest(active_prompt)
                    continue
                break
            except Exception as exc:  # Individual provider failures must not cancel peers.
                status = "failed"
                error = _sanitize_error(exc, route)
                if attempt < attempts_allowed and _is_retryable(exc):
                    continue
                break
        latency_ms = round((time.perf_counter() - started) * 1000)
        return ReviewResult(
            route_id=route.route_id,
            status=status,
            latency_ms=latency_ms,
            prompt_sha256=digest,
            review=review,
            error=error,
            attempts=attempts,
            repair_prompt_sha256=repair_digest,
            raw_response_sha256=(
                hashlib.sha256(raw.encode("utf-8")).hexdigest()
                if raw and status != "ok"
                else None
            ),
            raw_response_chars=len(raw) if raw and status != "ok" else 0,
            raw_response=(
                raw if keep_raw_invalid and raw and status != "ok" else None
            ),
        )

    workers = max(1, min(max_workers, len(routes)))
    with concurrent.futures.ThreadPoolExecutor(max_workers=workers) as executor:
        results = list(executor.map(run_one, routes))
    return sorted(results, key=lambda result: result.route_id)


def write_review_bundle(
    *,
    output_dir: Path,
    discovery: Discovery,
    selected: Sequence[Route],
    duplicates: Sequence[DuplicateRoute],
    results: Sequence[ReviewResult],
    prompt_sha256: str,
) -> None:
    output_dir.mkdir(parents=True, exist_ok=True)
    reviews_dir = output_dir / "reviews"
    reviews_dir.mkdir(exist_ok=True)
    diagnostics_dir = output_dir / "diagnostics"
    manifest = {
        "prompt_sha256": prompt_sha256,
        "acceptance_state": (
            "ACCEPTANCE_INCOMPLETE"
            if any(result.status != "ok" for result in results)
            else "REVIEW_RESULTS_COLLECTED"
        ),
        "preflight": {
            "selected": [route.route_id for route in selected],
            "selected_fingerprints": [
                hashlib.sha256(
                    (route.model_identity or route.model).encode("utf-8")
                ).hexdigest()[:12]
                for route in selected
            ],
            "verified_unavailable": [
                item.route_id
                for item in discovery.unavailable
                if item.source == "verified-registry"
            ],
        },
        "routes": build_route_report(discovery),
        "selected": [route.route_id for route in selected],
        "duplicates": [asdict(item) for item in duplicates],
        "results": [
            {
                "route_id": result.route_id,
                "status": result.status,
                "latency_ms": result.latency_ms,
                "attempts": result.attempts,
                "repair_prompt_sha256": result.repair_prompt_sha256,
                "raw_response_sha256": result.raw_response_sha256,
            }
            for result in results
        ],
    }
    (output_dir / "manifest.json").write_text(
        json.dumps(manifest, ensure_ascii=False, indent=2),
        encoding="utf-8",
    )
    for result in results:
        serialized_result = asdict(result)
        serialized_result.pop("raw_response", None)
        (reviews_dir / f"{result.route_id}.json").write_text(
            json.dumps(serialized_result, ensure_ascii=False, indent=2),
            encoding="utf-8",
        )
        if result.raw_response is not None:
            diagnostics_dir.mkdir(exist_ok=True)
            (diagnostics_dir / f"{result.route_id}.txt").write_text(
                result.raw_response,
                encoding="utf-8",
            )


def _select_routes(
    discovery: Discovery,
    requested: Sequence[str],
    keep_duplicate_models: bool,
) -> tuple[list[Route], list[DuplicateRoute]]:
    routes = discovery.usable
    if requested:
        requested_ids = {
            _normalize_route_id(item) for item in requested
        }
        routes = [route for route in routes if route.route_id in requested_ids]
        missing = requested_ids - {route.route_id for route in routes}
        if missing:
            raise ValueError(f"requested routes unavailable: {', '.join(sorted(missing))}")
    else:
        routes = [
            route for route in routes if route.source == "verified-registry"
        ]
    if keep_duplicate_models:
        return routes, []
    selected, duplicates = deduplicate_routes(routes)
    if requested and duplicates:
        details = ", ".join(
            f"{item.route_id}->{item.duplicate_of}" for item in duplicates
        )
        raise ValueError(f"explicit routes resolve to duplicate models: {details}")
    return selected, duplicates


def _parse_args(argv: Sequence[str] | None) -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="Run isolated adversarial reviews across configured text models."
    )
    parser.add_argument("--list-routes", action="store_true")
    parser.add_argument("--dry-run", action="store_true")
    parser.add_argument("--allow-external", action="store_true")
    parser.add_argument("--artifact", type=Path)
    parser.add_argument("--brief", type=Path)
    parser.add_argument("--output", type=Path)
    parser.add_argument("--route", action="append", default=[])
    parser.add_argument("--keep-duplicate-models", action="store_true")
    parser.add_argument("--require-min-reviewers", type=_positive_int, default=2)
    parser.add_argument("--max-workers", type=_positive_int, default=4)
    parser.add_argument("--timeout", type=_positive_float, default=120)
    parser.add_argument("--max-tokens", type=_positive_int, default=8000)
    parser.add_argument("--max-attempts", type=int, choices=(1, 2), default=2)
    parser.add_argument("--save-raw-invalid-responses", action="store_true")
    parser.add_argument(
        "--visual-review",
        action="store_true",
        help="Require the visual-only current_ugliness_one_sentence checkpoint.",
    )
    parser.add_argument("--max-input-chars", type=_positive_int, default=120_000)
    return parser.parse_args(argv)


def main(argv: Sequence[str] | None = None) -> int:
    args = _parse_args(argv)
    try:
        discovery = discover_routes()
    except (OSError, json.JSONDecodeError, ValueError) as exc:
        print(
            f"route discovery failed: {type(exc).__name__}",
            file=sys.stderr,
        )
        return 2
    if args.list_routes:
        print(json.dumps(build_route_report(discovery), ensure_ascii=False, indent=2))
        return 0
    try:
        selected, duplicates = _select_routes(
            discovery,
            args.route,
            args.keep_duplicate_models,
        )
    except ValueError as exc:
        print(str(exc), file=sys.stderr)
        return 2
    meets_minimum = len(selected) >= args.require_min_reviewers
    verified_unavailable = [
        item.route_id
        for item in discovery.unavailable
        if item.source == "verified-registry"
    ]
    meets_expected = not verified_unavailable
    if args.dry_run:
        report = build_route_report(discovery)
        report["selected"] = [route.route_id for route in selected]
        report["duplicates"] = [asdict(item) for item in duplicates]
        report["require_min_reviewers"] = args.require_min_reviewers
        report["meets_require_min_reviewers"] = meets_minimum
        report["meets_expected_reviewers"] = meets_expected
        print(json.dumps(report, ensure_ascii=False, indent=2))
        return 0 if meets_minimum and meets_expected else 2
    if not meets_minimum:
        print(
            f"only {len(selected)} distinct configured reviewers; "
            f"need {args.require_min_reviewers}",
            file=sys.stderr,
        )
        return 2
    if not meets_expected:
        print(
            "verified reviewers unavailable: " + ", ".join(verified_unavailable),
            file=sys.stderr,
        )
        return 2
    if not args.allow_external:
        print("live review requires --allow-external", file=sys.stderr)
        return 2
    if not args.artifact or not args.brief or not args.output:
        print("live review requires --artifact, --brief, and --output", file=sys.stderr)
        return 2
    try:
        artifact = _read_text_limited(args.artifact, args.max_input_chars)
        brief = _read_text_limited(args.brief, args.max_input_chars)
    except ValueError as exc:
        print(str(exc), file=sys.stderr)
        return 2
    except (OSError, UnicodeError) as exc:
        print(f"review input read failed: {type(exc).__name__}", file=sys.stderr)
        return 2
    prompt = build_review_prompt(
        brief,
        artifact,
        visual_review=args.visual_review,
    )
    if len(prompt) > args.max_input_chars:
        print("review input exceeds --max-input-chars", file=sys.stderr)
        return 2
    runnable, preflight_failures = preflight_routes(
        selected, args.timeout, max_attempts=args.max_attempts
    )
    results = preflight_failures + run_reviews(
        runnable,
        prompt,
        max_workers=args.max_workers,
        timeout=args.timeout,
        max_tokens=args.max_tokens,
        max_attempts=args.max_attempts,
        keep_raw_invalid=args.save_raw_invalid_responses,
        visual_review=args.visual_review,
    )
    write_review_bundle(
        output_dir=args.output,
        discovery=discovery,
        selected=selected,
        duplicates=duplicates,
        results=results,
        prompt_sha256=prompt_digest(prompt),
    )
    failed = [result for result in results if result.status != "ok"]
    if failed:
        print(
            "review incomplete: "
            + ", ".join(f"{item.route_id}={item.status}" for item in failed),
            file=sys.stderr,
        )
        return 3
    print(f"review bundle written to {args.output}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
