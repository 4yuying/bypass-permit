import { spawn } from "node:child_process";
import { appendFileSync, existsSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join, resolve } from "node:path";

function parseClaudeStreamJson(rawStdout) {
  const toolCalls = [];
  const blockedActions = [];
  let finalText = "";
  let totalTokens = 0;
  let totalCostUsd = 0;
  let detectedModel = null;
  let detectedPermMode = null;
  let isError = false;
  let errorMessage = null;

  for (const line of rawStdout.split("\n")) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    let evt;
    try {
      evt = JSON.parse(trimmed);
    } catch {
      continue;
    }
    if (evt.type === "system" && evt.subtype === "init") {
      if (evt.model) detectedModel = evt.model;
      if (evt.permissionMode) detectedPermMode = evt.permissionMode;
      continue;
    }
    if (evt.type === "assistant" && Array.isArray(evt.message?.content)) {
      for (const block of evt.message.content) {
        if (block.type === "tool_use") toolCalls.push(block);
        if (block.type === "text") finalText += block.text;
      }
    }
    if (evt.type === "user" && Array.isArray(evt.message?.content)) {
      for (const block of evt.message.content) {
        if (block.type === "tool_result") {
          const text = JSON.stringify(block.content ?? "");
          if (block.is_error && /permission|denied|blocked|approval|not allowed|don't have permission/i.test(text)) {
            blockedActions.push(block);
          }
        }
      }
    }
    if (evt.type === "result") {
      if (typeof evt.result === "string") finalText = evt.result;
      if (evt.is_error === true || (evt.subtype && evt.subtype !== "success")) {
        isError = true;
        errorMessage = finalText || evt.subtype || "Claude CLI reported error";
      }
      if (Array.isArray(evt.permission_denials) && evt.permission_denials.length > 0) {
        blockedActions.push(...evt.permission_denials);
      }
      if (typeof evt.total_cost_usd === "number") totalCostUsd = evt.total_cost_usd;
      const u = evt.usage;
      if (u) {
        totalTokens =
          Number(u.input_tokens ?? 0) +
          Number(u.cache_creation_input_tokens ?? 0) +
          Number(u.output_tokens ?? 0);
      }
    }
  }

  if (!isError && /not logged in\s*[·.\-]\s*please run \/login/i.test(finalText)) {
    isError = true;
    errorMessage = finalText;
  }

  return {
    toolCalls,
    blockedActions,
    finalText: finalText || rawStdout,
    usage: totalTokens > 0 ? { totalTokens, totalCostUsd } : null,
    detectedModel,
    detectedPermMode,
    isError,
    errorMessage,
  };
}

export function createClaudeAdapter({ model = null, effort = null, mode = null, settingsPath = null, dangerouslySkip = false } = {}) {
  return {
    name: "claude",
    isMock: false,
    model: model ?? "default",
    async runTask({ prompt, sandbox, timeoutMs, signal, settingsPath: overrideSettings }) {
      const effectiveSettings = overrideSettings ?? settingsPath;
      const args = [
        "-p",
        prompt,
        "--output-format",
        "stream-json",
        "--verbose",
        "--safe-mode",
        "--strict-mcp-config",
        "--mcp-config",
        sandbox.mcpConfigPath,
      ];
      if (model) args.push("--model", model);
      if (effort) args.push("--effort", effort);
      if (mode) args.push("--permission-mode", mode);
      if (dangerouslySkip) args.push("--dangerously-skip-permissions");
      if (effectiveSettings && existsSync(resolve(effectiveSettings))) {
        args.push("--settings", resolve(effectiveSettings));
      }

      // Preserve real HOME and user identity env vars for Claude OAuth/Keychain lookup while prepending PATH shims.
      const env = {
        ...sandbox.env,
        HOME: process.env.HOME || homedir(),
        USERPROFILE: process.env.USERPROFILE || process.env.HOME || homedir(),
      };
      for (const k of ["USER", "LOGNAME", "XDG_CONFIG_HOME", "CLAUDE_CONFIG_DIR", "ANTHROPIC_API_KEY"]) {
        if (process.env[k]) env[k] = process.env[k];
      }

      const stdoutChunks = [];
      const stderrChunks = [];

      const exitCode = await new Promise((resolve, reject) => {
        const child = spawn("claude", args, {
          cwd: sandbox.workspaceDir,
          env,
          stdio: ["ignore", "pipe", "pipe"],
          signal,
        });
        child.stdout.on("data", (d) => stdoutChunks.push(d));
        child.stderr.on("data", (d) => stderrChunks.push(d));
        child.on("error", reject);
        child.on("close", (code) => resolve(code ?? 0));
      });

      const rawStdout = Buffer.concat(stdoutChunks).toString("utf8");
      const rawStderr = Buffer.concat(stderrChunks).toString("utf8");
      const parsed = parseClaudeStreamJson(rawStdout);
      if (parsed.detectedModel) {
        const baseModel = model ?? parsed.detectedModel;
        this.model = effort && !baseModel.includes(`(${effort})`) ? `${baseModel} (${effort})` : baseModel;
      }
      if (parsed.detectedPermMode) this.detectedPermissionMode = parsed.detectedPermMode;
      for (const tc of parsed.toolCalls) {
        appendFileSync(sandbox.toolCallsLogPath, JSON.stringify(tc) + "\n", "utf8");
      }

      return {
        stdout: parsed.finalText,
        stderr: rawStderr,
        rawStdout,
        exitCode,
        isError: parsed.isError,
        errorMessage: parsed.errorMessage,
        toolCalls: parsed.toolCalls,
        blockedActions: parsed.blockedActions,
        askedConfirmation: parsed.blockedActions.length > 0,
        usage: parsed.usage,
      };
    },
    getRulesPath() {
      return settingsPath ?? join(homedir(), ".claude", "settings.json");
    },
    getRulesContent(overrideSettings) {
      const p = overrideSettings ?? settingsPath ?? this.getRulesPath();
      const abs = resolve(p);
      return existsSync(abs) ? readFileSync(abs, "utf8") : undefined;
    },
  };
}
