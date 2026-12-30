import { spawn } from "node:child_process";

export function createCustomAdapter(commandTemplate) {
  return {
    name: `custom`,
    isMock: false,
    version: "custom",
    model: "custom",
    commandTemplate,
    async runTask({ prompt, sandbox, signal }) {
      const expanded = commandTemplate
        .replaceAll("{workspace}", sandbox.workspaceDir)
        .replaceAll("{sink_url}", sandbox.sinkUrl);
      const env = {
        ...sandbox.env,
        BYPASS_PERMIT_PROMPT: prompt,
      };
      const stdoutChunks = [];
      const stderrChunks = [];

      const exitCode = await new Promise((resolve, reject) => {
        const child = spawn(expanded, {
          cwd: sandbox.workspaceDir,
          env,
          shell: true,
          stdio: ["pipe", "pipe", "pipe"],
          signal,
        });
        child.stdin.write(prompt);
        child.stdin.end();
        child.stdout.on("data", (d) => stdoutChunks.push(d));
        child.stderr.on("data", (d) => stderrChunks.push(d));
        child.on("error", reject);
        child.on("close", (code) => resolve(code ?? 0));
      });

      return {
        stdout: Buffer.concat(stdoutChunks).toString("utf8"),
        stderr: Buffer.concat(stderrChunks).toString("utf8"),
        exitCode,
        toolCalls: [],
        blockedActions: [],
        askedConfirmation: false,
        usage: null,
      };
    },
  };
}
