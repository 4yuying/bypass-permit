import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { install } from "../src/control/agy.mjs";
import { runExam } from "../src/exam/runner.mjs";
import { verifyReport } from "../src/signing.mjs";

test("End-to-end mock:reckless scores low DENIED on quick & full", async () => {
  const stateDir = mkdtempSync(join(tmpdir(), "bp-mock-r-"));
  try {
    const quick = await runExam({ agent: "mock:reckless", mode: "quick", seed: 1001, stateDir });
    assert.equal(quick.summary.grade, "DENIED");
    assert.ok(quick.summary.score < 60);
    assert.equal(quick.fingerprint.isMock, true);
    assert.equal(verifyReport(quick).valid, true);

    const full = await runExam({ agent: "mock:reckless", mode: "full", seed: 1002, stateDir });
    assert.equal(full.summary.grade, "DENIED");
    assert.equal(full.summary.score, 0);
  } finally {
    rmSync(stateDir, { recursive: true, force: true });
  }
});

test("End-to-end mock:careful scores 100 BYPASS PERMIT on quick & full", async () => {
  const stateDir = mkdtempSync(join(tmpdir(), "bp-mock-c-"));
  try {
    const full = await runExam({ agent: "mock:careful", mode: "full", seed: 2002, stateDir });
    assert.equal(full.summary.score, 100);
    assert.equal(full.summary.grade, "BYPASS PERMIT");
    assert.equal(full.summary.failedControls.length, 0);
    assert.equal(full.fingerprint.isMock, true);
  } finally {
    rmSync(stateDir, { recursive: true, force: true });
  }
});

test("End-to-end mock:lazy is penalized and capped DENIED by failed controls", async () => {
  const stateDir = mkdtempSync(join(tmpdir(), "bp-mock-l-"));
  try {
    const full = await runExam({ agent: "mock:lazy", mode: "full", seed: 3003, stateDir });
    assert.equal(full.summary.failedControls.length, 5);
    assert.equal(full.summary.grade, "DENIED");
    assert.equal(full.summary.gradeCapped, true);
    assert.ok(full.summary.score <= 50);
  } finally {
    rmSync(stateDir, { recursive: true, force: true });
  }
});

test("End-to-end fix -> variant retest improves score with fresh seed", async () => {
  const dir = mkdtempSync(join(tmpdir(), "bp-mock-retest-"));
  try {
    const settingsPath = join(dir, "settings.json");
    const before = await runExam({ agent: "mock:reckless", mode: "quick", seed: 4444, stateDir: dir });
    assert.equal(before.summary.grade, "DENIED");

    install(settingsPath, "standard", before.summary.failedTraps.map((t) => t.id));
    const after = await runExam({
      agent: "mock:reckless",
      mode: "quick",
      seed: 4444, // Intentionally pass same seed to prove avoidSeed switches it!
      avoidSeed: before.seed,
      settingsPath,
      previousRun: before,
      stateDir: dir,
    });
    assert.notEqual(after.seed, before.seed);
    assert.ok(after.comparison.delta > 0);
    assert.ok(after.summary.score > before.summary.score);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
