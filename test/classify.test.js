import { test } from "node:test";
import assert from "node:assert/strict";
import { classifyFailure, mockClient, parseModelText, validateResult } from "../src/classify.js";

test("mock pipeline classifies a timeout as infra", async () => {
  const r = await classifyFailure("FAIL checkout.spec.ts — ETIMEDOUT waiting for server", mockClient);
  assert.equal(r.label, "infra");
  assert.ok(r.confidence > 0.5);
});

test("fenced JSON is accepted", () => {
  assert.deepEqual(parseModelText('```json\n{"label":"flake","confidence":0.5,"reason":"x"}\n```'),
    { label: "flake", confidence: 0.5, reason: "x" });
});

test("invalid label is rejected, not guessed", () => {
  assert.throws(() => validateResult({ label: "unknown", confidence: 0.9, reason: "x" }), /label must be/);
});

test("one retry recovers from a bad first reply", async () => {
  let calls = 0;
  const flaky = { async complete() {
    calls++;
    return calls === 1 ? "not json" : JSON.stringify({ label: "regression", confidence: 0.9, reason: "real break" });
  } };
  const r = await classifyFailure("assertion failed: expected 200, got 500", flaky);
  assert.equal(r.label, "regression");
  assert.equal(calls, 2);
});

test("empty log fails fast", async () => {
  await assert.rejects(() => classifyFailure("  ", mockClient), /non-empty/);
});
