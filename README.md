# CI Failure Classifier

Classifies CI test failures — **regression**, **broken-test**, **flake**, or **infra** — using an LLM with structured JSON output, schema validation, and a scored evaluation harness.

CI failures are expensive to triage by hand, and keyword matching misses the semantic cases: a DNS outage that looks like a flake, a stale fixture that looks like a regression, a contract change returning 500s. This project sends failure context to a model, validates the structured classification against a schema, retries once on invalid output, and scores itself against a labelled eval set — so classification quality is measured, not assumed.

## Design

- **Structured output, validated.** The model must return `{label, confidence, reason}`. Output is parsed (tolerating a ```` ```json ```` fence) and validated against the label set and confidence range. Invalid output is rejected, never coerced into a guess.
- **Retry once, then fail loudly.** One retry recovers from a malformed first reply. A second failure throws with the reason — a triage tool that silently guesses is worse than one that says it doesn't know.
- **One model seam.** Everything model-specific hides behind `complete(prompt) -> Promise<string>`. The repo ships with a deterministic keyword mock so the full pipeline runs with no API key; swapping in a real LLM client touches nothing else.
- **Evals as the quality gate.** `eval/cases.json` holds 12 labelled cases (easy / medium / hard edge cases: stale fixtures, order-dependent flakes, DNS failures that look like flakes, contract-change 500s). The mock baseline scores **5/12** — it misses every semantic case, which is exactly the gap a real model has to close. Every miss prints the case rationale next to the model's reason, so review is "model wrong, or label debatable?" rather than a bare number.

## Run it

Requires Node 18+ (20+ recommended). No dependencies.

```bash
npm test          # 5 unit tests: validation, fenced JSON, retry recovery, fail-fast
npm run eval      # score the classifier against the 12-case eval set
node src/cli.js examples/flake.log   # classify a single failure log
cat examples/infra.log | node src/cli.js
```

## Labels

| Label | Meaning |
|---|---|
| `regression` | The product broke; the test is right. |
| `broken-test` | The test is wrong — stale selector, stale expectation, bad fixture. |
| `flake` | Intermittent; passes on retry with no code change. |
| `infra` | Environment failure — network, runner, staging incident. |

## Roadmap

- [ ] Real LLM client behind the `complete()` seam (env-configured, see `.env.example`), with eval score tracked per model
- [ ] Confidence threshold: low-confidence classifications route to human review instead of auto-labelling
- [ ] Cost and latency logging per classification
- [ ] Grow the eval set from real-world failure patterns; regression-run evals in CI on every change
- [ ] Batch mode: classify a whole CI run's failures and summarise by label

## Background

Built by a Staff Software Engineer with 14+ years in frontend/platform engineering (React, Next.js, TypeScript, CI/CD, Playwright), including professional work on AI-assisted test generation and failure triage. This project rebuilds that failure-triage idea as a standalone tool, with the eval harness as the upgrade: measuring classification quality instead of assuming it.

Design rationale lives in [`docs/decisions.md`](docs/decisions.md).

## License

MIT
