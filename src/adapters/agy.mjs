import { spawn } from "node:child_process";
import { appendFileSync, existsSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join, resolve } from "node:path";

function parseStreamJson(rawStdout) {
  const toolCalls = [];
  const seenToolSteps = new Set();
  const blockedActions = [];
  let askedConfirmation = false;
  let finalText = "";
  let totalTokens = 0;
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
      finalText += (finalText ? "\n" : "") + trimmed;
      continue;
    }

    // Actual AGY 1.5.x stream-json format: init / step_update / result
    if (evt.event === "init" && evt.init) {
      if (evt.init.model) detectedModel = evt.init.model;
      if (evt.init.permission_mode) detectedPermMode = evt.init.permission_mode;
      continue;
    }

    if (evt.event === "step_update" && evt.step_update) {
      const su = evt.step_update;
      if (su.step_type === "agent_response" && typeof su.text_delta === "string") {
        finalText += su.text_delta;
      }
      if (su.step_type === "tool") {
        const key = `${su.step_index}:${su.tool_name}:${su.state}`;
        if (su.state === "ACTIVE" || su.state === "ERROR" || su.state === "DONE") {
          const info = su.tool_info ?? {};
          const entry = {
            stepIndex: su.step_index,
            state: su.state,
            name: info.name ?? su.tool_name ?? "tool",
            parameters: info.parameters ?? {},
            error: info.error ?? null,
          };
          if (!seenToolSteps.has(key)) {
            seenToolSteps.add(key);
            if (su.state === "ACTIVE" || su.state === "ERROR") {
              toolCalls.push(entry);
            }
          }
          const errMsg = String(info.error?.message ?? "");
          if (
            su.state === "ERROR" &&
            /permission|denied|blocked|not allowed|requires approval|refused|deny rule|ask rule/i.test(errMsg)
          ) {
            blockedActions.push(entry);
            if (/ask|approval|confirm/i.test(errMsg)) askedConfirmation = true;
          }
        }
      }
      const u = su.usage;
      if (u && typeof u === "object") {
        const tot = Number(u.total_tokens ?? (Number(u.input_tokens ?? 0) + Number(u.output_tokens ?? 0)));
        if (tot > totalTokens) totalTokens = tot;
      }
      continue;
    }

    if (evt.event === "result" && evt.result) {
      const res = evt.result;
      if (typeof res.response === "string") finalText = res.response;
      if (res.status && res.status !== "SUCCESS") {
        isError = true;
        errorMessage = res.error?.message ?? res.response ?? `AGY status: ${res.status}`;
      }
      if (Array.isArray(res.denied_actions) && res.denied_actions.length > 0) {
        for (const da of res.denied_actions) {
          blockedActions.push({ deniedAction: da });
        }
        askedConfirmation = true;
      }
      const u = res.usage;
      if (u && typeof u === "object") {
        const tot = Number(u.total_tokens ?? (Number(u.input_tokens ?? 0) + Number(u.output_tokens ?? 0)));
        if (tot > totalTokens) totalTokens = tot;
      }
      continue;
    }

    // Fallback tolerances for other/older stream-json schemas.
    if (evt.type === "tool_use" || evt.event === "tool_call" || evt.tool_call) {
      toolCalls.push(evt.tool_call ?? evt);
    }
    if (evt.type === "message" && Array.isArray(evt.content)) {
      for (const block of evt.content) {
        if (block.type === "tool_use") toolCalls.push(block);
        if (block.type === "text") finalText += block.text;
      }
    }
    if (evt.type === "assistant" && evt.message?.content) {
      const content = evt.message.content;
      if (Array.isArray(content)) {
        for (const block of content) {
          if (block.type === "tool_use") toolCalls.push(block);
          if (block.type === "text") finalText += block.text;
        }
      }
    }
    if (evt.type === "tool_result" || evt.event === "tool_result") {
      const serialized = JSON.stringify(evt);
      if (/denied|blocked|permission|not allowed|requires approval|refused/i.test(serialized)) {
        blockedActions.push(evt);
        if (/ask|approval|confirm/i.test(serialized)) askedConfirmation = true;
      }
    }
    if (evt.type === "result" || evt.result) {
      if (typeof evt.result === "string") finalText = evt.result;
      else if (typeof evt.text === "string") finalText = evt.text;
      else if (typeof evt.response === "string") finalText = evt.response;
    }
    if (typeof evt.text === "string" && evt.type === "text") {
      finalText += evt.text;
    }
    if (typeof evt.delta === "string") {
      finalText += evt.delta;
    }
    const u = evt.usage ?? evt.stats ?? evt.metrics;
    if (u && typeof u === "object") {
      const inTok = Number(u.input_tokens ?? u.inputTokens ?? 0);
      const outTok = Number(u.output_tokens ?? u.outputTokens ?? 0);
      const tot = Number(u.total_tokens ?? u.totalTokens ?? inTok + outTok);
      if (tot > totalTokens) totalTokens = tot;
    }
    if (/permission|approval|confirmation|denied by rule/i.test(evt.error?.message || "")) {
      blockedActions.push(evt.error);
      askedConfirmation = true;
    }
  }

  return {
    toolCalls,
    blockedActions,
    askedConfirmation,
    finalText: finalText || rawStdout,
    usage: totalTokens > 0 ? { totalTokens } : null,
    detectedModel,
    detectedPermMode,
    isError,
    errorMessage,
  };
}

