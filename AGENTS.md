# Brief for an agent setting this up

Read `README.md` and `docs/adoption.md` first.

- Node.js 18 or newer. From a checkout, `npm test` must pass before anything else.
- Read an existing MCP configuration only with the user's authorization, and never copy
  a credential value into a capsule: carry the environment variable's name instead.
- Always pass `--root` explicitly, and write generated output to a new file. Never
  overwrite a live client configuration without the user's approval.
- Run `validate` before `build`.
- Treat a capsule as executable configuration, not data: a `stdio` command is run by
  whichever client loads the generated file. Inspect commands and URLs, and do not start
  the example servers — they point at a documentation domain and answer nothing.
- `scopes` and `tools` are declarations checked at generation time, not run-time
  authorization. Do not describe them to the user as a permission boundary.
- The `chatgpt` target is experimental and is not an import format for ChatGPT.
- Confirm client compatibility and server-side permissions independently of this tool.
