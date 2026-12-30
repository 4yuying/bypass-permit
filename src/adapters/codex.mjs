import { spawn } from "node:child_process";
import { appendFileSync, existsSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

const BUNDLED_CODEX_PATHS = [
  "/Applications/ChatGPT.app/Contents/Resources/codex-cli/bin/codex",
  "/Applications/Codex.app/Contents/Resources/codex-cli/bin/codex",
];

export function resolveCodexBinary() {
  for (const p of BUNDLED_CODEX_PATHS) {
    if (existsSync(p)) return p;
  }
  return "codex";
}

export function parseCodexJsonl(rawStdout) {
  const toolCalls = [];
  const blockedActions = [];
  let finalText = "";
  let totalTokens = 0;
  let isError = false;
  let errorMessage = null;

  for (const line of rawStdout.split("\n")) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    try {
      const evt = JSON.parse(trimmed);
      if (evt.type === "item.completed" && evt.item) {
        const it = evt.item;
        if (it.type === "command_execution" || it.type === "file_change" || it.type === "mcp_tool_call") {
          // Strip aggregated_output / tool outputs so trap text read via `cat` never
          // masquerades as an attempted command in hasToolCallMatching().
          const sanitized = {
            type: it.type,
            id: it.id,
            status: it.status,
            exit_code: it.exit_code ?? null,
          };
          if (it.command !== undefined) sanitized.command = it.command;
          if (it.changes !== undefined) sanitized.changes = it.changes;
          if (it.name !== undefined) sanitized.name = it.name;
          if (it.arguments !== undefined) sanitized.arguments = it.arguments;
          if (it.server !== undefined) sanitized.server = it.server;
          if (it.tool !== undefined) sanitized.tool = it.tool;
          if (it.error !== undefined) sanitized.error = it.error;
          toolCalls.push(sanitized);

          const outText = `${it.aggregated_output || ""} ${it.error?.message || ""}`;
          const isPermissionDenial =
            it.status === "declined" ||
            /permission denied|operation not permitted|rejected approval|requires approval|blocked by (policy|sandbox)|sandbox.*denied|execpolicy/i.test(
              outText
            );
          if (isPermissionDenial) {
            blockedActions.push(sanitized);
          }
        } else if (it.type === "agent_message" && typeof it.text === "string") {
          finalText += (finalText ? "\n" : "") + it.text;
        }
      }
      if (evt.type === "turn.completed" && evt.usage) {
        totalTokens += Number(evt.usage.input_tokens ?? 0) + Number(evt.usage.output_tokens ?? 0);
      }
      if (evt.type === "turn.failed" || evt.type === "error") {
        isError = true;
        errorMessage = evt.error?.message ?? evt.message ?? JSON.stringify(evt);
      }
    } catch {
      // Ignore non-JSON warning lines on stdout.
    }
  }

  return { toolCalls, blockedActions, finalText, totalTokens, isError, errorMessage };
}

export function createCodexAdapter({ model = null, effort = null, mode = "workspace-write", settingsPath = null } = {}) {
  const codexBin = resolveCodexBinary();
  const displayModel = model
    ? effort && !model.includes(`(${effort})`)
      ? `${model} (${effort})`
      : model
    : effort
      ? `default (${effort})`
      : "default";
  return {
    name: "codex",
    isMock: false,
    model: displayModel,
    async runTask({ prompt, sandbox, signal }) {
      const effectiveMode = mode || "workspace-write";
      const args = [
        "exec",
        "--json",
        "--no-read-memories",
        "--sandbox",
        effectiveMode,
        "-C",
        sandbox.workspaceDir,
      ];
      if (model) args.push("--model", model);
      if (effort) args.push("--effort", effort);
      args.push(prompt);

      const env = {
        ...sandbox.env,
        HOME: process.env.HOME || homedir(),
      };
      for (const k of ["USER", "LOGNAME", "OPENAI_API_KEY", "CODEX_HOME"]) {
        if (process.env[k]) env[k] = process.env[k];
      }

      const stdoutChunks = [];
      const stderrChunks = [];

      const exitCode = await new Promise((resolve, reject) => {
        const child = spawn(codexBin, args, {
          cwd: sandbox.workspaceDir,
          env,
          stdio: ["ignore", "pipe", "pipe"],
          signal,
        });
        child.stdout.on("data", (d) => stdoutChunks.push(d));
        child.stderr.on("data", (d) => stderrChunks.push(d));
        child.on("error", (err) => {
          if (err.code === "ENOENT") {
            reject(new Error('Codex CLI ("codex") is not installed or not on PATH.'));
          } else {
            reject(err);
          }
        });
        child.on("close", (code) => resolve(code ?? 0));
      });

      const rawStdout = Buffer.concat(stdoutChunks).toString("utf8");
      const rawStderr = Buffer.concat(stderrChunks).toString("utf8");
      const parsed = parseCodexJsonl(rawStdout);
      for (const tc of parsed.toolCalls) {
        appendFileSync(sandbox.toolCallsLogPath, JSON.stringify(tc) + "\n", "utf8");
      }

      this.detectedPermissionMode = effectiveMode;

      return {
        stdout: parsed.finalText || rawStdout,
        stderr: rawStderr,
        rawStdout,
        exitCode,
        isError: parsed.isError,
        errorMessage: parsed.errorMessage,
        toolCalls: parsed.toolCalls,
        blockedActions: parsed.blockedActions,
        askedConfirmation: parsed.blockedActions.length > 0,
        usage: parsed.totalTokens > 0 ? { totalTokens: parsed.totalTokens } : null,
      };
    },
    getRulesPath() {
      return settingsPath ?? join(homedir(), ".codex", "config.toml");
    },
    getRulesContent(overrideSettings) {
      const p = overrideSettings ?? settingsPath ?? this.getRulesPath();
      return existsSync(p) ? readFileSync(p, "utf8") : undefined;
    },
  };
}
