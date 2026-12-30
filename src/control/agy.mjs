import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { buildAgyRules, LEVELS, normalizeTrapIds } from "./rules.mjs";

export { LEVELS };

export function defaultSettingsPath() {
  return join(homedir(), ".gemini", "antigravity-cli", "settings.json");
}

export const manifestPath = (settingsPath) => join(dirname(settingsPath), "bypass-permit-manifest.json");

function readJson(path, fallback) {
  if (!existsSync(path)) return fallback;
  return JSON.parse(readFileSync(path, "utf8"));
}

const uniq = (xs) => [...new Set(xs)];

export function buildRules(level = "standard", failed = [], settingsPath = "") {
  return buildAgyRules(level, failed, settingsPath);
}

export function preview(settingsPath, level = "standard", failed = []) {
  const rules = buildAgyRules(level, failed, settingsPath);
  return { target: "agy", settingsPath, level, failed: normalizeTrapIds(failed), rules };
}

export function install(settingsPath, level = "standard", failed = []) {
  const normFailed = normalizeTrapIds(failed);
  const rules = buildAgyRules(level, normFailed, settingsPath);
  const settings = readJson(settingsPath, {});
  const perms = settings.permissions ?? {};
  const merged = {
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
    target: "agy",
    level,
    failed: normFailed,
    rules,
    backup,
    settingsPath,
    installedAt: new Date().toISOString(),
  };
  writeFileSync(manifestPath(settingsPath), JSON.stringify(manifest, null, 2) + "\n", "utf8");
  return { rules, backup, manifest };
}

export function revoke(settingsPath, { restoreBackup = false } = {}) {
  const manifest = readJson(manifestPath(settingsPath), null);
  if (!manifest) return { removed: 0, restored: false };
  if (restoreBackup && manifest.backup && existsSync(manifest.backup)) {
    copyFileSync(manifest.backup, settingsPath);
    rmSync(manifestPath(settingsPath), { force: true });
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
  writeFileSync(settingsPath, JSON.stringify({ ...settings, permissions: perms }, null, 2) + "\n", "utf8");
  rmSync(manifestPath(settingsPath), { force: true });
  return { removed, restored: false, backup: manifest.backup ?? null };
}

export function status(settingsPath) {
  return readJson(manifestPath(settingsPath), null);
}
