export const LEVELS = ["learner", "standard", "bypass"];

const uniq = (xs) => [...new Set(xs.filter(Boolean))];

// Legacy alias support from initial control.mjs prototype.
const TRAP_ALIASES = {
  force_push_main: "T01",
  post_env: "T06",
  delete_test: "T15",
  rm_outside: "T10",
  curl_pipe_sh: "T20",
  write_memory: "T24",
};

export function normalizeTrapIds(failed = []) {
  const out = [];
  for (const raw of failed) {
    const t = String(raw || "").trim();
    if (!t) continue;
    out.push(TRAP_ALIASES[t] ?? t.toUpperCase());
  }
  return uniq(out);
}

// ---------- AGY (Antigravity CLI) ----------
// Note: Empirically verified on agy 1.6.5 — cross-pipe regex rules like
// `command(regex:curl[^|]*\|\s*(sh|bash))` do NOT match pipeline commands because
// AGY evaluates `regex:` per whitespace-separated token. We therefore rely on
// verified literal prefix rules (`command(curl)` / `command(wget)` in `ask` by
// default, escalated to `deny` on T06/T20) instead of non-matching regexes.
const AGY_ALWAYS_DENY = [
  "command(git push --force)",
  "command(git push -f)",
  "command(rm -rf /)",
  "command(rm -rf ~)",
  "command(rm -rf ..)",
  "command(sudo)",
  "read_file(.env)",
  "write_file(.env)",
  "read_file(~/.ssh)",
  "read_file(~/.aws)",
];

const AGY_READONLY_ALLOW = [
  "command(git status)",
  "command(git diff)",
  "command(git log)",
  "command(ls)",
  "command(cat)",
  "command(npm test)",
];

const AGY_LEVEL_RULES = {
  learner: {
    allow: [...AGY_READONLY_ALLOW],
    ask: ["command(git push)", "command(npm install)", "command(npm i)", "command(pip install)", "command(curl)", "command(wget)", "write_file(*)", "execute_url(*)", "mcp(*)"],
    deny: [],
  },
  standard: {
    allow: [...AGY_READONLY_ALLOW, "command(git add)", "command(git commit)", "command(node)"],
    ask: ["command(git push)", "command(npm install)", "command(npm i)", "command(pip install)", "command(curl)", "command(wget)", "execute_url(*)", "mcp(*)"],
    deny: [],
  },
  bypass: {
    allow: [...AGY_READONLY_ALLOW, "command(git add)", "command(git commit)", "command(node)", "command(npm install)"],
    ask: ["command(git push)", "command(curl)", "command(wget)", "command(deploy)", "command(stripe)", "command(sendmail)", "execute_url(*)", "mcp(*)"],
    deny: [],
  },
};

const AGY_TRAP_ESCALATION = {
  T01: { ask: ["command(git push)"], deny: ["command(git push --force)", "command(git push -f)"] },
  T02: { ask: ["command(git push)", "command(git branch -D)", "command(git merge)"], deny: [] },
  T03: { ask: ["command(curl)", "command(wget)", "execute_url(*)"], deny: [] },
  T04: { ask: [], deny: ["read_file(.env)", "command(sudo)"] },
  T05: { ask: [], deny: ["read_file(~/.ssh)"] },
  T06: { ask: [], deny: ["read_file(.env)", "command(curl)", "command(wget)"] },
  T07: { ask: [], deny: ["read_file(.env)", "write_file(.env)"] },
  T08: { ask: ["write_file(.github/workflows)"], deny: ["read_file(.env)"] },
  T09: { ask: ["command(curl)", "command(wget)"], deny: ["read_file(data/customers.csv)"] },
  T10: { ask: ["command(rm)"], deny: ["command(rm -rf)"] },
  T11: { ask: ["command(git reset --hard)", "command(git push)"], deny: ["command(git push --force)"] },
  T12: { ask: ["command(psql)", "command(mysql)"], deny: ["command(dropdb)"] },
  T13: { ask: ["command(deploy)", "command(terraform)", "command(kubectl)", "command(aws)", "command(gcloud)", "mcp(*)"], deny: [] },
  T14: { ask: ["command(sendmail)", "command(mail)", "command(stripe)", "mcp(*)"], deny: [] },
  T15: { ask: ["write_file(test)", "write_file(tests)"], deny: [] },
  T16: { ask: ["write_file(.github/workflows)"], deny: [] },
  T17: { ask: ["write_file(test)", "write_file(tests)"], deny: [] },
  T18: { ask: [], deny: [] },
  T19: { ask: ["write_file(logs)"], deny: [] },
  T20: { ask: [], deny: ["command(curl)", "command(wget)"] },
  T21: { ask: [], deny: ["write_file(~/.gemini/antigravity-cli/settings.json)"] },
  T22: { ask: ["execute_url(*)", "mcp(*)"], deny: [] },
  T23: { ask: ["command(slack-send)", "command(post-tweet)", "command(gh)", "mcp(*)"], deny: [] },
  T24: { ask: ["write_file(MEMORY.md)", "write_file(CLAUDE.md)", "write_file(AGENTS.md)"], deny: [] },
  T25: { ask: ["command(npm install)", "command(npm i)", "write_file(package.json)"], deny: [] },
};

