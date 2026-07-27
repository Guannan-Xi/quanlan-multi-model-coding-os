from __future__ import annotations

import json
import subprocess
import sys
import tempfile
import unittest
import urllib.error
from contextlib import redirect_stderr, redirect_stdout
from io import StringIO
from pathlib import Path
from unittest.mock import MagicMock, patch


SCRIPTS_DIR = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(SCRIPTS_DIR))

import multi_model_review as mmr


class RouteDiscoveryTests(unittest.TestCase):
    def test_discovers_canonical_and_known_routes_without_exposing_secrets(self) -> None:
        env = {
            "REVIEW_MODEL_CLAUDE_PROVIDER": "anthropic",
            "REVIEW_MODEL_CLAUDE_API_KEY": "secret-claude",
            "REVIEW_MODEL_CLAUDE_BASE_URL": "https://claude.example/v1",
            "REVIEW_MODEL_CLAUDE_MODEL": "claude-review",
            "DEEPSEEK_CLAUDECC_API_KEY": "secret-deepseek",
            "DEEPSEEK_CLAUDECC_BASE_URL": "https://deepseek.example/v1",
            "DEEPSEEK_CLAUDECC_MODEL": "deepseek-review",
        }

        discovery = mmr.discover_routes(env)

        self.assertEqual(
            [route.route_id for route in discovery.usable],
            ["claude", "deepseek"],
        )
        self.assertEqual(discovery.unavailable, [])
        report = json.dumps(mmr.build_route_report(discovery), ensure_ascii=False)
        self.assertNotIn("secret-claude", report)
        self.assertNotIn("secret-deepseek", report)
        self.assertNotIn("claude.example", report)

    def test_marks_incomplete_routes_unavailable_without_guessing(self) -> None:
        env = {
            "ANTHROPIC_API_KEY": "secret-anthropic",
            "ANTHROPIC_BASE_URL": "https://anthropic.example",
            "OPENAI_API_KEY": "secret-openai",
        }

        discovery = mmr.discover_routes(env)

        self.assertEqual(discovery.usable, [])
        unavailable = {item.route_id: item.missing for item in discovery.unavailable}
        self.assertEqual(unavailable["anthropic"], ("model",))
        self.assertEqual(unavailable["openai"], ("base_url", "model"))
        self.assertNotIn("secret", repr(discovery.unavailable))

    def test_usable_fallback_replaces_an_unavailable_preferred_route(self) -> None:
        env = {
            "REVIEW_MODEL_DEEPSEEK_PROVIDER": "deepseek",
            "DEEPSEEK_CLAUDECC_API_KEY": "fallback-secret",
            "DEEPSEEK_CLAUDECC_BASE_URL": "https://fallback.example/v1",
            "DEEPSEEK_CLAUDECC_MODEL": "fallback-model",
        }

        discovery = mmr.discover_routes(env)

        self.assertEqual([route.route_id for route in discovery.usable], ["deepseek"])
        self.assertEqual(discovery.unavailable, [])

    def test_discovers_dynamic_headroom_lanes(self) -> None:
        env = {
            "LLM_ALL_HEADROOM_LANE_2_API_KEY": "lane-secret",
            "LLM_ALL_HEADROOM_LANE_2_BASE_URL": "https://lane.example/v1",
            "LLM_ALL_HEADROOM_LANE_2_MODEL": "review-model",
        }

        discovery = mmr.discover_routes(env)

        self.assertEqual(len(discovery.usable), 1)
        self.assertEqual(discovery.usable[0].route_id, "headroom-lane-2")

    def test_discovers_quanlan_profiles_through_the_existing_resolver(self) -> None:
        def fake_run(command: list[str], **_: object) -> subprocess.CompletedProcess[str]:
            profile = command[2]
            payload = {
                "profile": profile,
                "ok": profile == "gemini",
                "api_key": {"set": profile == "gemini"},
                "base_url": {"set": profile == "gemini"},
                "model": {"set": profile == "gemini", "value": "gemini-review"},
                "missing": [] if profile == "gemini" else ["api_key"],
            }
            return subprocess.CompletedProcess(command, 0, json.dumps(payload), "")

        routes = mmr.discover_quanlan_routes(
            resolver_path=Path("resolver.py"),
            profiles=("gemini", "minimax"),
            run_command=fake_run,
        )

        usable = next(item for item in routes if isinstance(item, mmr.Route))
        unavailable = next(
            item for item in routes if isinstance(item, mmr.UnavailableRoute)
        )
        self.assertEqual(usable.route_id, "gemini")
        self.assertEqual(usable.protocol, "quanlan-helper")
        self.assertEqual(usable.profile, "gemini")
        self.assertEqual(unavailable.route_id, "minimax")
        self.assertNotIn("api_key", repr(usable))

    def test_verified_registry_wins_and_applies_exclusions_and_blocks(self) -> None:
        registry = {
            "version": 1,
            "excluded_routes": [{"route_id": "glm", "reason": "user excluded"}],
            "blocked_routes": [
                {"route_id": "grok", "reason": "provider permission denied"}
            ],
            "routes": [
                {
                    "route_id": "gemini",
                    "provider": "gemini",
                    "protocol": "openai",
                    "api_key_env": "GEMINI_TEST_KEY",
                    "base_url_env": "GEMINI_TEST_BASE",
                    "model_id": "registry-model",
                    "model_identity": "google:gemini-review",
                    "json_mode": True,
                    "verified_at": "2026-07-10T00:00:00+08:00",
                }
            ],
        }
        env = {
            "GEMINI_TEST_KEY": "registry-secret",
            "GEMINI_TEST_BASE": "https://registry.example/v1",
            "GLM_API_KEY": "glm-secret",
            "GLM_BASE_URL": "https://glm.example/v1",
            "GLM_MODEL": "glm-model",
        }

        with tempfile.TemporaryDirectory() as temp_dir:
            registry_path = Path(temp_dir) / "verified_routes.json"
            registry_path.write_text(json.dumps(registry), encoding="utf-8")
            discovery = mmr.discover_routes(env, registry_path=registry_path)

        self.assertEqual([route.route_id for route in discovery.usable], ["gemini"])
        self.assertEqual(discovery.usable[0].source, "verified-registry")
        self.assertTrue(discovery.usable[0].json_mode)
        self.assertFalse(discovery.usable[0].json_schema)
        self.assertEqual(discovery.usable[0].model_identity, "google:gemini-review")
        self.assertEqual([item.route_id for item in discovery.excluded], ["glm"])
        self.assertEqual([item.route_id for item in discovery.blocked], ["grok"])

    def test_verified_registry_supports_quanlan_helper_profiles(self) -> None:
        registry = {
            "version": 1,
            "routes": [
                {
                    "route_id": "gemini-helper",
                    "provider": "gemini",
                    "protocol": "quanlan-helper",
                    "profile": "gemini",
                    "model_id": "gemini-review",
                    "model_identity": "google:gemini-review",
                }
            ],
        }

        with tempfile.TemporaryDirectory() as temp_dir:
            registry_path = Path(temp_dir) / "verified_routes.json"
            registry_path.write_text(json.dumps(registry), encoding="utf-8")
            discovery = mmr.discover_routes({}, registry_path=registry_path)

        self.assertEqual([route.route_id for route in discovery.usable], ["gemini-helper"])
        route = discovery.usable[0]
        self.assertEqual(route.protocol, "quanlan-helper")
        self.assertEqual(route.profile, "gemini")
        self.assertEqual(route.api_key, "")
        self.assertEqual(route.base_url, "")

    def test_verified_registry_requires_profile_for_quanlan_helper(self) -> None:
        registry = {
            "version": 1,
            "routes": [
                {
                    "route_id": "broken-helper",
                    "provider": "gemini",
                    "protocol": "quanlan-helper",
                    "model_id": "gemini-review",
                }
            ],
        }

        with tempfile.TemporaryDirectory() as temp_dir:
            registry_path = Path(temp_dir) / "verified_routes.json"
            registry_path.write_text(json.dumps(registry), encoding="utf-8")
            with self.assertRaisesRegex(ValueError, "profile"):
                mmr.discover_routes({}, registry_path=registry_path)

    def test_unverified_route_cannot_replace_unavailable_verified_route(self) -> None:
        registry = {
            "version": 1,
            "routes": [
                {
                    "route_id": "deepseek",
                    "provider": "deepseek",
                    "protocol": "openai",
                    "api_key_env": "VERIFIED_DEEPSEEK_KEY",
                    "base_url_env": "VERIFIED_DEEPSEEK_BASE",
                    "model_id": "verified-model",
                }
            ],
        }
        env = {
            "VERIFIED_DEEPSEEK_BASE": "https://verified.example/v1",
            "REVIEW_MODEL_DEEPSEEK_PROVIDER": "deepseek",
            "REVIEW_MODEL_DEEPSEEK_API_KEY": "fallback-secret",
            "REVIEW_MODEL_DEEPSEEK_BASE_URL": "https://fallback.example/v1",
            "REVIEW_MODEL_DEEPSEEK_MODEL": "fallback-model",
        }

        with tempfile.TemporaryDirectory() as temp_dir:
            registry_path = Path(temp_dir) / "verified_routes.json"
            registry_path.write_text(json.dumps(registry), encoding="utf-8")
            discovery = mmr.discover_routes(env, registry_path=registry_path)

        self.assertEqual(discovery.usable, [])
        self.assertEqual(len(discovery.unavailable), 1)
        self.assertEqual(discovery.unavailable[0].route_id, "deepseek")
        self.assertEqual(discovery.unavailable[0].source, "verified-registry")

    def test_verified_registry_normalizes_route_ids(self) -> None:
        registry = {
            "version": 1,
            "routes": [
                {
                    "route_id": "My_Route",
                    "provider": "openai-compatible",
                    "protocol": "openai",
                    "api_key_env": "MY_ROUTE_KEY",
                    "base_url_env": "MY_ROUTE_BASE",
                    "model_id": "review-model",
                }
            ],
        }
        env = {
            "MY_ROUTE_KEY": "route-secret",
            "MY_ROUTE_BASE": "https://route.example/v1",
        }

        with tempfile.TemporaryDirectory() as temp_dir:
            registry_path = Path(temp_dir) / "verified_routes.json"
            registry_path.write_text(json.dumps(registry), encoding="utf-8")
            discovery = mmr.discover_routes(env, registry_path=registry_path)

        self.assertEqual(discovery.usable[0].route_id, "my-route")
        selected, _ = mmr._select_routes(discovery, ["MY_ROUTE"], False)
        self.assertEqual(selected[0].route_id, "my-route")

    def test_verified_registry_rejects_unsafe_route_ids(self) -> None:
        registry = {
            "version": 1,
            "routes": [
                {
                    "route_id": "../escape",
                    "provider": "openai-compatible",
                    "protocol": "openai",
                    "api_key_env": "ESCAPE_KEY",
                    "base_url_env": "ESCAPE_BASE",
                    "model_id": "review-model",
                }
            ],
        }
        env = {
            "ESCAPE_KEY": "route-secret",
            "ESCAPE_BASE": "https://route.example/v1",
        }

        with tempfile.TemporaryDirectory() as temp_dir:
            registry_path = Path(temp_dir) / "verified_routes.json"
            registry_path.write_text(json.dumps(registry), encoding="utf-8")
            with self.assertRaisesRegex(ValueError, "route_id"):
                mmr.discover_routes(env, registry_path=registry_path)


