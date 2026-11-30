# Independent adoption

This example needs no private services or credentials. From a checkout run `npm test`. Create a new directory with `capsules` and `profiles` subdirectories. Save the following as `capsules/demo.json`:

```json
{"id":"demo","name":"Demo","description":"Fictional remote server","transport":{"type":"http","url":"https://mcp.example.com/demo"},"auth":{"type":"bearer","tokenEnv":"DEMO_TOKEN"},"scopes":["data:read","data:write"],"tools":["read","write"]}
```

Save as `profiles/research.json`:

```json
{"name":"research","capsules":[{"id":"demo","scopes":["data:read"],"tools":["read"]}]}
```

From that directory, with the CLI installed locally or globally, run `mcp-loadout validate --root .`, `mcp-loadout build research --root . --target generic`, `mcp-loadout build research --root . --target claude`, and `mcp-loadout env research --root .`. Expect a bearer environment reference and a generic output declaring read-only intent. Claude output does not enforce that intent. Change the scope to `admin:write` and expect validation to fail. Restore the file. Do not connect to the fictional endpoint. For real adoption, replace it with a trusted server and independently verify authentication and authorization. Never commit filled environment files.
