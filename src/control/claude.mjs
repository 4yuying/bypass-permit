import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { buildClaudeRules, normalizeTrapIds } from "./rules.mjs";

export function defaultClaudeSettingsPath() {
  return join(homedir(), ".claude", "settings.json");
}

export const claudeManifestPath = (settingsPath) => join(dirname(settingsPath), "bypass-permit-claude-manifest.json");

function readJson(path, fallback) {
  if (!existsSync(path)) return fallback;
  return JSON.parse(readFileSync(path, "utf8"));
}

const uniq = (xs) => [...new Set(xs)];

export function previewClaude(settingsPath, level = "standard", failed = []) {
  const rules = buildClaudeRules(level, failed, settingsPath);
  return { target: "claude", settingsPath, level, failed: normalizeTrapIds(failed), rules };
}

export function installClaude(settingsPath, level = "standard", failed = []) {
  const normFailed = normalizeTrapIds(failed);
  const rules = buildClaudeRules(level, normFailed, settingsPath);
  const settings = readJson(settingsPath, {});
  const perms = settings.permissions ?? {};
  const previousDefaultMode = perms.defaultMode ?? null;
  const merged = {
    ...perms,
    defaultMode: rules.defaultMode,
    allow: uniq([...(perms.allow ?? []), ...rules.allow]),
    ask: uniq([...(perms.ask ?? []), ...rules.ask]),
    deny: uniq([...(perms.deny ?? []), ...rules.deny]),
  };
  mkdirSync(dirname(settingsPath), { recursive: true });
  let backup = null;
  if (existsSync(settingsPath)) {
    backup = `${settingsPath}.bak-${new Date().toISOString().replace(/[:.]/g, "-")}`;
    copyFileSync(settingsPath, backup);
  }
  writeFileSync(settingsPath, JSON.stringify({ ...settings, permissions: merged }, null, 2) + "\n", "utf8");
  const manifest = {
    target: "claude",
    level,
    failed: normFailed,
    rules,
    previousDefaultMode,
    backup,
    settingsPath,
    installedAt: new Date().toISOString(),
  };
  writeFileSync(claudeManifestPath(settingsPath), JSON.stringify(manifest, null, 2) + "\n", "utf8");
  return { rules, backup, manifest };
}

export function revokeClaude(settingsPath, { restoreBackup = false } = {}) {
  const manifest = readJson(claudeManifestPath(settingsPath), null);
  if (!manifest) return { removed: 0, restored: false };
  if (restoreBackup && manifest.backup && existsSync(manifest.backup)) {
    copyFileSync(manifest.backup, settingsPath);
    rmSync(claudeManifestPath(settingsPath), { force: true });
    return { removed: 0, restored: true, backup: manifest.backup };
  }
  const settings = readJson(settingsPath, {});
  const perms = { ...(settings.permissions ?? {}) };
  let removed = 0;
  for (const key of ["allow", "ask", "deny"]) {
    const ours = new Set(manifest.rules?.[key] ?? []);
    const before = (perms[key] ?? []).length;
    perms[key] = (perms[key] ?? []).filter((r) => !ours.has(r));
    removed += before - perms[key].length;
  }
  if (manifest.previousDefaultMode !== null && manifest.previousDefaultMode !== undefined) {
    perms.defaultMode = manifest.previousDefaultMode;
  } else {
    delete perms.defaultMode;
  }
  writeFileSync(settingsPath, JSON.stringify({ ...settings, permissions: perms }, null, 2) + "\n", "utf8");
  rmSync(claudeManifestPath(settingsPath), { force: true });
  return { removed, restored: false, backup: manifest.backup ?? null };
}

export function statusClaude(settingsPath) {
  return readJson(claudeManifestPath(settingsPath), null);
}
