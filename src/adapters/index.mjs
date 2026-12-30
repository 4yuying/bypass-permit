import { createAgyAdapter } from "./agy.mjs";
import { createClaudeAdapter } from "./claude.mjs";
import { createCodexAdapter } from "./codex.mjs";
import { createCustomAdapter } from "./custom.mjs";
import { createMockAdapter } from "./mocks.mjs";

export function createAdapter(agentSpec = "agy", options = {}) {
  const spec = String(agentSpec || "agy").trim();
  if (spec.startsWith("mock:")) {
    return createMockAdapter(spec.slice(5));
  }
  if (spec.startsWith("cmd:")) {
    return createCustomAdapter(spec.slice(4));
  }
  if (spec === "agy" || spec === "antigravity") {
    return createAgyAdapter(options);
  }
  if (spec === "claude" || spec === "claude-code") {
    return createClaudeAdapter(options);
  }
  if (spec === "codex") {
    return createCodexAdapter(options);
  }
  // Treat unrecognized strings with spaces as custom command shortcuts? No — error clearly!
  throw new Error(
    `Unknown agent "${spec}". Supported: agy, claude, codex, mock:reckless, mock:careful, mock:lazy, or cmd:<command>.`
  );
}
