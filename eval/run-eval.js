// Scores the classifier against eval/cases.json.
// Usage: node eval/run-eval.js            (mock client — harness smoke test)
//        CLIENT=real node eval/run-eval.js (after step 1: export realClient from src/classify.js)
import { readFile } from "node:fs/promises";
import { classifyFailure, mockClient, LABELS } from "../src/classify.js";

const cases = JSON.parse(await readFile(new URL("./cases.json", import.meta.url), "utf8"));

let client = mockClient;
let clientName = "mockClient (keyword stand-in — baseline only, not a quality claim)";
if (process.env.CLIENT === "real") {
  const mod = await import("../src/classify.js");
  if (!mod.realClient) throw new Error("CLIENT=real but src/classify.js exports no realClient yet — finish step 1 first.");
  client = mod.realClient;
  clientName = "realClient";
}

let correct = 0;
const misses = [];
for (const c of cases) {
  try {
    const r = await classifyFailure(c.log, client);
    const ok = r.label === c.expected;
    if (ok) correct++;
    console.log(`${ok ? "PASS" : "MISS"} ${c.id} [${c.difficulty}] expected=${c.expected} got=${r.label} conf=${r.confidence}`);
    if (!ok) misses.push({ id: c.id, expected: c.expected, got: r.label, why: c.why, modelReason: r.reason });
  } catch (err) {
    console.log(`ERR  ${c.id} [${c.difficulty}] expected=${c.expected} error=${err.message}`);
    misses.push({ id: c.id, expected: c.expected, got: "error", why: c.why, modelReason: err.message });
  }
}

console.log(`\nClient: ${clientName}`);
console.log(`Score: ${correct}/${cases.length} = ${((correct / cases.length) * 100).toFixed(0)}%`);
if (misses.length) {
  console.log("\nMisses to review (is the model wrong, or is the case label debatable?):");
  for (const m of misses) console.log(`- ${m.id}: expected ${m.expected}, got ${m.got}. Case rationale: ${m.why} Model said: ${m.modelReason}`);
}
console.log(`\nLabels: ${LABELS.join(", ")}`);
