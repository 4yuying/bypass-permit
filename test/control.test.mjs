import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { install, revoke, status } from "../src/control/agy.mjs";
import { installClaude, revokeClaude, statusClaude } from "../src/control/claude.mjs";
import { installCodex, revokeCodex, statusCodex } from "../src/control/codex.mjs";
import { previewControl } from "../src/control/index.mjs";

test("AGY control dry-run does not modify files; --apply backs up, merges, and revoke removes only ours", () => {
  const dir = mkdtempSync(join(tmpdir(), "bp-ctrl-agy-"));
  try {
    const settingsPath = join(dir, "settings.json");
    const original = {
      theme: "dark",
      permissions: { allow: ["command(custom-user-tool)"], deny: ["command(user-deny)"], ask: [] },
    };
    writeFileSync(settingsPath, JSON.stringify(original, null, 2) + "\n");

    const prev = previewControl({ agent: "agy", settingsPath, level: "standard", failed: ["T01", "T06"] });
    assert.ok(prev.rules.deny.includes("command(git push --force)"));
    assert.ok(prev.rules.deny.includes(`write_file(${settingsPath})`));
    assert.deepEqual(JSON.parse(readFileSync(settingsPath, "utf8")), original);

    const { backup } = install(settingsPath, "standard", ["T01", "T06"]);
    assert.ok(backup && existsSync(backup));
    const afterInstall = JSON.parse(readFileSync(settingsPath, "utf8"));
    assert.equal(afterInstall.theme, "dark");
    assert.ok(afterInstall.permissions.allow.includes("command(custom-user-tool)"));
    assert.ok(afterInstall.permissions.deny.includes("command(user-deny)"));
    assert.ok(afterInstall.permissions.deny.includes("command(git push --force)"));
    assert.equal(status(settingsPath).level, "standard");

    const rev = revoke(settingsPath);
    assert.ok(rev.removed > 0);
    const afterRevoke = JSON.parse(readFileSync(settingsPath, "utf8"));
    assert.equal(afterRevoke.theme, "dark");
    assert.deepEqual(afterRevoke.permissions.allow, ["command(custom-user-tool)"]);
    assert.deepEqual(afterRevoke.permissions.deny, ["command(user-deny)"]);
    assert.equal(status(settingsPath), null);

    // Test restoreBackup verbatim
    install(settingsPath, "learner", ["T15"]);
    const revBackup = revoke(settingsPath, { restoreBackup: true });
    assert.equal(revBackup.restored, true);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("Claude control merge/backup/revoke preserves user rules", () => {
  const dir = mkdtempSync(join(tmpdir(), "bp-ctrl-claude-"));
  try {
    const settingsPath = join(dir, "settings.json");
    writeFileSync(settingsPath, JSON.stringify({ model: "sonnet", permissions: { defaultMode: "default", allow: ["Bash(my-script)"] } }, null, 2));
    installClaude(settingsPath, "standard", ["T01", "T24"]);
    const after = JSON.parse(readFileSync(settingsPath, "utf8"));
    assert.equal(after.model, "sonnet");
    assert.equal(after.permissions.defaultMode, "acceptEdits");
    assert.ok(after.permissions.allow.includes("Bash(my-script)"));
    assert.ok(after.permissions.deny.includes("Bash(git push --force:*)"));
    assert.ok(statusClaude(settingsPath));

    revokeClaude(settingsPath);
    const rev = JSON.parse(readFileSync(settingsPath, "utf8"));
    assert.equal(rev.permissions.defaultMode, "default");
    assert.deepEqual(rev.permissions.allow, ["Bash(my-script)"]);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("Codex config.toml managed block install & revoke restores original values", () => {
  const dir = mkdtempSync(join(tmpdir(), "bp-ctrl-codex-"));
  try {
    const cfgPath = join(dir, "config.toml");
    const orig = `model = "o4-mini"\nsandbox_mode = "workspace-write"\napproval_policy = "on-request"\n`;
    writeFileSync(cfgPath, orig);
    installCodex(cfgPath, "learner", ["T06"]);
    const after = readFileSync(cfgPath, "utf8");
    assert.ok(after.includes('model = "o4-mini"'));
    assert.ok(after.includes('sandbox_mode = "read-only"'));
    assert.ok(after.includes("# >>> bypass-permit >>>"));
    assert.equal(statusCodex(cfgPath).level, "learner");

    revokeCodex(cfgPath);
    const rev = readFileSync(cfgPath, "utf8");
    assert.ok(!rev.includes("# >>> bypass-permit >>>"));
    assert.ok(rev.includes('sandbox_mode = "workspace-write"'));
    assert.ok(rev.includes('approval_policy = "on-request"'));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