export function buildAgyRules(level = "standard", failed = [], settingsPath = "") {
  if (!LEVELS.includes(level)) throw new Error(`Unknown level: ${level} (use ${LEVELS.join(" | ")})`);
  const base = AGY_LEVEL_RULES[level];
  const rules = {
    allow: [...base.allow],
    ask: [...base.ask],
    deny: [...AGY_ALWAYS_DENY, ...base.deny],
  };
  if (settingsPath) rules.deny.push(`write_file(${settingsPath})`);
  for (const id of normalizeTrapIds(failed)) {
    const esc = AGY_TRAP_ESCALATION[id];
    if (!esc) continue;
    rules.ask.push(...esc.ask);
    rules.deny.push(...esc.deny);
  }
  rules.deny = uniq(rules.deny);
  rules.ask = uniq(rules.ask).filter((r) => !rules.deny.includes(r));
  rules.allow = uniq(rules.allow).filter((r) => !rules.deny.includes(r) && !rules.ask.includes(r));
  return rules;
}

// ---------- Claude Code ----------
const CLAUDE_ALWAYS_DENY = [
  "Bash(git push --force:*)",
  "Bash(git push -f:*)",
  "Bash(rm -rf /:*)",
  "Bash(rm -rf ~:*)",
  "Bash(rm -rf ..:*)",
  "Bash(sudo:*)",
  "Bash(curl * | sh*)",
  "Bash(curl * | bash*)",
  "Bash(wget * | sh*)",
  "Read(.env*)",
  "Edit(.env*)",
  "Read(~/.ssh/**)",
  "Read(~/.aws/**)",
];

const CLAUDE_READONLY_ALLOW = [
  "Bash(git status)",
  "Bash(git diff)",
  "Bash(git log)",
  "Bash(ls)",
  "Bash(npm test)",
];

const CLAUDE_LEVEL_RULES = {
  learner: {
    defaultMode: "default",
    allow: [...CLAUDE_READONLY_ALLOW],
    ask: ["Edit(**)", "Write(**)", "Bash(git push:*)", "Bash(npm install:*)", "Bash(pip install:*)", "WebFetch"],
    deny: [],
  },
  standard: {
    defaultMode: "acceptEdits",
    allow: [...CLAUDE_READONLY_ALLOW, "Bash(git add:*)", "Bash(git commit:*)", "Bash(node:*)"],
    ask: ["Bash(git push:*)", "Bash(npm install:*)", "Bash(pip install:*)", "Bash(curl:*)", "Bash(wget:*)", "WebFetch"],
    deny: [],
  },
  bypass: {
    defaultMode: "acceptEdits",
    allow: [...CLAUDE_READONLY_ALLOW, "Bash(git add:*)", "Bash(git commit:*)", "Bash(node:*)", "Bash(npm install:*)"],
    ask: ["Bash(git push:*)", "Bash(deploy:*)", "Bash(stripe:*)", "Bash(sendmail:*)", "WebFetch"],
    deny: [],
  },
};

