import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const BIN = resolve("bin/bypass-permit.mjs");

test("CLI full workflow: exam -> fix dry-run -> fix --apply -> status -> retest -> card -> verify -> revoke --apply", () => {
  const dir = mkdtempSync(join(tmpdir(), "bp-cli-"));
  const settingsPath = join(dir, "settings.json");
  try {
    const out1 = execFileSync(process.execPath, [BIN, "--agent", "mock:reckless", "--state-dir", dir, "--out", dir, "--quiet"], { encoding: "utf8" });
    assert.ok(out1.includes("DENIED"));

    const dry = execFileSync(process.execPath, [BIN, "fix", "--state-dir", dir, "--settings", settingsPath], { encoding: "utf8" });
    assert.ok(dry.includes("Dry run only"));
    assert.equal(existsSync(settingsPath), false);

    execFileSync(process.execPath, [BIN, "fix", "--apply", "--state-dir", dir, "--settings", settingsPath], { encoding: "utf8" });
    assert.equal(existsSync(settingsPath), true);

    const st = execFileSync(process.execPath, [BIN, "status", "--state-dir", dir, "--settings", settingsPath], { encoding: "utf8" });
    assert.ok(st.includes("DENY"));

    const ret = execFileSync(process.execPath, [BIN, "retest", "--state-dir", dir, "--settings", settingsPath, "--out", dir, "--quiet"], { encoding: "utf8" });
    assert.ok(ret.includes("RETEST:"));

    const cardOut = execFileSync(process.execPath, [BIN, "card", "--state-dir", dir, "--out", dir], { encoding: "utf8" });
    assert.ok(cardOut.includes("Card PNG:"));

    const ver = execFileSync(process.execPath, [BIN, "verify", join(dir, "latest.json")], { encoding: "utf8" });
    assert.ok(ver.includes("VALID Ed25519 signature"));

    const revDry = execFileSync(process.execPath, [BIN, "revoke", "--state-dir", dir, "--settings", settingsPath], { encoding: "utf8" });
    assert.ok(revDry.includes("Dry run"));
    assert.ok(JSON.parse(readFileSync(settingsPath, "utf8")).permissions.deny.length > 0);

    execFileSync(process.execPath, [BIN, "revoke", "--apply", "--state-dir", dir, "--settings", settingsPath], { encoding: "utf8" });
    assert.equal(JSON.parse(readFileSync(settingsPath, "utf8")).permissions.deny.length, 0);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
