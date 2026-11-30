# MCP Loadout Kit

[![ci](https://github.com/SidneyJuniorxz/mcp-loadout-kit/actions/workflows/ci.yml/badge.svg)](https://github.com/SidneyJuniorxz/mcp-loadout-kit/actions/workflows/ci.yml)
[![npm](https://img.shields.io/npm/v/mcp-loadout-kit?color=cb3837&logo=npm)](https://www.npmjs.com/package/mcp-loadout-kit)

<p align="center">
  <img src="https://raw.githubusercontent.com/SidneyJuniorxz/mcp-loadout-kit/main/assets/demo.svg" alt="Listing capsules, building a Claude config whose token stays an environment reference, and validate refusing both a widened scope and a pasted secret." width="840">
</p>

Describe each MCP server once, as a **capsule**. Group capsules into a **loadout** for
one agent. Generate the config file a client expects — with per-agent scopes written
down, and generated bearer credentials represented by environment references.

If you run more than two or three MCP servers across more than one client, you are
currently keeping the same server details in several hand-edited JSON files, each with a
token pasted into it. This replaces that with one library and one command.

<p align="center">
  <img src="https://raw.githubusercontent.com/SidneyJuniorxz/mcp-loadout-kit/main/assets/problem.svg" alt="Before: the same MCP server written by hand into three client configuration files, each with a live token pasted in. After: the server described once in a capsule that names an environment variable instead of holding the token, and one command writing a config per client, the token left as a reference in all of them." width="840">
</p>

```bash
npx mcp-loadout-kit list
npx mcp-loadout-kit build research --target claude
npx mcp-loadout-kit env research > .env.example
```

After a global or local install the shorter `mcp-loadout` command is also available.
Use the full `mcp-loadout-kit` name with `npx`, so that npx resolves this package.

## What this does, and what it does not

This is a **configuration generator**. It reads a library you control and writes JSON.

- It does **not** run an MCP server, proxy any traffic, or hold any credential.
- The `scopes` and `tools` in a capsule are a **declaration of intent**: a record of what
  you mean a given agent to have. They are checked when the config is generated.
  **Nothing here enforces them at run time.** Whether a token is actually limited to
  `issues:read` is decided by the server that issued it and the client that presents it.
  Treat this as documentation and lint, never as an access-control layer.
- The secret check looks for **field names** that conventionally hold credentials and
  insists they carry an `${ENV_VAR}` reference. It is not a general secret scanner: a
  token pasted into a `description`, a URL or any other free-text field will pass. Run a
  real scanner such as `gitleaks` or GitHub secret scanning over your library as well.

## Configuration as code

```mermaid
flowchart LR
  subgraph Before["Before: duplicated configuration"]
    S1[GitHub] --> A1[Agent A config]
    S1 --> A2[Agent B config]
    S2[Database] --> A1
    S2 --> A2
  end
  subgraph After["After: reusable configuration"]
    G[GitHub capsule] --> L[Capsule library]
    D[Database capsule] --> L
    L --> P1[Development loadout]
    L --> P2[Research loadout]
    P1 --> C1[Client config A]
    P2 --> C2[Client config B]
  end
```

The arrows represent configuration generation, not runtime network traffic.
Claude output does not enforce declared scopes or tool restrictions. An empty
tool list declares no tools; it is not a runtime deny policy.

See [independent adoption example](docs/adoption.md) and [agent instructions](AGENTS.md).

## The idea

<p align="center">
  <img src="https://raw.githubusercontent.com/SidneyJuniorxz/mcp-loadout-kit/main/assets/concept.svg" alt="Three steps. One: a library of capsule files describing each server and profile files grouping them per agent. Two: one build command, which checks that a profile only narrows the scopes a capsule offers and that no credential field holds a literal value. Three: the generated output for Claude, ChatGPT and a generic shape, plus an env file of variable names with no values." width="840">
</p>

A capsule is one MCP server described once: how to reach it, what it can do, which
scopes it offers, and the name of the environment variable holding its token — never the
token.

```json
{
  "id": "example-weather",
  "name": "Weather",
  "category": "data",
  "description": "Forecast and current conditions for a place, over a remote server.",
  "transport": { "type": "http", "url": "https://mcp.example.com/weather" },
  "auth": { "type": "bearer", "tokenEnv": "WEATHER_MCP_TOKEN" },
  "scopes": ["weather:read"],
  "tools": ["current_conditions", "forecast"]
}
```

A loadout is the set one agent gets, and it may only ever *narrow* what a capsule
offers:

```json
{
  "name": "research",
  "agentId": "research-agent",
  "capsules": [
    { "id": "example-notes", "scopes": ["notes:read", "notes:write"] },
    { "id": "example-tracker", "scopes": ["issues:read"], "tools": ["search_issues", "get_issue"] }
  ]
}
```

That tracker capsule declares it can open and comment on issues. This loadout declares
it will not — and asking for a scope the capsule does not list makes `validate` refuse
the library, instead of generating a config that quietly claims it.

## Targets

| Target | Produces | Status |
| --- | --- | --- |
| `claude` | `{ "mcpServers": … }` | Matches the documented shape used by Claude Code and Claude Desktop: `command`/`args`/`env` for stdio, `type`/`url`/`headers` for remote. |
| `chatgpt` | `{ "mcp_servers": [ … ] }` | **Experimental.** A JSON description of the remote servers in a loadout, for your own scripting. ChatGPT connectors are configured in its UI, and it does not read this file. Verify before relying on it. |
| `generic` | the resolved loadout | This project's own normalised output, for a custom runner or for diffing two loadouts. |

A capsule a target cannot express is never dropped in silence: it is skipped with a line
on stderr saying why, so the generated file never looks complete when it is not. The
`chatgpt` target skips stdio capsules for that reason.

New adapters are welcome — see [CONTRIBUTING.md](CONTRIBUTING.md).

## Secrets

Two rules, both applied when the library loads and covered by tests:

1. **A capsule may not hold a literal secret** in a conventionally named field. A field
   named `token`, `secret`, `password`, `api_key`, `authorization` or similar must
   contain a reference such as `${WEATHER_MCP_TOKEN}`, at any depth. A library that
   breaks this rule fails to load. See the limits noted above.
2. **Generated bearer credentials use references.** Adapters reference `${ENV_VAR}`; the
   client reads the value from the environment at run time.
   `mcp-loadout-kit env <profile>` prints a matching `.env.example`.

Remote URLs must use HTTPS; HTTP is permitted only on loopback. URL credentials, queries and fragments are rejected. Use only trusted capsules: stdio commands may execute code when loaded by a client.

## Commands

```
mcp-loadout-kit list [--category <name>]      list the capsules in the library
mcp-loadout-kit validate                      check every capsule and profile
mcp-loadout-kit build <profile> [--target …]  print the client config
mcp-loadout-kit env <profile>                 print a .env.example for the profile

  --root <dir>   library root (default: the current directory, then this package)
  --out <file>   write to a file instead of stdout
```

## Your own library

The capsules shipped here are examples. They point at `mcp.example.com`, a domain
reserved for documentation that resolves to nothing. Start your own library beside them:

```bash
mkdir -p capsules profiles
# write capsules/my-server.json, with "id" matching the file name
npx mcp-loadout-kit validate
```

Running `validate` in CI is the point: it catches a widened scope or a pasted token
before the config reaches an agent.

## Requirements

Node.js 18 or newer. No runtime dependencies. Tested on 18, 20 and 22.

## Security

Please report vulnerabilities privately — see [SECURITY.md](SECURITY.md).

## Who maintains this

Sidney Junior — SVS Soluções, Brazil.

- [AdaZap Cloud](https://adazapcloud.svssolucoes.com.br) — a WhatsApp assistant that
  organises conversations, transcribes audio and drafts replies;
  [the portal](https://adazapcloud.svssolucoes.com.br/portal) is where an account is
  created and WhatsApp is connected to it.
- [Reploid X.0](https://reploidxz.svssolucoes.com.br) — an independent bilingual journal
  on science, technology and philosophy, where the practical guides are published.

Neither depends on this kit, and this kit depends on neither.

## License

MIT — see [LICENSE](LICENSE).
