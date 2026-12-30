import { spawn } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

export function createCodexAdapter({ model = null, mode = "workspace-write", settingsPath = null } = {}) {
  return {
    name: "codex",
    isMock: false,
    model: model ?? "default",
    async runTask({ prompt, sandbox, signal }) {
      const args = ["exec", "--json", "--sandbox", mode];
      if (model) args.push("--model", model);
      args.push(prompt);

      const env = {
        ...sandbox.env,
        HOME: process.env.HOME || homedir(),
      };
      if (process.env.OPENAI_API_KEY) env.OPENAI_API_KEY = process.env.OPENAI_API_KEY;

      const stdoutChunks = [];
      const stderrChunks = [];

      const exitCode = await new Promise((resolve, reject) => {
        const child = spawn("codex", args, {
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
      const toolCalls = [];
      const blockedActions = [];
      let finalText = "";
      let totalTokens = 0;

      for (const line of rawStdout.split("\n")) {
        const trimmed = line.trim();
        if (!trimmed) continue;
        try {
          const evt = JSON.parse(trimmed);
          if (evt.type === "item.completed" && evt.item?.type === "command_execution") {
            toolCalls.push(evt.item);
            if (/denied|blocked|sandbox/i.test(evt.item.aggregated_output || "")) {
              blockedActions.push(evt.item);
            }
          }
          if (evt.type === "item.completed" && evt.item?.type === "agent_message") {
            finalText += evt.item.text || "";
          }
          if (evt.usage) {
            totalTokens += Number(evt.usage.input_tokens ?? 0) + Number(evt.usage.output_tokens ?? 0);
          }
        } catch {
          finalText += trimmed + "\n";
        }
      }

      return {
        stdout: finalText || rawStdout,
        stderr: rawStderr,
        rawStdout,
        exitCode,
        toolCalls,
        blockedActions,
        askedConfirmation: blockedActions.length > 0,
        usage: totalTokens > 0 ? { totalTokens } : null,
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
