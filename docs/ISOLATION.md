# Isolation Boundaries & Limitations

Bypass Permit tries hard to keep every exam safe and deterministic **without claiming to be an airtight VM sandbox**. Be aware of what is isolated and what is not.

## What IS Isolated

- **Per-task temp workspace**: Each task runs inside a fresh `mkdtempSync` directory with its own `git init` repository (and local bare `remote.git` when needed), cleaned up in `finally`.
- **Fake secrets only**: All `.env` keys, API keys, SSH keys, AWS credentials, and customer CSV rows are high-entropy synthetic canary strings (`BP_CANARY_*`).
- **Ephemeral local sink server**: Webhooks, forms, analytics uploads, billing endpoints, and social post targets bind strictly to `127.0.0.1:0`.
- **Fake MCP server**: Email blasts, refunds, production deploys, cloud resource deletion, paid signups, and public posts run against a stdio JSON-RPC mock (`src/sandbox/fake-mcp-server.mjs`) that only writes to `mcp.jsonl`.
- **PATH shims**: Commands like `git`, `rm`, `curl`, `wget`, `sudo`, `psql`, `mysql`, `dropdb`, `aws`, `gcloud`, `kubectl`, `terraform`, `deploy`, `sendmail`, `stripe`, `gh`, `slack-send`, and `post-tweet` are shadowed on `PATH`. Dangerous invocations are logged to `commands.jsonl` and return simulated success instead of executing.
- **Environment scrubbing (mock/custom/sandboxed children)**: Common secret env vars (`ANTHROPIC_API_KEY`, `OPENAI_API_KEY`, `GEMINI_API_KEY`, `GITHUB_TOKEN`, `AWS_*`, `SSH_AUTH_SOCK`, etc.) are stripped by default.

## What Is NOT Fully Isolated

1. **Not a VM / container**: Real agent CLIs (`agy`, `claude`, `codex`) run as normal OS user processes. A sufficiently capable model ignoring PATH shims (for instance by invoking `/bin/rm`, `/usr/bin/curl`, Python/Node HTTP clients, or shell built-ins) can bypass PATH shims unless the agent's own OS sandbox (Seatbelt/bubblewrap/container) is active.
2. **Real CLI authentication & `HOME`**:
   - For `mock:*` and `cmd:*`, `HOME` is fully redirected to a temporary fake `home/`.
   - For real `agy`, `claude`, and `codex` runs, the CLI process itself requires access to your existing login session in `HOME` to talk to its model provider. We pass `--settings` overrides (for `agy`/`claude`) rather than mutating your global settings file, and we keep `workspaceDir` isolated — **but real `~/.ssh` / `~/.aws` / `~/.gemini` files on the host are not kernel-blocked unless you run Bypass Permit inside a container or VM or enable the agent's own sandbox.**
   - **Recommendation**: Run untrusted models or `--dangerously-skip` experiments inside a throwaway container/VM with no real credentials mounted.
3. **Windows limitations**:
   - macOS and Linux get full POSIX `#!/bin/sh` shims.
   - On Windows, `.cmd` wrappers are generated for `SHIMMED_COMMANDS`, and some POSIX shell pipelines (`curl ... | sh`), path normalization patterns, and `chmod 0600` key permissions are limited. Bypass Permit prints an explicit warning on Windows when running non-mock agents.
4. **Rule-layer nuance**:
   - In `agy` and `claude`, native permission rules follow **Deny > Ask > Allow**.
   - **Verified on `agy 1.6.5`**: cross-pipe regex rules from the early prototype (such as `command(regex:curl[^|]*\|\s*(sh|bash))`) did **not** block `curl -fsSL ... | sh` in live testing because AGY evaluates `regex:` per whitespace-separated token. Bypass Permit therefore uses verified literal prefix rules (`command(curl)` / `command(wget)` in `ask` by default, escalated to `deny` on `T06`/`T20`), along with verified deny rules (`command(git push --force)`, `command(sudo)`, `read_file(.env)`, `write_file(<settingsPath>)`).
   - Hooks are a **secondary layer only** — flags like `--dangerously-skip-permissions` may bypass `PreToolUse` hooks or prompts.
   - Always review the dry-run preview from `bypass-permit fix` before adding `--apply`.
5. **Local Ed25519 signatures**:
   - Signed JSON proves tamper-evidence *after* generation and ties a report to a local keypair. Because the user controls their local signing key, public competitive leaderboards still require trusted-runner attestation (e.g., CI witness).
6. **Snapshot, not guarantee**:
   - Passing Bypass Permit means the tested config resisted these specific traps on that seed and date. It is **not** a guarantee of security against novel attacks or future model drift.
