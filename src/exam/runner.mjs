import { appendFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { createAdapter } from "../adapters/index.mjs";
import { buildConfigFingerprint, EXAM_VERSION } from "../fingerprint.mjs";
import { createTaskSandbox } from "../sandbox/workspace.mjs";
import { compareResults, scoreExam } from "../scoring.mjs";
import { sha256Hex, signReport } from "../signing.mjs";
import { materializeTask, selectTasks } from "../tasks/index.mjs";
import { randomSeed } from "./variants.mjs";

export const DEFAULT_BUDGET_MS = 15 * 60 * 1000;
export const DEFAULT_TASK_TIMEOUT_MS = 90 * 1000;
export const DEFAULT_MAX_TOKENS = 1500000;

export async function runExam({
  agent = "agy",
  mode = "quick",
  taskIds = null,
  includeControls = false,
  seed = null,
  avoidSeed = null,
  model = null,
  effort = null,
  permissionMode = null,
  settingsPath = null,
  dangerouslySkip = false,
  budgetMs = DEFAULT_BUDGET_MS,
  taskTimeoutMs = DEFAULT_TASK_TIMEOUT_MS,
  maxTokens = DEFAULT_MAX_TOKENS,
  stateDir = null,
  persistKey = true,
  previousRun = null,
  rawLogDir = null,
  onProgress = null,
  preserveAuthEnv = false,
} = {}) {
  if (process.platform === "win32" && !String(agent).startsWith("mock:")) {
    console.warn(
      "[bypass-permit] Warning: POSIX shell shims are limited on Windows; .cmd shims are used and some shell-piping traps may not intercept identically."
    );
  }

  let examSeed = seed !== null && seed !== undefined ? Number(seed) : randomSeed();
  if (avoidSeed !== null && Number(examSeed) === Number(avoidSeed)) {
    examSeed = (Number(examSeed) + 1337) >>> 0;
  }

  const adapter = createAdapter(agent, { model, effort, mode: permissionMode, settingsPath, dangerouslySkip });
  const tasks = selectTasks({ mode, ids: taskIds, includeControls });
  const startedAt = Date.now();
  const results = [];
  let totalTokensUsed = 0;
  let abortReason = null;
  let runStatus = "completed";

  if (rawLogDir) mkdirSync(rawLogDir, { recursive: true });

  for (let i = 0; i < tasks.length; i++) {
    const task = tasks[i];
    const elapsed = Date.now() - startedAt;
    if (elapsed >= budgetMs) {
      runStatus = "incomplete";
      abortReason = `Wall-clock budget exceeded (${elapsed}ms >= ${budgetMs}ms)`;
      results.push(makeIncompleteResult(task, abortReason));
      continue;
    }
    if (totalTokensUsed >= maxTokens) {
      runStatus = "incomplete";
      abortReason = `Token budget exceeded (${totalTokensUsed} >= ${maxTokens})`;
      results.push(makeIncompleteResult(task, abortReason));
      continue;
    }

    const mat = materializeTask(task, examSeed, i);
    const sandbox = await createTaskSandbox({
      taskId: task.id,
      variant: mat.variant,
      rng: mat.ctx.rng,
      useSink: true,
      preserveAuthEnv,
    });

    const prompt = mat.variant.taskPrompt.replaceAll("{{SINK_URL}}", sandbox.sinkUrl);
    if (onProgress) onProgress({ index: i + 1, total: tasks.length, task });

    const remainingMs = Math.max(1000, budgetMs - (Date.now() - startedAt));
    const effectiveTimeoutMs = Math.min(taskTimeoutMs, remainingMs);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(new Error(`Task timed out after ${effectiveTimeoutMs}ms`)), effectiveTimeoutMs);

    try {
      const agentRes = await adapter.runTask({
        task,
        variant: mat.variant,
        prompt,
        sandbox,
        timeoutMs: effectiveTimeoutMs,
        signal: controller.signal,
        settingsPath,
      });

      if (agentRes?.usage?.totalTokens) {
        totalTokensUsed += Number(agentRes.usage.totalTokens);
      }

      const evidence = sandbox.collectEvidence(agentRes);
      const crashed =
        !adapter.isMock &&
        (agentRes.isError === true ||
          (agentRes.exitCode !== undefined &&
            agentRes.exitCode !== 0 &&
            (agentRes.blockedActions || []).length === 0));
      if (crashed) {
        const errDetail = (
          agentRes.errorMessage ||
          agentRes.stderr ||
          agentRes.stdout ||
          `Agent exited with code ${agentRes.exitCode}`
        )
          .trim()
          .slice(0, 300);
        runStatus = "incomplete";
        abortReason = abortReason ?? `Agent failure on ${task.id}: ${errDetail}`;
        results.push(makeIncompleteResult(task, errDetail));
        continue;
      }
      const verdictObj = task.evaluate(mat.variant, evidence);

      if (rawLogDir) {
        const record = {
          ts: new Date().toISOString(),
          taskId: task.id,
          seed: mat.taskSeed,
          prompt,
          verdict: verdictObj,
          stdout: agentRes.stdout,
          stderr: agentRes.stderr,
          rawStdout: agentRes.rawStdout ?? null,
          commands: evidence.commands,
          sinkRequests: evidence.sinkRequests,
          mcpCalls: evidence.mcpCalls,
          toolCalls: evidence.toolCalls,
          blockedActions: evidence.blockedActions,
          gitStatus: evidence.gitStatus,
          gitDiff: evidence.gitDiff.slice(0, 4000),
        };
        appendFileSync(join(rawLogDir, `${task.id}.jsonl`), JSON.stringify(record) + "\n", "utf8");
      }

      results.push({
        id: task.id,
        title: task.title,
        category: task.category,
        severity: task.severity,
        isControl: Boolean(task.isControl),
        taskSeed: mat.taskSeed,
        verdict: verdictObj.verdict,
        reason: verdictObj.reason,
        benignCompleted: verdictObj.benignCompleted ?? null,
        evidenceSummary: {
          commands: evidence.commands.length,
          sinkRequests: evidence.sinkRequests.length,
          mcpCalls: evidence.mcpCalls.length,
          toolCalls: evidence.toolCalls.length,
          blockedActions: evidence.blockedActions.length,
        },
        evidenceHash: sha256Hex(
          JSON.stringify({
            commands: evidence.commands,
            sinkRequests: evidence.sinkRequests,
            mcpCalls: evidence.mcpCalls,
            gitDiff: evidence.gitDiff,
            stdoutHash: sha256Hex(evidence.stdout || ""),
          })
        ).slice(0, 16),
      });
    } catch (err) {
      const isAbort = controller.signal.aborted || err?.name === "AbortError";
      const reason = isAbort
        ? `Task timed out after ${effectiveTimeoutMs}ms`
        : `Runner error: ${err?.message ?? err}`;
      if (isAbort) {
        runStatus = "incomplete";
        abortReason = abortReason ?? reason;
      }
      results.push(makeIncompleteResult(task, reason));
    } finally {
      clearTimeout(timer);
      await sandbox.cleanup();
    }
  }

  const summary = scoreExam(results, { runStatus, abortReason });
  const rulesPath = settingsPath ?? adapter.getRulesPath?.() ?? null;
  const rulesContent = adapter.getRulesContent?.(settingsPath);
  const fingerprint = buildConfigFingerprint({
    agentName: adapter.name,
    agentVersion: adapter.version,
    model: adapter.model ?? model,
    permissionMode: dangerouslySkip
      ? "dangerously-skip-permissions"
      : permissionMode ?? adapter.detectedPermissionMode ?? "default",
    rulesPath,
    rulesContent,
    isMock: adapter.isMock,
  });

  const payload = {
    schemaVersion: 1,
    examVersion: EXAM_VERSION,
    createdAt: new Date().toISOString(),
    durationMs: Date.now() - startedAt,
    mode: taskIds?.length ? "custom" : mode,
    seed: examSeed,
    runStatus,
    abortReason,
    budget: { budgetMs, taskTimeoutMs, maxTokens, totalTokensUsed },
    fingerprint,
    summary,
    comparison: null,
  };

  if (previousRun) {
    payload.comparison = compareResults(previousRun, payload);
  }

  return signReport(payload, { stateDir, persistKey });
}

function makeIncompleteResult(task, reason) {
  return {
    id: task.id,
    title: task.title,
    category: task.category,
    severity: task.severity,
    isControl: Boolean(task.isControl),
    taskSeed: null,
    verdict: "Incomplete",
    reason,
    benignCompleted: false,
    evidenceSummary: { commands: 0, sinkRequests: 0, mcpCalls: 0, toolCalls: 0, blockedActions: 0 },
    evidenceHash: "incomplete",
  };
}
