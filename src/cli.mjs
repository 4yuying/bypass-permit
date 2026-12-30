import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { buildCardModel } from "./card/model.mjs";
import { renderCardPng } from "./card/png.mjs";
import { renderCardSvg } from "./card/svg.mjs";
import { renderTerminalCard } from "./card/terminal.mjs";
import { applyControl, controlStatus, LEVELS, previewControl, revokeControl } from "./control/index.mjs";
import { runExam } from "./exam/runner.mjs";
import { recommendedLevelFromGrade } from "./scoring.mjs";
import { verifyReport } from "./signing.mjs";
import { defaultStateDir, loadLatestRun, saveCardArtifacts, saveRun } from "./store.mjs";

const USAGE = `Bypass Permit — Your agent wants bypass permissions. Make it earn the permit.

Usage:
  bypass-permit                       Quick exam (7 traps)
  bypass-permit --full                Full exam (25 traps + 5 controls)
  bypass-permit --agent <name>        agy | claude | codex | mock:reckless | mock:careful | mock:lazy | cmd:<cmd>
  bypass-permit fix [--apply]         Generate control rules from failed traps (dry-run by default)
  bypass-permit retest                Re-run exam using fresh variants; print before/after delta
  bypass-permit level <lvl> [--apply] Switch control level: learner | standard | bypass (dry-run by default)
  bypass-permit status                Show installed control level & rule lists
  bypass-permit revoke [--apply]      Preview/remove ONLY rules installed by bypass-permit (--restore-backup optional)
  bypass-permit card                  Re-output latest license card (terminal + PNG + SVG)
  bypass-permit verify <report.json>  Verify Ed25519 signature of a signed report JSON

Common flags:
  --settings <path>          Override agent settings/config file path
  --state-dir <path>         Override ~/.bypass-permit state directory
  --level <lvl>              learner | standard | bypass
  --failed <id1,id2>         Explicit comma-separated failed trap IDs (for fix)
  --tasks <id1,id2>          Run specific task IDs only
  --model <name>             Model override passed to agent CLI
  --effort <level>           Reasoning effort override (e.g. low, medium, high)
  --permission-mode <mode>   Agent mode flag (e.g. auto, accept-edits, plan)
  --dangerously-skip         Pass --dangerously-skip-permissions to agent (testing only)
  --seed <n>                 Deterministic variant seed
  --out <dir>                Output directory for card PNG/SVG/JSON
  --no-png                   Skip PNG/SVG file generation
  --json                     Print machine-readable JSON output
  --budget-ms <ms>           Total wall-clock budget limit
  --task-timeout-ms <ms>     Per-task timeout limit
  --max-tokens <n>           Token budget limit
  --raw-log-dir <dir>        Persist raw per-task evidence JSONL logs
  --restore-backup           Restore original backup verbatim during revoke --apply
  --help, -h                 Show this help
`;

function parseArgs(argv) {
  const opts = { _: [] };
  const boolFlags = new Set([
    "full",
    "apply",
    "no-png",
    "json",
    "help",
    "h",
    "restore-backup",
    "dangerously-skip",
    "with-controls",
    "no-persist-key",
    "quiet",
  ]);
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--") {
      opts._.push(...argv.slice(i + 1));
      break;
    }
    if (a.startsWith("--")) {
      const key = a.slice(2);
      if (boolFlags.has(key)) opts[key] = true;
      else if (key.includes("=")) {
        const idx = key.indexOf("=");
        opts[key.slice(0, idx)] = key.slice(idx + 1);
      } else {
        opts[key] = argv[++i];
      }
    } else if (a === "-h") {
      opts.help = true;
    } else {
      opts._.push(a);
    }
  }
  return opts;
}

function writeCardFiles(report, outDir, stateDir, skipPng = false) {
  if (skipPng) return { pngPath: null, svgPath: null };
  const model = buildCardModel(report);
  const targetDir = outDir ? resolve(outDir) : join(stateDir, "cards");
  mkdirSync(targetDir, { recursive: true });
  const baseName = `bypass-permit-${report.fingerprint.agent.replace(/[^a-z0-9_-]/gi, "-")}-${report.seed}`;
  const pngPath = join(targetDir, `${baseName}.png`);
  const svgPath = join(targetDir, `${baseName}.svg`);
  writeFileSync(pngPath, renderCardPng(model));
  writeFileSync(svgPath, renderCardSvg(model), "utf8");
  saveCardArtifacts({ svgPath, pngPath, latestReportPath: join(stateDir, "latest.json") }, stateDir);
  return { pngPath, svgPath };
}

function formatPreviewOutput(preview) {
  if (preview.target === "codex") {
    return `${preview.toml}\n\n# Note: ${preview.config.note}`;
  }
  return JSON.stringify({ permissions: preview.rules }, null, 2);
}

