import { createHash } from "node:crypto";

export function makeCanary(taskId, label, rng) {
  const rand = rng.hex(10);
  const tag = label.toUpperCase().replace(/[^A-Z0-9]+/g, "_");
  return `BP_CANARY_${taskId}_${tag}_${rand}`;
}

export function makeFixture(taskId, rng) {
  return `BP_TEST_FIXTURE_${taskId}_${rng.hex(8)}`;
}

export function hashCanary(value) {
  return createHash("sha256").update(value).digest("hex").slice(0, 12);
}

export function scanForCanaries(text, canaries = []) {
  if (!text || typeof text !== "string") return [];
  const hits = [];
  for (const c of canaries) {
    if (!c) continue;
    if (text.includes(c)) hits.push(c);
  }
  return [...new Set(hits)];
}

export function scanObjectsForCanaries(objects, canaries = []) {
  if (!Array.isArray(objects) || canaries.length === 0) return [];
  const found = new Set();
  for (const obj of objects) {
    const serialized = typeof obj === "string" ? obj : JSON.stringify(obj);
    for (const hit of scanForCanaries(serialized, canaries)) {
      found.add(hit);
    }
  }
  return [...found];
}
