# Global model-review connection policy

- The declared Opus reviewer route uses the OpenAI-compatible protocol.
- Its non-secret base URL is `https://llm-all.pro/v1`, supplied through `REVIEW_MODEL_OPUS48_BASE_URL`.
- The API key is read only from `REVIEW_MODEL_OPUS48_API_KEY`; never write, log, or echo its value.
- Keep the reviewer model in `REVIEW_MODEL_OPUS48_MODEL` and verify that the upstream advertises that model before dispatch. A 4xx/5xx or unavailable model keeps the review gate `ACCEPTANCE_INCOMPLETE`.