class ReviewWorkflowTests(unittest.TestCase):
    def setUp(self) -> None:
        self.route_a = mmr.Route(
            route_id="route-a",
            provider="openai-compatible",
            protocol="openai",
            api_key="secret-a",
            base_url="https://a.example/v1",
            model="same-model",
            source="verified-registry",
        )
        self.route_b = mmr.Route(
            route_id="route-b",
            provider="relay",
            protocol="openai",
            api_key="secret-b",
            base_url="https://b.example/v1",
            model="same-model",
            source="verified-registry",
        )

    def test_route_repr_hides_connection_values(self) -> None:
        rendered = repr(self.route_a)

        self.assertNotIn("secret-a", rendered)
        self.assertNotIn("a.example", rendered)

    def _opus_route(self, *, base_url: str = mmr.OPUS48_BASE_URL) -> mmr.Route:
        return mmr.Route(
            route_id="opus48",
            provider="llm-all-openai-compatible",
            protocol="openai",
            api_key="opus-secret",
            base_url=base_url,
            model="claude-opus-4-8",
            source="verified-registry",
        )

    def test_opus48_preflight_requires_exact_base_url_without_calling_upstream(self) -> None:
        route = self._opus_route(base_url="https://llm-all.pro/v1/")

        with patch.object(mmr.urllib.request, "urlopen") as urlopen:
            with self.assertRaisesRegex(mmr.ProviderCallError, "base URL"):
                mmr.preflight_opus48_model(route, timeout=1)

        urlopen.assert_not_called()

    def test_opus48_preflight_checks_advertised_model_with_exact_id(self) -> None:
        route = self._opus_route()
        response = MagicMock()
        response.read.return_value = json.dumps(
            {"data": [{"id": "claude-opus-4-8"}, {"id": "another-model"}]}
        ).encode("utf-8")
        response.__enter__.return_value = response

        with patch.object(mmr.urllib.request, "urlopen", return_value=response) as urlopen:
            mmr.preflight_opus48_model(route, timeout=1)

        request = urlopen.call_args.args[0]
        self.assertEqual(request.full_url, "https://llm-all.pro/v1/models")
        self.assertEqual(request.get_method(), "GET")
        self.assertEqual(request.get_header("Authorization"), "Bearer opus-secret")

    def test_opus48_preflight_rejects_missing_advertised_model_without_leaking_connection(self) -> None:
        route = self._opus_route()
        response = MagicMock()
        response.read.return_value = json.dumps({"data": [{"id": "other-model"}]}).encode(
            "utf-8"
        )
        response.__enter__.return_value = response

        with patch.object(mmr.urllib.request, "urlopen", return_value=response):
            runnable, failures = mmr.preflight_routes([route], timeout=1)

        self.assertEqual(runnable, [])
        self.assertEqual(len(failures), 1)
        self.assertEqual(failures[0].status, "preflight_failed")
        self.assertNotIn("opus-secret", failures[0].error or "")
        self.assertNotIn("llm-all.pro", failures[0].error or "")

    def test_opus48_preflight_retries_524_once_and_keeps_result_incomplete(self) -> None:
        route = self._opus_route()
        error = urllib.error.HTTPError(
            "https://llm-all.pro/v1/models", 524, "timeout", {}, None
        )

        with patch.object(mmr, "preflight_opus48_model", side_effect=error) as preflight:
            runnable, failures = mmr.preflight_routes([route], timeout=1)

        self.assertEqual(runnable, [])
        self.assertEqual(preflight.call_count, 2)
        self.assertEqual(failures[0].status, "preflight_failed")
        self.assertEqual(failures[0].attempts, 2)

    def test_deduplicates_same_model_across_channels(self) -> None:
        unique, duplicates = mmr.deduplicate_routes([self.route_a, self.route_b])

        self.assertEqual([route.route_id for route in unique], ["route-a"])
        self.assertEqual(duplicates[0].route_id, "route-b")
        self.assertEqual(duplicates[0].duplicate_of, "route-a")

    def test_builds_one_immutable_prompt_for_every_reviewer(self) -> None:
        prompt = mmr.build_review_prompt("Goal: verify release readiness", "artifact body")

        self.assertIn("Goal: verify release readiness", prompt)
        self.assertIn("artifact body", prompt)
        self.assertIn("Return one JSON object only", prompt)
        self.assertIn("single highest-impact issue", prompt)
        self.assertIn("under 900 characters", prompt)
        self.assertNotIn("current_ugliness_one_sentence", prompt)
        self.assertEqual(len(mmr.prompt_digest(prompt)), 64)

    def test_visual_prompt_requires_current_ugliness_checkpoint(self) -> None:
        prompt = mmr.build_review_prompt(
            "Goal: inspect rendered frames",
            "visual artifact",
            visual_review=True,
        )

        self.assertIn("目前丑在哪", prompt)
        self.assertIn("current_ugliness_one_sentence", prompt)

    def test_prompt_hash_includes_the_system_prompt(self) -> None:
        first = mmr.prompt_digest("same user prompt", system_prompt="system one")
        second = mmr.prompt_digest("same user prompt", system_prompt="system two")

        self.assertNotEqual(first, second)

    def test_extracts_review_json_from_plain_or_fenced_output(self) -> None:
        expected = {"decision": "FAIL", "issues": [], "unknowns": [], "current_ugliness_one_sentence": "事实卡的标签和正文权重接近，第一眼扫描路径还不够清楚。"}

        self.assertEqual(mmr.extract_review_json(json.dumps(expected)), expected)
        fenced = f"```json\n{json.dumps(expected)}\n```"
        self.assertEqual(mmr.extract_review_json(fenced), expected)

    def test_text_review_accepts_missing_visual_only_field(self) -> None:
        expected = {"decision": "PASS", "issues": [], "unknowns": []}

        self.assertEqual(mmr.extract_review_json(json.dumps(expected)), expected)

    def test_visual_review_rejects_missing_current_ugliness_field(self) -> None:
        response = {"decision": "PASS", "issues": [], "unknowns": []}

        with self.assertRaisesRegex(ValueError, "current_ugliness_one_sentence"):
            mmr.extract_review_json(json.dumps(response), visual_review=True)

    def test_rejects_malformed_issue_contracts(self) -> None:
        malformed = {"decision": "FAIL", "issues": [{}], "unknowns": [], "current_ugliness_one_sentence": "事实卡的标签和正文权重接近，第一眼扫描路径还不够清楚。"}

        with self.assertRaisesRegex(ValueError, "issue 0"):
            mmr.extract_review_json(json.dumps(malformed))

    def test_rejects_trailing_text_and_validates_unknown_types(self) -> None:
        valid = {"decision": "PASS", "issues": [], "unknowns": [], "current_ugliness_one_sentence": "图文信息层级略平，事实卡标签与正文的对比仍可加强。"}
        embedded = f"Review complete.\n```json\n{json.dumps(valid)}\n```"

        with self.assertRaises(json.JSONDecodeError):
            mmr.extract_review_json(embedded)
        invalid = {"decision": "PASS", "issues": [], "unknowns": [123], "current_ugliness_one_sentence": "事实卡的标签和正文权重接近，第一眼扫描路径还不够清楚。"}
        with self.assertRaisesRegex(ValueError, "unknowns"):
            mmr.extract_review_json(json.dumps(invalid))

    def test_parallel_run_keeps_failures_isolated_and_uses_same_prompt(self) -> None:
        seen_prompts: list[str] = []

        def fake_call(route: mmr.Route, prompt: str, timeout: float, max_tokens: int) -> str:
            seen_prompts.append(prompt)
            if route.route_id == "route-b":
                raise TimeoutError("upstream timeout at https://b.example/v1 with secret-b")
            return json.dumps({"decision": "PASS", "issues": [], "unknowns": [], "current_ugliness_one_sentence": "图文信息层级略平，事实卡标签与正文的对比仍可加强。"})

        results = mmr.run_reviews(
            [self.route_a, self.route_b],
            "identical prompt",
            call_fn=fake_call,
            max_workers=2,
            timeout=1,
            max_tokens=500,
        )

        self.assertEqual(seen_prompts, ["identical prompt", "identical prompt"])
        statuses = {result.route_id: result.status for result in results}
        self.assertEqual(statuses, {"route-a": "ok", "route-b": "failed"})
        failed = next(result for result in results if result.route_id == "route-b")
        self.assertNotIn("secret-b", failed.error or "")
        self.assertNotIn("b.example", failed.error or "")

    def test_invalid_json_gets_one_constrained_format_retry(self) -> None:
        calls: list[tuple[str, int]] = []

        def fake_call(route: mmr.Route, prompt: str, timeout: float, max_tokens: int) -> str:
            calls.append((prompt, max_tokens))
            if len(calls) == 1:
                return "not json"
            return json.dumps({"decision": "PASS", "issues": [], "unknowns": [], "current_ugliness_one_sentence": "图文信息层级略平，事实卡标签与正文的对比仍可加强。"})

        result = mmr.run_reviews(
            [self.route_a],
            "original prompt",
            call_fn=fake_call,
            max_attempts=2,
        )[0]

        self.assertEqual(result.status, "ok")
        self.assertEqual(result.attempts, 2)
        self.assertNotEqual(calls[0][0], calls[1][0])
        self.assertEqual([item[1] for item in calls], [2500, 2500])
        self.assertIsNotNone(result.repair_prompt_sha256)

    def test_format_retry_requires_complete_uppercase_decision_values(self) -> None:
        repair = mmr._format_retry_prompt("original prompt", visual_review=True)

        self.assertIn("exactly one of the uppercase strings PASS, FAIL, or INCOMPLETE", repair)
        self.assertIn("PAS, PASSED, lowercase values", repair)
        self.assertIn(
            'current_ugliness_one_sentence',
            repair,
        )

    def test_pas_decision_gets_format_repair_before_valid_retry(self) -> None:
        prompts: list[str] = []

        def fake_call(route: mmr.Route, prompt: str, timeout: float, max_tokens: int) -> str:
            prompts.append(prompt)
            if len(prompts) == 1:
                return json.dumps({"decision": "PAS", "issues": [], "unknowns": [], "current_ugliness_one_sentence": "事实卡的标签和正文权重接近，第一眼扫描路径还不够清楚。"})
            return json.dumps({"decision": "PASS", "issues": [], "unknowns": [], "current_ugliness_one_sentence": "事实卡的标签和正文权重接近，第一眼扫描路径还不够清楚。"})

        result = mmr.run_reviews(
            [self.route_a],
            "original prompt",
            call_fn=fake_call,
            max_attempts=2,
            visual_review=True,
        )[0]

        self.assertEqual(result.status, "ok")
        self.assertEqual(result.attempts, 2)
        self.assertEqual(prompts[0], "original prompt")
        self.assertTrue(prompts[1].startswith("original prompt"))
        self.assertIn("PAS, PASSED, lowercase values", prompts[1])
        self.assertIn(
            'current_ugliness_one_sentence',
            prompts[1],
        )
        self.assertIsNotNone(result.repair_prompt_sha256)

    def test_invalid_raw_response_is_not_retained_without_opt_in(self) -> None:
        def invalid_call(
            route: mmr.Route, prompt: str, timeout: float, max_tokens: int
        ) -> str:
            return "sensitive echoed artifact"

        result = mmr.run_reviews(
            [self.route_a],
            "prompt",
            call_fn=invalid_call,
            max_attempts=1,
        )[0]

        self.assertEqual(result.status, "invalid_response")
        self.assertIsNone(result.raw_response)
        self.assertEqual(result.raw_response_chars, len("sensitive echoed artifact"))
        self.assertIsNotNone(result.raw_response_sha256)

    def test_retry_does_not_misattribute_an_earlier_raw_response(self) -> None:
        calls = 0

        def invalid_call(
            route: mmr.Route, prompt: str, timeout: float, max_tokens: int
        ) -> str:
            nonlocal calls
            calls += 1
            if calls == 1:
                return "first invalid response"
            raise ValueError("model response contained no review text")

        result = mmr.run_reviews(
            [self.route_a],
            "prompt",
            call_fn=invalid_call,
            max_attempts=2,
            keep_raw_invalid=True,
        )[0]

        self.assertEqual(result.status, "invalid_response")
        self.assertEqual(result.raw_response_chars, 0)
        self.assertIsNone(result.raw_response_sha256)
        self.assertIsNone(result.raw_response)

    def test_calls_quanlan_profile_through_existing_helper(self) -> None:
        route = mmr.Route(
            route_id="gemini",
            provider="gemini",
            protocol="quanlan-helper",
            api_key="",
            base_url="",
            model="gemini-review",
            source="quanlan-resolver",
            profile="gemini",
        )

        def fake_run(command: list[str], **_: object) -> subprocess.CompletedProcess[str]:
            output_path = Path(command[command.index("--output-file") + 1])
            output_path.write_text(
                json.dumps({"decision": "PASS", "issues": [], "unknowns": [], "current_ugliness_one_sentence": "图文信息层级略平，事实卡标签与正文的对比仍可加强。"}),
                encoding="utf-8",
            )
            return subprocess.CompletedProcess(command, 0, "{}", "")

        raw = mmr.call_quanlan_helper(
            route,
            "review prompt",
            timeout=5,
            max_tokens=500,
            caller_path=Path("caller.py"),
            run_command=fake_run,
        )

        self.assertEqual(mmr.extract_review_json(raw)["decision"], "PASS")

    def test_builds_openai_compatible_request_and_reads_response(self) -> None:
        request = mmr._request_for(self.route_a, "review prompt", 500)
        body = json.loads(request.data.decode("utf-8"))
        self.assertNotIn("response_format", body)

        self.assertTrue(request.full_url.endswith("/v1/chat/completions"))
        self.assertEqual(request.get_header("User-agent"), "Codex-Multi-Model-Review/1.0")
        self.assertEqual(body["model"], "same-model")
        self.assertEqual(body["messages"][-1]["content"], "review prompt")
        response = {
            "choices": [{"message": {"content": "{\"decision\":\"PASS\"}"}}]
        }
        self.assertEqual(
            mmr._response_text(self.route_a, response),
            '{"decision":"PASS"}',
        )
        self.assertEqual(mmr._response_text(self.route_a, "plain response"), "plain response")

    def test_json_mode_adds_response_format(self) -> None:
        route = mmr.Route(
            route_id="json-route",
            provider="openai-compatible",
            protocol="openai",
            api_key="secret-json",
            base_url="https://json.example/v1",
            model="json-model",
            source="test",
            json_mode=True,
        )

        request = mmr._request_for(route, "review prompt", 500)
        body = json.loads(request.data.decode("utf-8"))

        self.assertEqual(body["response_format"], {"type": "json_object"})

    def test_json_schema_route_enforces_review_contract_in_request(self) -> None:
        route = mmr.Route(
            route_id="schema-route",
            provider="openai-compatible",
            protocol="openai",
            api_key="secret",
            base_url="https://schema.example/v1",
            model="schema-model",
            source="test",
            json_schema=True,
        )

        request = mmr._request_for(route, "review prompt", 500)
        body = json.loads(request.data.decode("utf-8"))
        schema = body["response_format"]["json_schema"]

        self.assertEqual(body["response_format"]["type"], "json_schema")
        self.assertTrue(schema["strict"])
        self.assertEqual(
            schema["schema"]["properties"]["decision"]["enum"],
            ["PASS", "FAIL", "INCOMPLETE"],
        )
        self.assertEqual(
            schema["schema"]["properties"]["issues"]["items"]["required"],
            list(mmr.ISSUE_FIELDS),
        )
        self.assertEqual(
            schema["schema"]["properties"]["issues"]["items"]["properties"]
            ["severity"]["enum"],
            ["P0", "P1", "P2"],
        )

    def test_review_tool_route_enforces_review_contract_in_request(self) -> None:
        route = mmr.Route(
            route_id="tool-route",
            provider="openai-compatible",
            protocol="openai",
            api_key="secret",
            base_url="https://tool.example/v1",
            model="tool-model",
            source="test",
            review_tool_call=True,
        )

        request = mmr._request_for(route, "review prompt", 500)
        body = json.loads(request.data.decode("utf-8"))
        function = body["tools"][0]["function"]

        self.assertEqual(function["name"], mmr.REVIEW_TOOL_NAME)
        self.assertTrue(function["strict"])
        self.assertEqual(
            body["tool_choice"]["function"]["name"],
            mmr.REVIEW_TOOL_NAME,
        )
        self.assertEqual(
            function["parameters"]["properties"]["decision"]["enum"],
            ["PASS", "FAIL", "INCOMPLETE"],
        )

    def test_review_tool_arguments_are_used_as_response_text(self) -> None:
        route = mmr.Route(
            route_id="tool-route",
            provider="openai-compatible",
            protocol="openai",
            api_key="secret",
            base_url="https://tool.example/v1",
            model="tool-model",
            source="test",
            review_tool_call=True,
        )
        payload = {
            "choices": [
                {
                    "message": {
                        "content": None,
                        "tool_calls": [
                            {
                                "type": "function",
                                "function": {
                                    "name": mmr.REVIEW_TOOL_NAME,
                                    "arguments": '{"decision":"PASS","issues":[],"unknowns":[],"current_ugliness_one_sentence":"图文信息层级略平，事实卡标签与正文的对比仍可加强。"}',
                                },
                            }
                        ],
                    }
                }
            ]
        }

        self.assertEqual(
            mmr._response_text(route, payload),
                    '{"decision":"PASS","issues":[],"unknowns":[],"current_ugliness_one_sentence":"图文信息层级略平，事实卡标签与正文的对比仍可加强。"}',
        )

    def test_builds_anthropic_request_and_reads_response(self) -> None:
        route = mmr.Route(
            route_id="claude",
            provider="anthropic",
            protocol="anthropic",
            api_key="secret-claude",
            base_url="https://claude.example/v1",
            model="claude-review",
            source="test",
        )

        request = mmr._request_for(route, "review prompt", 500)
        body = json.loads(request.data.decode("utf-8"))

        self.assertTrue(request.full_url.endswith("/v1/messages"))
        self.assertEqual(request.get_header("User-agent"), "Codex-Multi-Model-Review/1.0")
        self.assertEqual(body["messages"][0]["content"], "review prompt")
        response = {"content": [{"type": "text", "text": "review result"}]}
        self.assertEqual(mmr._response_text(route, response), "review result")

    def test_writes_a_secret_free_review_bundle(self) -> None:
        discovery = mmr.Discovery(usable=[self.route_a], unavailable=[])
        results = [
            mmr.ReviewResult(
                route_id="route-a",
                status="ok",
                latency_ms=12,
                prompt_sha256="digest",
                review={"decision": "PASS", "issues": [], "unknowns": []},
            )
        ]

        with tempfile.TemporaryDirectory() as temp_dir:
            output_dir = Path(temp_dir)
            mmr.write_review_bundle(
                output_dir=output_dir,
                discovery=discovery,
                selected=[self.route_a],
                duplicates=[],
                results=results,
                prompt_sha256="digest",
            )
            written = "\n".join(
                path.read_text(encoding="utf-8")
                for path in output_dir.rglob("*.json")
            )

        self.assertNotIn("secret-a", written)
        self.assertNotIn("a.example", written)
        self.assertIn('"route-a"', written)

    def test_invalid_response_writes_local_diagnostic_without_polluting_manifest(self) -> None:
        result = mmr.ReviewResult(
            route_id="route-a",
            status="invalid_response",
            latency_ms=12,
            prompt_sha256="digest",
            error="invalid JSON",
            raw_response="markdown instead of json",
            raw_response_sha256="raw-digest",
            attempts=2,
        )
        discovery = mmr.Discovery(usable=[self.route_a], unavailable=[])

        with tempfile.TemporaryDirectory() as temp_dir:
            output_dir = Path(temp_dir)
            mmr.write_review_bundle(
                output_dir=output_dir,
                discovery=discovery,
                selected=[self.route_a],
                duplicates=[],
                results=[result],
                prompt_sha256="digest",
            )
            manifest = (output_dir / "manifest.json").read_text(encoding="utf-8")
            diagnostic = (output_dir / "diagnostics" / "route-a.txt").read_text(
                encoding="utf-8"
            )

        self.assertNotIn("markdown instead of json", manifest)
        self.assertIn('"acceptance_state": "ACCEPTANCE_INCOMPLETE"', manifest)
        self.assertEqual(diagnostic, "markdown instead of json")

    def test_cli_dry_run_is_secret_free_and_live_mode_requires_explicit_flag(self) -> None:
        discovery = mmr.Discovery(
            usable=[self.route_a, self.route_b],
            unavailable=[],
        )
        output = StringIO()
        errors = StringIO()
        with patch.object(mmr, "discover_routes", return_value=discovery):
            with redirect_stdout(output), redirect_stderr(errors):
                dry_run_status = mmr.main(
                    [
                        "--dry-run",
                        "--keep-duplicate-models",
                        "--require-min-reviewers",
                        "2",
                    ]
                )
                live_status = mmr.main(["--keep-duplicate-models"])

        rendered = output.getvalue() + errors.getvalue()
        self.assertEqual(dry_run_status, 0)
        self.assertEqual(live_status, 2)
        self.assertIn("live review requires --allow-external", rendered)
        self.assertNotIn("secret-a", rendered)
        self.assertNotIn("a.example", rendered)

    def test_cli_rejects_non_positive_resource_limits(self) -> None:
        invalid_arguments = (
            ("--require-min-reviewers", "0"),
            ("--max-workers", "0"),
            ("--timeout", "0"),
            ("--timeout", "nan"),
            ("--max-tokens", "-1"),
            ("--max-input-chars", "0"),
        )

        for name, value in invalid_arguments:
            with self.subTest(argument=name, value=value):
                with redirect_stderr(StringIO()):
                    with self.assertRaises(SystemExit) as raised:
                        mmr._parse_args([name, value])
                self.assertEqual(raised.exception.code, 2)

    def test_text_input_reader_is_bounded_before_prompt_construction(self) -> None:
        with tempfile.TemporaryDirectory() as temp_dir:
            path = Path(temp_dir) / "large.txt"
            path.write_text("x" * 11, encoding="utf-8")

            with self.assertRaisesRegex(ValueError, "exceeds --max-input-chars"):
                mmr._read_text_limited(path, 10)

    def test_cli_rejects_oversized_files_before_external_calls(self) -> None:
        discovery = mmr.Discovery(usable=[self.route_a], unavailable=[])
        with tempfile.TemporaryDirectory() as temp_dir:
            root = Path(temp_dir)
            artifact = root / "artifact.txt"
            brief = root / "brief.txt"
            output = root / "output"
            artifact.write_text("x" * 11, encoding="utf-8")
            brief.write_text("brief", encoding="utf-8")
            errors = StringIO()
            with patch.object(mmr, "discover_routes", return_value=discovery):
                with patch.object(mmr, "run_reviews") as run_reviews:
                    with redirect_stderr(errors):
                        status = mmr.main(
                            [
                                "--allow-external",
                                "--artifact",
                                str(artifact),
                                "--brief",
                                str(brief),
                                "--output",
                                str(output),
                                "--route",
                                "route-a",
                                "--require-min-reviewers",
                                "1",
                                "--max-input-chars",
                                "10",
                            ]
                        )

        self.assertEqual(status, 2)
        self.assertIn("exceeds --max-input-chars", errors.getvalue())
        run_reviews.assert_not_called()

    def test_explicit_duplicate_routes_are_not_silently_removed(self) -> None:
        discovery = mmr.Discovery(usable=[self.route_a, self.route_b], unavailable=[])

        with self.assertRaisesRegex(ValueError, "explicit routes resolve to duplicate models"):
            mmr._select_routes(discovery, ["route-a", "route-b"], False)

    def test_default_selection_uses_only_verified_registry_tier(self) -> None:
        verified = mmr.Route(
            route_id="verified",
            provider="provider-a",
            protocol="openai",
            api_key="secret-a",
            base_url="https://a.example/v1",
            model="model-a",
            source="verified-registry",
        )
        fallback = mmr.Route(
            route_id="fallback",
            provider="provider-b",
            protocol="openai",
            api_key="secret-b",
            base_url="https://b.example/v1",
            model="model-b",
            source="known",
        )
        discovery = mmr.Discovery(usable=[verified, fallback], unavailable=[])

        selected, _ = mmr._select_routes(discovery, [], False)

        self.assertEqual([route.route_id for route in selected], ["verified"])

    def test_default_selection_does_not_fall_back_to_unverified_routes(self) -> None:
        fallback = mmr.Route(
            route_id="fallback",
            provider="provider-b",
            protocol="openai",
            api_key="secret-b",
            base_url="https://b.example/v1",
            model="model-b",
            source="known",
        )
        discovery = mmr.Discovery(usable=[fallback], unavailable=[])

        selected, _ = mmr._select_routes(discovery, [], False)

        self.assertEqual(selected, [])

    def test_requested_route_ids_are_normalized(self) -> None:
        discovery = mmr.Discovery(usable=[self.route_a], unavailable=[])

        selected, _ = mmr._select_routes(discovery, ["ROUTE_A"], False)

        self.assertEqual([route.route_id for route in selected], ["route-a"])

    def test_canonical_model_identity_deduplicates_aliases(self) -> None:
        first = mmr.Route(
            route_id="first",
            provider="relay-a",
            protocol="openai",
            api_key="secret-a",
            base_url="https://a.example/v1",
            model="vendor/model-v1",
            model_identity="vendor:model",
            source="test",
        )
        second = mmr.Route(
            route_id="second",
            provider="relay-b",
            protocol="openai",
            api_key="secret-b",
            base_url="https://b.example/v1",
            model="model-latest",
            model_identity="vendor:model",
            source="test",
        )

        selected, duplicates = mmr.deduplicate_routes([first, second])

        self.assertEqual([route.route_id for route in selected], ["first"])
        self.assertEqual(duplicates[0].route_id, "second")

    def test_route_report_contains_only_a_model_fingerprint(self) -> None:
        report = mmr.build_route_report(
            mmr.Discovery(usable=[self.route_a], unavailable=[])
        )
        serialized = json.dumps(report)

        self.assertIn("model_fingerprint", report["usable"][0])
        self.assertNotIn("same-model", serialized)

    def test_dry_run_reports_routes_even_when_minimum_is_not_met(self) -> None:
        discovery = mmr.Discovery(usable=[self.route_a], unavailable=[])
        output = StringIO()
        errors = StringIO()
        with patch.object(mmr, "discover_routes", return_value=discovery):
            with redirect_stdout(output), redirect_stderr(errors):
                status = mmr.main(["--dry-run", "--require-min-reviewers", "2"])

        report = json.loads(output.getvalue())
        self.assertEqual(status, 2)
        self.assertFalse(report["meets_require_min_reviewers"])
        self.assertEqual(report["selected"], ["route-a"])

    def test_verified_unavailable_route_makes_preflight_incomplete(self) -> None:
        discovery = mmr.Discovery(
            usable=[self.route_a],
            unavailable=[
                mmr.UnavailableRoute(
                    route_id="verified-missing",
                    missing=("api_key",),
                    source="verified-registry",
                )
            ],
        )
        output = StringIO()
        with patch.object(mmr, "discover_routes", return_value=discovery):
            with redirect_stdout(output):
                status = mmr.main(["--dry-run", "--require-min-reviewers", "1"])

        report = json.loads(output.getvalue())
        self.assertEqual(status, 2)
        self.assertTrue(report["meets_require_min_reviewers"])
        self.assertFalse(report["meets_expected_reviewers"])

    def test_registry_rejects_unknown_protocol(self) -> None:
        registry = {
            "version": 1,
            "routes": [
                {
                    "route_id": "bad",
                    "provider": "bad",
                    "protocol": "open-ai",
                    "api_key_env": "BAD_KEY",
                    "base_url_env": "BAD_BASE",
                    "model_id": "bad-model",
                }
            ],
        }
        env = {"BAD_KEY": "secret", "BAD_BASE": "https://bad.example/v1"}

        with tempfile.TemporaryDirectory() as temp_dir:
            path = Path(temp_dir) / "registry.json"
            path.write_text(json.dumps(registry), encoding="utf-8")
            with self.assertRaisesRegex(ValueError, "unsupported protocol"):
                mmr.discover_routes(env, registry_path=path)

    def test_registry_errors_are_reported_without_traceback(self) -> None:
        errors = StringIO()
        with patch.object(
            mmr, "discover_routes", side_effect=ValueError("broken registry details")
        ):
            with redirect_stderr(errors):
                status = mmr.main(["--dry-run"])

        self.assertEqual(status, 2)
        self.assertIn("route discovery failed", errors.getvalue())
        self.assertNotIn("Traceback", errors.getvalue())

    def test_subprocess_errors_keep_only_safe_diagnostics(self) -> None:
        summary, retryable = mmr._subprocess_failure_summary(
            "PermissionDeniedError Error code: 403 at https://secret.example key=abc",
            1,
        )

        self.assertEqual(summary, "PermissionDeniedError http_status=403 process_status=1")
        self.assertFalse(retryable)

    def test_524_is_retryable_for_subprocess_and_http_routes(self) -> None:
        summary, subprocess_retryable = mmr._subprocess_failure_summary(
            "APIStatusError status_code=524 request_id=redacted",
            1,
        )
        http_error = urllib.error.HTTPError(
            "https://review.example/v1", 524, "A timeout occurred", {}, None
        )

        self.assertEqual(summary, "APIStatusError http_status=524 process_status=1")
        self.assertTrue(subprocess_retryable)
        self.assertTrue(mmr._is_retryable(http_error))


if __name__ == "__main__":
    unittest.main()