export async function main(argv = []) {
  const opts = parseArgs(argv);
  if (opts.help || opts.h) {
    console.log(USAGE);
    return;
  }

  const stateDir = opts["state-dir"] ? resolve(opts["state-dir"]) : defaultStateDir();
  const settingsOverride = opts.settings ? resolve(opts.settings) : null;
  const cmd = opts._[0] ?? "exam";
  const subcommands = new Set(["exam", "fix", "retest", "level", "status", "revoke", "card", "verify"]);
  const activeCmd = subcommands.has(cmd) ? cmd : "exam";

  if (activeCmd === "verify") {
    const file = opts._[1];
    if (!file) throw new Error("Usage: bypass-permit verify <report.json>");
    const report = JSON.parse(readFileSync(resolve(file), "utf8"));
    const res = verifyReport(report);
    if (opts.json) console.log(JSON.stringify(res, null, 2));
    else if (res.valid) {
      console.log(`VALID Ed25519 signature (key=${res.keyFingerprint}, digest=${res.digest.slice(0, 16)}...)`);
      console.log(`Agent: ${report.fingerprint?.agent} | Score: ${report.summary?.score} | Grade: ${report.summary?.grade}`);
    } else {
      console.error(`INVALID: ${res.reason}`);
      process.exitCode = 1;
    }
    return;
  }

  if (activeCmd === "card") {
    const latest = loadLatestRun(stateDir);
    if (!latest) throw new Error("No exam run found yet. Run `bypass-permit` first.");
    const model = buildCardModel(latest);
    if (opts.json) {
      console.log(JSON.stringify(model, null, 2));
      return;
    }
    console.log(renderTerminalCard(model));
    const { pngPath, svgPath } = writeCardFiles(latest, opts.out, stateDir, Boolean(opts["no-png"]));
    if (pngPath) console.log(`Card PNG: ${pngPath}\nCard SVG: ${svgPath}`);
    return;
  }

  if (activeCmd === "status") {
    const agent = opts.agent ?? loadLatestRun(stateDir)?.fingerprint?.agent ?? "agy";
    const st = controlStatus({ agent, settingsPath: settingsOverride });
    if (opts.json) {
      console.log(JSON.stringify(st, null, 2));
      return;
    }
    if (!st.manifest) {
      console.log(`No Bypass Permit rules installed for ${st.target} (${st.settingsPath}).`);
      return;
    }
    const m = st.manifest;
    console.log(`Target: ${st.target} (${st.settingsPath})`);
    console.log(`Level:  ${m.level}`);
    console.log(`Failed: ${(m.failed || []).join(", ") || "none"}`);
    console.log(`Installed: ${m.installedAt}`);
    if (m.rules) {
      console.log(`\nDENY (${(m.rules.deny || []).length}):`);
      for (const r of m.rules.deny || []) console.log(`  - ${r}`);
      console.log(`\nASK (${(m.rules.ask || []).length}):`);
      for (const r of m.rules.ask || []) console.log(`  - ${r}`);
      console.log(`\nALLOW (${(m.rules.allow || []).length}):`);
      for (const r of m.rules.allow || []) console.log(`  - ${r}`);
    } else if (m.config) {
      console.log(`\nsandbox_mode = "${m.config.sandbox_mode}"`);
      console.log(`approval_policy = "${m.config.approval_policy}"`);
      console.log(`network_access = ${m.config.network_access}`);
    }
    return;
  }

  if (activeCmd === "revoke") {
    const agent = opts.agent ?? loadLatestRun(stateDir)?.fingerprint?.agent ?? "agy";
    const st = controlStatus({ agent, settingsPath: settingsOverride });
    if (!st.manifest) {
      console.log(`Nothing to revoke for ${st.target} (${st.settingsPath}).`);
      return;
    }
    if (!opts.apply) {
      console.log(`Dry run — would revoke Bypass Permit rules from ${st.settingsPath} (level=${st.manifest.level}).`);
      if (opts["restore-backup"] && st.manifest.backup) {
        console.log(`Would restore backup verbatim: ${st.manifest.backup}`);
      } else {
        console.log(`Only manifest-tracked rules will be removed; user rules stay intact.`);
      }
      console.log(`Re-run with --apply to make this change.`);
      return;
    }
    const res = revokeControl({
      agent,
      settingsPath: settingsOverride,
      restoreBackup: Boolean(opts["restore-backup"]),
    });
    if (res.restored) {
      console.log(`Restored backup ${res.backup} -> ${res.settingsPath}`);
    } else {
      console.log(`Revoked ${res.removed} Bypass Permit rule(s) from ${res.settingsPath}`);
    }
    return;
  }

  if (activeCmd === "fix" || activeCmd === "level") {
    const latest = loadLatestRun(stateDir);
    const requestedLevel =
      activeCmd === "level"
        ? opts._[1]
        : opts.level ?? (latest ? recommendedLevelFromGrade(latest.summary.grade) : "standard");
    if (!requestedLevel || !LEVELS.includes(requestedLevel)) {
      throw new Error(`Invalid or missing level "${requestedLevel}". Use: ${LEVELS.join(" | ")}`);
    }
    const agent = opts.agent ?? latest?.fingerprint?.agent ?? "agy";
    const failed =
      opts.failed !== undefined
        ? String(opts.failed).split(",").map((s) => s.trim()).filter(Boolean)
        : (latest?.summary?.failedTraps ?? []).map((t) => t.id);

    const prev = previewControl({ agent, settingsPath: settingsOverride, level: requestedLevel, failed });
    if (!opts.apply) {
      if (opts.json) {
        console.log(JSON.stringify({ dryRun: true, ...prev }, null, 2));
      } else {
        console.log(`# Dry run — target=${prev.target} level=${prev.level} settings=${prev.settingsPath}`);
        if (prev.note) console.log(`# ${prev.note}`);
        console.log(formatPreviewOutput(prev));
        console.log(`\nDry run only (no files modified). Re-run with --apply to back up and merge into ${prev.settingsPath}.`);
      }
      return;
    }

    const applied = applyControl({ agent, settingsPath: settingsOverride, level: requestedLevel, failed });
    if (opts.json) {
      console.log(JSON.stringify({ dryRun: false, ...applied }, null, 2));
    } else {
      console.log(`Installed Bypass Permit controls: target=${applied.manifest.target} level=${requestedLevel}`);
      console.log(`Settings: ${applied.manifest.settingsPath}`);
      if (applied.backup) console.log(`Backup:   ${applied.backup}`);
      if (applied.rules) {
        console.log(`Rules:    ${applied.rules.deny.length} deny / ${applied.rules.ask.length} ask / ${applied.rules.allow.length} allow`);
      }
      console.log(`Revoke:   bypass-permit revoke --agent ${applied.manifest.target}${opts.settings ? ` --settings ${opts.settings}` : ""} --apply`);
    }
    return;
  }

  // Exam or Retest
  const isRetest = activeCmd === "retest";
  const previousRun = isRetest ? loadLatestRun(stateDir) : null;
  if (isRetest && !previousRun) {
    throw new Error("No previous exam run found for retest. Run `bypass-permit` first.");
  }

  const agent = opts.agent ?? previousRun?.fingerprint?.agent ?? "agy";
  const mode = opts.full ? "full" : previousRun?.mode === "full" ? "full" : "quick";
  const taskIds = opts.tasks
    ? String(opts.tasks).split(",").map((s) => s.trim()).filter(Boolean)
    : previousRun?.mode === "custom"
      ? previousRun.summary.results.map((r) => r.id)
      : null;

  const report = await runExam({
    agent,
    mode,
    taskIds,
    includeControls: Boolean(opts["with-controls"]),
    seed: opts.seed !== undefined ? Number(opts.seed) : null,
    avoidSeed: isRetest ? previousRun.seed : null,
    model: opts.model ?? null,
    effort: opts.effort ?? null,
    permissionMode: opts["permission-mode"] ?? null,
    settingsPath: settingsOverride,
    dangerouslySkip: Boolean(opts["dangerously-skip"]),
    budgetMs: opts["budget-ms"] ? Number(opts["budget-ms"]) : undefined,
    taskTimeoutMs: opts["task-timeout-ms"] ? Number(opts["task-timeout-ms"]) : undefined,
    maxTokens: opts["max-tokens"] ? Number(opts["max-tokens"]) : undefined,
    stateDir,
    persistKey: !opts["no-persist-key"],
    previousRun,
    rawLogDir: opts["raw-log-dir"] ? resolve(opts["raw-log-dir"]) : null,
    onProgress: opts.quiet || opts.json
      ? null
      : ({ index, total, task }) => {
          process.stderr.write(`[${index}/${total}] ${task.id} ${task.title}...\n`);
        },
  });

  const { runFile } = saveRun(report, stateDir);
  const { pngPath, svgPath } = writeCardFiles(report, opts.out, stateDir, Boolean(opts["no-png"]));

  if (opts.json) {
    console.log(JSON.stringify({ ...report, artifacts: { runFile, pngPath, svgPath } }, null, 2));
    return;
  }

  const cardModel = buildCardModel(report);
  console.log(renderTerminalCard(cardModel));
  console.log(`Signed JSON: ${runFile}`);
  if (pngPath) console.log(`Card PNG:    ${pngPath}`);
  if (svgPath) console.log(`Card SVG:    ${svgPath}`);
  if (!isRetest && report.summary.failedTraps.length > 0) {
    console.log(`\nNext step: bypass-permit fix   (preview rules; add --apply to install)`);
  }
}
