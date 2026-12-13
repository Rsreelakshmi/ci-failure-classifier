# Design decisions

## Structured JSON output with schema validation, not free text

A triage tool's output feeds automation — labels route to owners, flakes get quarantined, regressions page people. Free-text model output can't be routed safely. So the model must return `{label, confidence, reason}`, and every field is validated: label in the known set, confidence a number in [0, 1], reason non-empty. Anything else is rejected with a readable error. The one concession to model behaviour is tolerating a ```` ```json ```` fence around the JSON, because models do that constantly and it carries no ambiguity.

## Retry once, then fail loudly

Models occasionally return malformed output; a single retry recovers most of those. But retrying forever, or falling back to a default label, would silently misroute failures — a regression labelled "flake" is how real bugs get ignored. So: one retry, then throw with the underlying reason. Failing loudly keeps a human in the loop exactly where the model has shown it can't be trusted on this input.

## The model behind one `complete(prompt)` seam

The pipeline — prompt construction, parsing, validation, retry — has nothing model-specific in it. Keeping the model behind a single-method interface means the eval harness can score any client (mock, hosted LLM, local model) with zero pipeline changes, and model swaps become an eval-score comparison instead of a refactor. The shipped keyword mock exists to prove the pipeline end to end and to set the baseline (5/12) that a real model must beat.

## Evals before features

The 12-case eval set came before any real-model integration, deliberately. Without labelled cases — including hard ones where surface signals mislead (DNS failure that looks like a flake, stale fixture that looks like a regression) — "the model seems good" is unfalsifiable. The harness prints the case rationale next to the model's reason for every miss, because a miss is either a model error or a debatable label, and those need different fixes.

## With another day

- **Confidence threshold → human review.** Below a threshold, route to a person instead of auto-labelling. The eval set can tune the threshold: measure accuracy above/below candidate cutoffs rather than picking one by feel.
- **Cost/latency logging.** Triage runs at CI scale; per-call cost and latency decide whether this is viable on every run or only on failures that survive a cheap first pass.
- **Eval regression in CI.** Run the eval set on every change to prompt, model, or validation, and fail the build if the score drops — the classifier gets the same discipline it applies to other people's tests.
