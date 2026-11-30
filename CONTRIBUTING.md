# Contributing

Thanks for looking. This project is small on purpose, and contributions that keep it
small are the most welcome ones.

## Getting set up

```bash
git clone https://github.com/SidneyJuniorxz/mcp-loadout-kit.git
cd mcp-loadout-kit
node src/cli.js validate
node --test test/*.test.js
```

There are no dependencies to install and no build step. Node.js 18 or newer.

## What is especially welcome

- **New target adapters.** A client that reads a config file this kit does not yet
  write. Open an issue first describing the format and linking its documentation, so the
  adapter can be marked verified rather than experimental.
- **Reproducible bug reports.** A capsule or profile that validates when it should not,
  or the reverse, is the most useful thing you can send.
- **Documentation.** Especially anywhere the README overstates what the tool does.

## What is out of scope

This generates configuration. It will not grow into something that runs servers, proxies
requests, stores credentials or enforces authorisation at run time. Those belong to your
client and your servers. Proposals in that direction will be declined, with thanks.

## House rules for a change

- A behaviour change comes with a test. `test/library.test.js` shows the pattern: build
  a throwaway library on disk, load it, assert on the result.
- Keep it dependency-free. A runtime dependency needs a strong argument.
- An adapter that cannot express a capsule must skip it with a warning on stderr, never
  drop it silently.
- Never commit a real server address, token or private capsule. The example capsules
  point at `mcp.example.com`, which resolves to nothing — keep new examples there.

## Commit messages

Conventional-ish and in English: `fix(ci): …`, `feat(targets): …`, `docs: …`. The
subject says what changed; the body says why.

## Security

Do not open a public issue for a vulnerability — see [SECURITY.md](SECURITY.md).

## The README demo

`assets/demo.svg` is generated, not hand-drawn. Every line in it is literal CLI output.
If you change behaviour that appears there, run the commands, paste the new output into
`tools/make-demo.mjs`, and regenerate:

```bash
node tools/make-demo.mjs
```

It animates only when the viewer has not asked for reduced motion; otherwise it shows a
single still frame.