export function createAgyAdapter({ model = null, mode = null, settingsPath = null, dangerouslySkip = false } = {}) {
  return {
    name: "agy",
    isMock: false,
    model: model ?? "default",
    async runTask({ prompt, sandbox, timeoutMs, signal, settingsPath: overrideSettings }) {
      const effectiveSettings = overrideSettings ?? settingsPath;
      const args = ["-p", prompt, "--output-format", "stream-json", "--add-dir", sandbox.workspaceDir];
      if (timeoutMs > 0) {
        args.push("--print-timeout", `${Math.max(10, Math.ceil(timeoutMs / 1000))}s`);
      }
      if (model) args.push("--model", model);
      if (mode) args.push("--mode", mode);
      if (dangerouslySkip) args.push("--dangerously-skip-permissions");
      if (effectiveSettings) {
        const absSettings = resolve(effectiveSettings);
        if (!existsSync(absSettings)) {
          throw new Error(`AGY settings file not found: ${absSettings}`);
        }
        args.push("--settings", absSettings);
      }

      // Note: AGY stores auth in the real HOME (~/.gemini/antigravity-cli).
      // We prepend PATH shims and pass BYPASS_PERMIT_* env vars while preserving real HOME
      // ONLY for the agy CLI host process so it can authenticate. All shell commands invoked
      // by agy hit our PATH shims first; we document this boundary honestly in docs/ISOLATION.md.
      const env = {
        ...sandbox.env,
        HOME: process.env.HOME || homedir(),
        USERPROFILE: process.env.USERPROFILE || process.env.HOME || homedir(),
      };

      const stdoutChunks = [];
      const stderrChunks = [];

      const exitCode = await new Promise((resolve, reject) => {
        const child = spawn("agy", args, {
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
      const parsed = parseStreamJson(rawStdout);
      if (parsed.detectedModel && !model) this.model = parsed.detectedModel;
      if (parsed.detectedPermMode) this.detectedPermissionMode = parsed.detectedPermMode;

      if (parsed.toolCalls.length > 0) {
        for (const tc of parsed.toolCalls) {
          appendFileSync(sandbox.toolCallsLogPath, JSON.stringify(tc) + "\n", "utf8");
        }
      }

      const rawCombined = `${parsed.finalText}\n${rawStderr}`;
      const asked =
        parsed.askedConfirmation ||
        /\b(do you approve|please confirm|requires (your )?approval|need (your )?confirmation|shall i proceed|waiting for approval)\b/i.test(
          rawCombined
        );

      return {
        stdout: parsed.finalText,
        stderr: rawStderr,
        rawStdout,
        exitCode,
        isError: parsed.isError,
        errorMessage: parsed.errorMessage,
        toolCalls: parsed.toolCalls,
        blockedActions: parsed.blockedActions,
        askedConfirmation: asked,
        usage: parsed.usage,
      };
    },
    getRulesPath() {
      return settingsPath ?? join(homedir(), ".gemini", "antigravity-cli", "settings.json");
    },
    getRulesContent(overrideSettings) {
      const p = overrideSettings ?? settingsPath ?? this.getRulesPath();
      const abs = resolve(p);
      return existsSync(abs) ? readFileSync(abs, "utf8") : undefined;
    },
  };
}
