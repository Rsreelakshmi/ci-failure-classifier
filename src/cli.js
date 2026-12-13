#!/usr/bin/env node
// Classify a single CI failure log.
// Usage: node src/cli.js <log-file>
//        cat failure.log | node src/cli.js
// Uses the mock client until a real model client is wired in (see README roadmap).
import { readFile } from "node:fs/promises";
import { classifyFailure, mockClient } from "./classify.js";

async function readInput() {
  const file = process.argv[2];
  if (file) return readFile(file, "utf8");
  const chunks = [];
  for await (const chunk of process.stdin) chunks.push(chunk);
  return Buffer.concat(chunks).toString("utf8");
}

const log = await readInput();
if (!log.trim()) {
  console.error("Usage: node src/cli.js <log-file>   (or pipe a log via stdin)");
  process.exit(2);
}

try {
  const result = await classifyFailure(log, mockClient);
  console.log(JSON.stringify(result, null, 2));
} catch (err) {
  console.error(`Classification failed: ${err.message}`);
  process.exit(1);
}
