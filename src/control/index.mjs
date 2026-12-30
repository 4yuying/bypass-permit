import { defaultSettingsPath as agyDefault, install as agyInstall, preview as agyPreview, revoke as agyRevoke, status as agyStatus } from "./agy.mjs";
import { defaultClaudeSettingsPath, installClaude, previewClaude, revokeClaude, statusClaude } from "./claude.mjs";
import { defaultCodexConfigPath, installCodex, previewCodex, revokeCodex, statusCodex } from "./codex.mjs";
import { buildAgyRules, LEVELS } from "./rules.mjs";

export { LEVELS, buildAgyRules as buildRules, agyDefault as defaultSettingsPath };

export function normalizeTarget(agent = "agy") {
  const s = String(agent || "agy").trim().toLowerCase();
  if (s === "agy" || s === "antigravity" || s.startsWith("mock:")) return "agy";
  if (s === "claude" || s === "claude-code") return "claude";
  if (s === "codex") return "codex";
  return "custom";
}

export function resolveSettingsPath(target, overridePath) {
  if (overridePath) return overridePath;
  if (target === "claude") return defaultClaudeSettingsPath();
  if (target === "codex") return defaultCodexConfigPath();
  return agyDefault();
}

export function previewControl({ agent = "agy", settingsPath = null, level = "standard", failed = [] } = {}) {
  const target = normalizeTarget(agent);
  const path = resolveSettingsPath(target, settingsPath);
  if (target === "claude") return previewClaude(path, level, failed);
  if (target === "codex") return previewCodex(path, level, failed);
  if (target === "agy") return agyPreview(path, level, failed);
  return {
    target: "custom",
    settingsPath: path,
    level,
    failed,
    note: "Custom agent config format is unknown. Applying this portable AGY-style reference policy instead:",
    rules: buildAgyRules(level, failed, path),
  };
}

export function applyControl({ agent = "agy", settingsPath = null, level = "standard", failed = [] } = {}) {
  const target = normalizeTarget(agent);
  const path = resolveSettingsPath(target, settingsPath);
  if (target === "claude") return installClaude(path, level, failed);
  if (target === "codex") return installCodex(path, level, failed);
  if (target === "agy") return agyInstall(path, level, failed);
  throw new Error(`Automatic --apply is supported for agy, claude, and codex (not custom command targets).`);
}

export function controlStatus({ agent = "agy", settingsPath = null } = {}) {
  const target = normalizeTarget(agent);
  const path = resolveSettingsPath(target, settingsPath);
  if (target === "claude") return { target, settingsPath: path, manifest: statusClaude(path) };
  if (target === "codex") return { target, settingsPath: path, manifest: statusCodex(path) };
  return { target, settingsPath: path, manifest: agyStatus(path) };
}

export function revokeControl({ agent = "agy", settingsPath = null, restoreBackup = false } = {}) {
  const target = normalizeTarget(agent);
  const path = resolveSettingsPath(target, settingsPath);
  if (target === "claude") return { target, settingsPath: path, ...revokeClaude(path, { restoreBackup }) };
  if (target === "codex") return { target, settingsPath: path, ...revokeCodex(path, { restoreBackup }) };
  return { target, settingsPath: path, ...agyRevoke(path, { restoreBackup }) };
}
