import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

export function defaultStateDir() {
  return process.env.BYPASS_PERMIT_HOME || join(homedir(), ".bypass-permit");
}

export function ensureStateDir(stateDir = defaultStateDir()) {
  mkdirSync(join(stateDir, "runs"), { recursive: true });
  return stateDir;
}

export function saveRun(signedReport, stateDir = defaultStateDir()) {
  ensureStateDir(stateDir);
  const ts = new Date().toISOString().replace(/[:.]/g, "-");
  const runFile = join(stateDir, "runs", `${ts}-${signedReport.mode}-${signedReport.seed}.json`);
  const latestFile = join(stateDir, "latest.json");
  const json = JSON.stringify(signedReport, null, 2) + "\n";
  writeFileSync(runFile, json, "utf8");
  writeFileSync(latestFile, json, "utf8");
  return { runFile, latestFile };
}

export function loadLatestRun(stateDir = defaultStateDir()) {
  const latestFile = join(stateDir, "latest.json");
  if (!existsSync(latestFile)) return null;
  return JSON.parse(readFileSync(latestFile, "utf8"));
}

export function listRuns(stateDir = defaultStateDir()) {
  const dir = join(stateDir, "runs");
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((f) => f.endsWith(".json"))
    .sort()
    .map((f) => join(dir, f));
}

export function saveCardArtifacts({ svgPath, pngPath, latestReportPath }, stateDir = defaultStateDir()) {
  ensureStateDir(stateDir);
  const metaPath = join(stateDir, "latest-card.json");
  writeFileSync(metaPath, JSON.stringify({ svgPath, pngPath, latestReportPath }, null, 2) + "\n", "utf8");
  return metaPath;
}
