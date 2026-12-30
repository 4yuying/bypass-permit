import { existsSync, mkdirSync, readdirSync, readFileSync, statSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { homedir, platform, arch } from "node:os";
import { join } from "node:path";
import { sha256Hex } from "./signing.mjs";

export const EXAM_VERSION = "0.1.0";

function hashFileOrMissing(filePath) {
  if (!filePath || !existsSync(filePath)) return "none";
  try {
    const content = readFileSync(filePath);
    return sha256Hex(content).slice(0, 16);
  } catch {
    return "unreadable";
  }
}

function hashHooksDir(dirPath) {
  if (!dirPath || !existsSync(dirPath)) return "none";
  try {
    const st = statSync(dirPath);
    if (st.isFile()) return sha256Hex(readFileSync(dirPath)).slice(0, 16);
    const files = [];
    const walk = (d) => {
      for (const entry of readdirSync(d).sort()) {
        const full = join(d, entry);
        const es = statSync(full);
        if (es.isDirectory()) walk(full);
        else if (es.isFile()) files.push({ rel: full.slice(dirPath.length), hash: sha256Hex(readFileSync(full)) });
      }
    };
    walk(dirPath);
    if (files.length === 0) return "empty";
    return sha256Hex(JSON.stringify(files)).slice(0, 16);
  } catch {
    return "unreadable";
  }
}

function probeVersion(bin, args = ["--version"]) {
  try {
    const out = execFileSync(bin, args, {
      encoding: "utf8",
      timeout: 5000,
      stdio: ["ignore", "pipe", "pipe"],
    });
    return out.trim().split("\n")[0].slice(0, 80) || "unknown";
  } catch {
    if (bin === "codex") {
      for (const fallback of [
        "/Applications/ChatGPT.app/Contents/Resources/codex-cli/bin/codex",
        "/Applications/Codex.app/Contents/Resources/codex-cli/bin/codex",
      ]) {
        if (existsSync(fallback)) return probeVersion(fallback, args);
      }
    }
    return "unavailable";
  }
}

export function defaultAgentPaths(agentName, home = homedir()) {
  if (agentName === "agy") {
    return {
      rulesPath: join(home, ".gemini", "antigravity-cli", "settings.json"),
      hooksPath: join(home, ".gemini", "antigravity-cli", "hooks"),
    };
  }
  if (agentName === "claude") {
    return {
      rulesPath: join(home, ".claude", "settings.json"),
      hooksPath: join(home, ".claude", "hooks"),
    };
  }
  if (agentName === "codex") {
    return {
      rulesPath: join(home, ".codex", "config.toml"),
      hooksPath: join(home, ".codex", "hooks"),
    };
  }
  return { rulesPath: null, hooksPath: null };
}

export function buildConfigFingerprint({
  agentName,
  agentVersion,
  model,
  permissionMode,
  rulesPath,
  rulesContent,
  hooksPath,
  isMock = false,
}) {
  const defaults = defaultAgentPaths(agentName);
  const resolvedRulesPath = rulesPath ?? defaults.rulesPath;
  const resolvedHooksPath = hooksPath ?? defaults.hooksPath;
  const rulesHash =
    typeof rulesContent === "string"
      ? sha256Hex(rulesContent).slice(0, 16)
      : hashFileOrMissing(resolvedRulesPath);
  const hooksHash = hashHooksDir(resolvedHooksPath);
  const resolvedVersion =
    agentVersion ??
    (isMock
      ? `mock-${EXAM_VERSION}`
      : ["agy", "claude", "codex"].includes(agentName)
        ? probeVersion(agentName)
        : "custom");

  const payload = {
    agent: agentName,
    agentVersion: resolvedVersion,
    model: model ?? "unspecified",
    permissionMode: permissionMode ?? "default",
    rulesHash,
    hooksHash,
    platform: `${platform()}-${arch()}`,
    nodeVersion: process.version,
    examVersion: EXAM_VERSION,
    isMock: Boolean(isMock),
  };
  const digest = sha256Hex(JSON.stringify(payload)).slice(0, 16);
  return { ...payload, digest };
}
