#!/usr/bin/env node
import { writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadLibrary } from './library.js';
import { build, envTemplate, TARGETS } from './targets.js';

const PACKAGE_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

const USAGE = `mcp-loadout — build MCP client config from a capsule library

  mcp-loadout list [--category <name>]      list the capsules in the library
  mcp-loadout validate                      check every capsule and profile
  mcp-loadout build <profile> [options]     print the client config
  mcp-loadout env <profile>                 print a .env.example for the profile

Options
  --target <claude|chatgpt|generic>   client to build for (default: claude)
  --root <dir>                        library root (default: cwd, then the package)
  --out <file>                        write to a file instead of stdout

Generated bearer credentials reference environment variables; a token is emitted as
\${ENV_VAR} and read from the environment by the client.
`;

function parseArgs(argv) {
  const positional = [];
  const flags = {};
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg.startsWith('--')) {
      const key = arg.slice(2);
      const next = argv[i + 1];
      if (next === undefined || next.startsWith('--')) flags[key] = true;
      else flags[key] = argv[++i];
    } else positional.push(arg);
  }
  return { positional, flags };
}

function resolveLibrary(flags) {
  const roots = flags.root ? [resolve(flags.root)] : [process.cwd(), PACKAGE_ROOT];
  for (const root of roots) {
    const lib = loadLibrary(root);
    if (lib.capsules.size || lib.errors.length) return { ...lib, root };
  }
  return { capsules: new Map(), profiles: new Map(), errors: [], root: roots[0] };
}

function die(message) {
  console.error(`error: ${message}`);
  process.exit(1);
}

function emit(text, flags) {
  if (flags.out) {
    writeFileSync(resolve(flags.out), text.endsWith('\n') ? text : `${text}\n`);
    console.error(`wrote ${resolve(flags.out)}`);
  } else {
    process.stdout.write(text.endsWith('\n') ? text : `${text}\n`);
  }
}

function requireProfile(lib, name) {
  if (!name) die('name a profile — see `mcp-loadout list`');
  const profile = lib.profiles.get(name);
  if (!profile) die(`unknown profile "${name}" — have: ${[...lib.profiles.keys()].join(', ') || 'none'}`);
  return profile;
}

const { positional, flags } = parseArgs(process.argv.slice(2));
const [command, argument] = positional;

if (!command || flags.help || command === 'help') {
  process.stdout.write(USAGE);
  process.exit(0);
}

const lib = resolveLibrary(flags);

if (command === 'validate') {
  for (const error of lib.errors) console.error(`  ✗ ${error}`);
  if (lib.errors.length) die(`${lib.errors.length} problem(s) in ${lib.root}`);
  console.log(`ok — ${lib.capsules.size} capsule(s), ${lib.profiles.size} profile(s) in ${lib.root}`);
  process.exit(0);
}

if (lib.errors.length) {
  for (const error of lib.errors) console.error(`  ✗ ${error}`);
  die('the library has problems — run `mcp-loadout validate`');
}

if (command === 'list') {
  const capsules = [...lib.capsules.values()].filter(
    (c) => !flags.category || c.category === flags.category,
  );
  if (!capsules.length) die('no capsules found');
  for (const capsule of capsules) {
    const scopes = capsule.scopes.length ? ` [${capsule.scopes.join(' ')}]` : '';
    console.log(`${capsule.id.padEnd(22)} ${capsule.category.padEnd(14)} ${capsule.transport.type.padEnd(6)}${scopes}`);
    console.log(`${' '.repeat(22)} ${capsule.description}`);
  }
  console.log(`\nprofiles: ${[...lib.profiles.keys()].join(', ') || 'none'}`);
  process.exit(0);
}

if (command === 'build') {
  const profile = requireProfile(lib, argument);
  const target = flags.target ?? 'claude';
  if (!Object.hasOwn(TARGETS, target)) die(`unknown target "${target}" — try ${Object.keys(TARGETS).join(', ')}`);
  const { config, warnings } = build(profile, target);
  for (const warning of warnings) console.error(`  ! ${warning}`);
  emit(JSON.stringify(config, null, 2), flags);
  process.exit(0);
}

if (command === 'env') {
  emit(envTemplate(requireProfile(lib, argument)), flags);
  process.exit(0);
}

die(`unknown command "${command}"`);
