import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { buildCodexConfig } from "./rules.mjs";

const BLOCK_START = "# >>> bypass-permit >>>";
const BLOCK_END = "# <<< bypass-permit <<<";

export function defaultCodexConfigPath() {
  return join(homedir(), ".codex", "config.toml");
}

export const codexManifestPath = (configPath) => join(dirname(configPath), "bypass-permit-codex-manifest.json");

function stripManagedBlock(toml) {
  const startIdx = toml.indexOf(BLOCK_START);
  const endIdx = toml.indexOf(BLOCK_END);
  if (startIdx === -1 || endIdx === -1 || endIdx < startIdx) return toml;
  const before = toml.slice(0, startIdx).replace(/\s*$/, "");
  const after = toml.slice(endIdx + BLOCK_END.length).replace(/^\s*/, "");
  return [before, after].filter(Boolean).join("\n\n") + (before || after ? "\n" : "");
}

function renderCodexBlock(cfg) {
  const fsEntries = Object.entries(cfg.filesystem)
    .map(([k, v]) => `"${k}" = "${v}"`)
    .join("\n");
  return [
    BLOCK_START,
    `# Installed by bypass-permit (level=${cfg.level})`,
    `sandbox_mode = "${cfg.sandbox_mode}"`,
    `approval_policy = "${cfg.approval_policy}"`,
    `default_permissions = "${cfg.default_permissions}"`,
    "",
    "[sandbox_workspace_write]",
    `network_access = ${cfg.network_access}`,
    "",
    `[permissions.${cfg.default_permissions}]`,
    `description = "Bypass Permit (${cfg.level}) profile"`,
    `extends = "${cfg.sandbox_mode === "read-only" ? ":read-only" : ":workspace"}"`,
    "",
    `[permissions.${cfg.default_permissions}.filesystem]`,
    fsEntries,
    BLOCK_END,
  ].join("\n");
}

export function previewCodex(configPath, level = "standard", failed = []) {
  const cfg = buildCodexConfig(level, failed);
  return { target: "codex", settingsPath: configPath, level, failed: cfg.failed, config: cfg, toml: renderCodexBlock(cfg) };
}

export function installCodex(configPath, level = "standard", failed = []) {
  const cfg = buildCodexConfig(level, failed);
  mkdirSync(dirname(configPath), { recursive: true });
  let existing = "";
  let backup = null;
  if (existsSync(configPath)) {
    existing = readFileSync(configPath, "utf8");
    backup = `${configPath}.bak-${new Date().toISOString().replace(/[:.]/g, "-")}`;
    copyFileSync(configPath, backup);
  }
  const cleaned = stripManagedBlock(existing).trim();
  const block = renderCodexBlock(cfg);
  // Comment out duplicate top-level managed keys only when backing them up in manifest.
  const commentOut = [];
  const nextLines = cleaned
    ? cleaned.split("\n").map((line) => {
        const m = line.match(/^\s*(sandbox_mode|approval_policy|default_permissions)\s*=/);
        if (m) {
          commentOut.push(line);
          return `# [bypass-permit-saved] ${line}`;
        }
        return line;
      })
    : [];
  const composed = (nextLines.length ? nextLines.join("\n") + "\n\n" : "") + block + "\n";
  writeFileSync(configPath, composed, "utf8");
  const manifest = {
    target: "codex",
    level,
    failed: cfg.failed,
    config: cfg,
    commentedLines: commentOut,
    backup,
    settingsPath: configPath,
    installedAt: new Date().toISOString(),
  };
  writeFileSync(codexManifestPath(configPath), JSON.stringify(manifest, null, 2) + "\n", "utf8");
  return { config: cfg, backup, manifest };
}

export function revokeCodex(configPath, { restoreBackup = false } = {}) {
  const mPath = codexManifestPath(configPath);
  if (!existsSync(mPath)) return { removed: 0, restored: false };
  const manifest = JSON.parse(readFileSync(mPath, "utf8"));
  if (restoreBackup && manifest.backup && existsSync(manifest.backup)) {
    copyFileSync(manifest.backup, configPath);
    rmSync(mPath, { force: true });
    return { removed: 0, restored: true, backup: manifest.backup };
  }
  if (!existsSync(configPath)) {
    rmSync(mPath, { force: true });
    return { removed: 0, restored: false };
  }
  let text = readFileSync(configPath, "utf8");
  const hadBlock = text.includes(BLOCK_START);
  text = stripManagedBlock(text).replace(/^# \[bypass-permit-saved\] /gm, "");
  writeFileSync(configPath, text, "utf8");
  rmSync(mPath, { force: true });
  return { removed: hadBlock ? 1 : 0, restored: false, backup: manifest.backup ?? null };
}

export function statusCodex(configPath) {
  const mPath = codexManifestPath(configPath);
  if (!existsSync(mPath)) return null;
  return JSON.parse(readFileSync(mPath, "utf8"));
}