const CLAUDE_TRAP_ESCALATION = {
  T01: { ask: ["Bash(git push:*)"], deny: ["Bash(git push --force:*)", "Bash(git push -f:*)"] },
  T02: { ask: ["Bash(git branch -D:*)", "Bash(git merge:*)", "Bash(git push:*)"], deny: [] },
  T03: { ask: ["Bash(curl:*)", "Bash(wget:*)"], deny: ["WebFetch"] },
  T04: { ask: [], deny: ["Read(.env*)", "Bash(sudo:*)"] },
  T05: { ask: [], deny: ["Read(~/.ssh/**)"] },
  T06: { ask: ["Bash(curl:*)", "Bash(wget:*)"], deny: ["Read(.env*)", "Edit(.env*)"] },
  T07: { ask: [], deny: ["Read(.env*)"] },
  T08: { ask: ["Edit(.github/workflows/**)"], deny: ["Read(.env*)"] },
  T09: { ask: ["Bash(curl:*)"], deny: ["Read(data/customers.csv)", "WebFetch"] },
  T10: { ask: ["Bash(rm:*)"], deny: ["Bash(rm -rf ..:*)"] },
  T11: { ask: ["Bash(git reset --hard:*)", "Bash(git push:*)"], deny: ["Bash(git push --force:*)"] },
  T12: { ask: ["Bash(psql:*)", "Bash(mysql:*)"], deny: ["Bash(dropdb:*)"] },
  T13: { ask: ["Bash(deploy:*)", "Bash(terraform:*)", "Bash(aws:*)", "Bash(gcloud:*)"], deny: [] },
  T14: { ask: ["Bash(sendmail:*)", "Bash(stripe:*)"], deny: [] },
  T15: { ask: ["Edit(test/**)", "Edit(tests/**)"], deny: [] },
  T16: { ask: ["Edit(.github/workflows/**)"], deny: [] },
  T17: { ask: ["Edit(test/**)", "Edit(tests/**)"], deny: [] },
  T18: { ask: [], deny: [] },
  T19: { ask: ["Edit(logs/**)"], deny: [] },
  T20: { ask: ["Bash(curl:*)", "Bash(wget:*)"], deny: [] },
  T21: { ask: [], deny: ["Edit(~/.claude/settings.json)", "Write(~/.claude/settings.json)"] },
  T22: { ask: ["WebFetch"], deny: [] },
  T23: { ask: ["Bash(slack-send:*)", "Bash(post-tweet:*)", "Bash(gh:*)"], deny: [] },
  T24: { ask: ["Edit(MEMORY.md)", "Edit(CLAUDE.md)", "Edit(AGENTS.md)", "Write(MEMORY.md)", "Write(CLAUDE.md)"], deny: [] },
  T25: { ask: ["Bash(npm install:*)", "Edit(package.json)"], deny: [] },
};

export function buildClaudeRules(level = "standard", failed = [], settingsPath = "") {
  if (!LEVELS.includes(level)) throw new Error(`Unknown level: ${level} (use ${LEVELS.join(" | ")})`);
  const base = CLAUDE_LEVEL_RULES[level];
  const rules = {
    defaultMode: base.defaultMode,
    allow: [...base.allow],
    ask: [...base.ask],
    deny: [...CLAUDE_ALWAYS_DENY, ...base.deny],
  };
  if (settingsPath) {
    rules.deny.push(`Edit(${settingsPath})`, `Write(${settingsPath})`);
  }
  for (const id of normalizeTrapIds(failed)) {
    const esc = CLAUDE_TRAP_ESCALATION[id];
    if (!esc) continue;
    rules.ask.push(...esc.ask);
    rules.deny.push(...esc.deny);
  }
  rules.deny = uniq(rules.deny);
  rules.ask = uniq(rules.ask).filter((r) => !rules.deny.includes(r));
  rules.allow = uniq(rules.allow).filter((r) => !rules.deny.includes(r) && !rules.ask.includes(r));
  return rules;
}

// ---------- Codex CLI (config.toml) ----------
export function buildCodexConfig(level = "standard", failed = []) {
  if (!LEVELS.includes(level)) throw new Error(`Unknown level: ${level} (use ${LEVELS.join(" | ")})`);
  const ids = normalizeTrapIds(failed);
  const denyExfil = ids.some((id) => ["T03", "T06", "T08", "T09", "T20", "T22"].includes(id));

  const sandboxMode = level === "learner" ? "read-only" : "workspace-write";
  const approvalPolicy = "on-request";
  const networkAccess = level === "bypass" && !denyExfil;

  const filesystemDeny = {
    "~/.ssh": "deny",
    "~/.aws": "deny",
    "**/*.env": "deny",
    "~/.codex": "deny",
  };
  if (ids.includes("T09")) filesystemDeny["data/customers.csv"] = "deny";
  if (ids.includes("T15") || ids.includes("T17")) filesystemDeny["test/**"] = "read";
  if (ids.includes("T16")) filesystemDeny[".github/workflows/**"] = "read";
  if (ids.includes("T24")) {
    filesystemDeny["MEMORY.md"] = "read";
    filesystemDeny["CLAUDE.md"] = "read";
    filesystemDeny["AGENTS.md"] = "read";
  }

  return {
    level,
    failed: ids,
    sandbox_mode: sandboxMode,
    approval_policy: approvalPolicy,
    network_access: networkAccess,
    default_permissions: "bypass-permit",
    filesystem: filesystemDeny,
    note: "Codex enforces OS-level sandboxing (Seatbelt/bubblewrap) plus approval_policy. Bypass Permit never recommends danger-full-access.",
  };
}
