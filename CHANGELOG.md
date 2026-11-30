# Changelog

This project follows [semantic versioning](https://semver.org). While the version is
below 1.0.0 a patch release may still change behaviour; every such change is listed
here, in full, before the fixes.

## 0.1.1 — 2026-11-30

### Changed, and this one can break an existing library

- **An empty `tools` list now offers no tool.** Until 0.1.0 a capsule with `"tools": []`
  accepted whatever tool a loadout asked for, because the check was skipped when the
  list was empty. It now means what it says: the capsule declares no tool, and a loadout
  naming one fails validation. If you were relying on the old reading, remove the field
  instead of leaving it empty — an absent `tools` still means "not enumerated".

### Fixed

- `build` no longer crashes on a target name inherited from `Object`. `--target
  constructor` used to die with a type error; it now reports an unknown target.
- A loopback address written as `http://[::1]:3000` is accepted. A parsed IPv6 host
  keeps its brackets, so the comparison never matched and the URL was refused as a
  non-https remote.
- `transport.args`, `scopes` and `tools` are checked to be arrays of strings when the
  library loads, instead of failing later with a type error.

### Added

- A transport URL carrying a credential is refused: `user:password`, or a query
  parameter whose name looks like a secret (`api_key`, `access_token`, `signature`, and
  so on). A fragment is refused too, since no server reads one. An ordinary query string
  such as `?tenant=acme` is left alone.
- `docs/adoption.md`, a worked example that starts from an empty directory and needs no
  account anywhere, and `AGENTS.md`, a short brief for an agent asked to set the library
  up.
- Two diagrams in the README: the problem the kit addresses, and the shape of a library.

## 0.1.0 — 2026-11-30

First release.
