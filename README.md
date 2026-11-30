# MCP Loadout Kit

Describe each MCP server once, as a **capsule**. Group capsules into a **loadout** for
one agent. Generate the config file whatever client expects — Claude, ChatGPT, or your
own runner — with per-agent scopes, and with no secret anywhere in the output.

If you run more than two or three MCP servers across more than one client, you are
currently keeping the same server details in several hand-edited JSON files, each with a
token pasted into it. This replaces that with one library and one command.

```bash
npx mcp-loadout list
npx mcp-loadout build research --target claude > ~/.claude/mcp.json
npx mcp-loadout env research > .env.example
```

## The idea

A **capsule** is one MCP server described once: how to reach it, what it can do, which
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

A **loadout** is the set one agent gets, and it may only ever *narrow* what a capsule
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

That tracker capsule can open and comment on issues. This loadout cannot — and if you
ask for a scope the capsule does not offer, `validate` refuses the library instead of
generating a config that quietly grants it.

## Targets

| Target | Produces | Notes |
| --- | --- | --- |
| `claude` | `{ "mcpServers": … }` | stdio and http; token as `${ENV}` in a header |
| `chatgpt` | `{ "mcp_servers": [ … ] }` | remote only — stdio capsules are reported and skipped |
| `generic` | the resolved loadout | for your own runner or for diffing two loadouts |

A capsule a client cannot run is never dropped in silence. It is skipped with a line on
stderr saying why, so the generated file never looks complete when it is not.

## Secrets

Two rules, both enforced by `validate` and covered by tests:

1. **A capsule may not hold a literal secret**, at any depth. A field named `token`,
   `secret`, `password`, `api_key`, `authorization` or similar must contain an
   environment reference such as `${WEATHER_MCP_TOKEN}`. A library that breaks this rule
   fails to load.
2. **No target writes a value.** Every generated config references `${ENV_VAR}`; the
   client reads the value from the environment at run time. `mcp-loadout env <profile>`
   prints a matching `.env.example`.

A remote transport must be `https`, unless it is `localhost`.

## Commands

```
mcp-loadout list [--category <name>]      list the capsules in the library
mcp-loadout validate                      check every capsule and profile
mcp-loadout build <profile> [--target …]  print the client config
mcp-loadout env <profile>                 print a .env.example for the profile

  --root <dir>   library root (default: the current directory, then this package)
  --out <file>   write to a file instead of stdout
```

## Your own library

The capsules shipped here are examples and point at nothing real. Start your own:

```bash
mkdir -p capsules profiles
cp node_modules/mcp-loadout-kit/capsules/example-weather.json capsules/my-server.json
# edit it, rename the id to match the file name, then:
npx mcp-loadout validate
```

`validate` in CI is the point: it catches a widened scope or a pasted token before the
config reaches an agent.

## What this is not

It does not run an MCP server, proxy traffic, or hold credentials. It generates config
files. Authentication is between your client and your servers, exactly as before.

## License

MIT — see [LICENSE](LICENSE).
