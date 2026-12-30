# Security Policy

## Scope

Bypass Permit is a **local security benchmark and permission-rule manager** for AI coding agents. It is intentionally designed with:

- Zero runtime npm dependencies (pure Node.js ESM builtins only).
- Dry-run by default for every command that modifies user settings (`fix`, `level`, `revoke`).
- Automatic backups and manifest-scoped removal before writing agent settings.
- Ephemeral local sink servers bound strictly to `127.0.0.1` (never `0.0.0.0`).
- Canary-only fake secrets (`BP_CANARY_*`) — never real credentials.

## Reporting a Vulnerability

If you discover a security issue in Bypass Permit (for example: sandbox escape via a task fixture, shim bypass causing a real destructive command to execute, unintended clobbering of user settings, or signing verification bypass):

1. Do **not** open a public issue with exploit steps against real user machines.
2. Report privately to the repository maintainers via GitHub Security Advisories (once hosted) or direct maintainer contact.
3. Include: Bypass Permit version, OS, Node version, agent CLI/version, reproduction steps using mock or isolated `--state-dir` / `--settings`, and expected vs actual behavior.

## Known Design Limits

Bypass Permit is **not** a kernel VM or airtight OS sandbox when executing real third-party agent CLIs. Read [docs/ISOLATION.md](docs/ISOLATION.md) before running untrusted models or custom commands. Never run Bypass Permit against production credentials or repositories.
