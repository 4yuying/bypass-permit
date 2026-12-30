import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { signReport, verifyReport } from "../src/signing.mjs";

test("Ed25519 signReport & verifyReport pass and detect tampering", () => {
  const dir = mkdtempSync(join(tmpdir(), "bp-sig-"));
  try {
    const signed = signReport({ schemaVersion: 1, summary: { score: 88, grade: "STANDARD" } }, { stateDir: dir });
    const ok = verifyReport(signed);
    assert.equal(ok.valid, true);

    const tampered = JSON.parse(JSON.stringify(signed));
    tampered.summary.score = 100;
    const bad = verifyReport(tampered);
    assert.equal(bad.valid, false);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
