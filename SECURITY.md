# Security policy

## Reporting a vulnerability

**Please do not open a public issue for a security problem.**

Report it privately through GitHub:
[open a private security advisory](https://github.com/SidneyJuniorxz/mcp-loadout-kit/security/advisories/new).
Private vulnerability reporting is enabled on this repository, so the report stays
visible only to you and the maintainers.

Please include what you can: the affected version, a capsule or profile that reproduces
it, what you expected, and what happened. A first reply should come within a few days.
Once a fix is out, you will be credited in the advisory unless you prefer otherwise.

## Supported versions

This project is at `0.x`. Fixes go to the latest released version only.

## Scope

What counts as a vulnerability here, given that this tool only generates files:

- A generated config that contains a secret value rather than an `${ENV_VAR}` reference.
- A library that loads despite declaring a scope or tool the capsule does not offer.
- Path traversal, command injection or arbitrary file writes through `--root`, `--out`
  or a crafted capsule.
- A target that silently emits a capsule the client cannot run, or silently drops one.

What does not count, and why:

- **Scopes are not enforced at run time.** They are a declaration recorded in the config.
  Actual authorisation is the responsibility of the MCP server that issues the token and
  the client that presents it. A server honouring a token beyond its declared scope is
  not a flaw in this tool.
- **The secret check is name-based, not a scanner.** It requires conventionally named
  credential fields to hold an environment reference. A secret pasted into a free-text
  field such as `description` will pass. Run `gitleaks` or GitHub secret scanning over
  your library too.
- Anything about a third-party MCP server, or about the example capsules, which point at
  a documentation domain that resolves to nothing.
