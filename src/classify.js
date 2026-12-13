// CI Failure Classifier
// LLM call -> structured JSON -> schema-validated output, with one retry on
// invalid output and a loud failure instead of a guessed label.
// The model sits behind a single `complete(prompt)` seam: swapping the mock
// client for a real LLM call changes nothing else in the pipeline.

export const LABELS = ["regression", "broken-test", "flake", "infra"];

/** Validate the model's structured output. Throws with a readable reason. */
export function validateResult(raw) {
  if (raw === null || typeof raw !== "object") {
    throw new Error("model output is not an object");
  }
  const { label, confidence, reason } = raw;
  if (!LABELS.includes(label)) {
    throw new Error(`label must be one of ${LABELS.join(", ")}; got ${JSON.stringify(label)}`);
  }
  if (typeof confidence !== "number" || confidence < 0 || confidence > 1) {
    throw new Error(`confidence must be a number in [0, 1]; got ${JSON.stringify(confidence)}`);
  }
  if (typeof reason !== "string" || reason.trim() === "") {
    throw new Error("reason must be a non-empty string");
  }
  return { label, confidence, reason: reason.trim() };
}

/** Parse model text as JSON, tolerating a ```json fence. */
export function parseModelText(text) {
  const cleaned = String(text).trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  try {
    return JSON.parse(cleaned);
  } catch {
    throw new Error(`model did not return valid JSON: ${cleaned.slice(0, 120)}`);
  }
}

/**
 * Classify one CI failure log.
 * `client` is any object with `complete(prompt) -> Promise<string>`.
 * Retries once on invalid output, then fails loudly — never guesses a label.
 */
export async function classifyFailure(log, client, { retries = 1 } = {}) {
  if (typeof log !== "string" || log.trim() === "") {
    throw new Error("log must be a non-empty string");
  }
  const prompt = [
    "Classify this CI test failure.",
    `Reply with JSON only: {"label": one of ${LABELS.join("|")}, "confidence": 0..1, "reason": "one sentence"}`,
    "",
    log.slice(0, 4000),
  ].join("\n");

  let lastError;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const text = await client.complete(prompt);
      return validateResult(parseModelText(text));
    } catch (err) {
      lastError = err;
    }
  }
  throw new Error(`classification failed after ${retries + 1} attempts: ${lastError.message}`);
}

/** Deterministic stand-in so the whole pipeline runs before any API key exists. */
export const mockClient = {
  async complete(prompt) {
    const log = prompt.toLowerCase();
    if (log.includes("timeout") || log.includes("etimedout") || log.includes("econnrefused")) {
      return JSON.stringify({ label: "infra", confidence: 0.8, reason: "Network/timeout signature, not an assertion failure." });
    }
    if (log.includes("intermittent") || log.includes("passed on retry")) {
      return JSON.stringify({ label: "flake", confidence: 0.75, reason: "Passes on retry with no code change." });
    }
    return JSON.stringify({ label: "regression", confidence: 0.6, reason: "Consistent assertion failure; default pending real model." });
  },
};
