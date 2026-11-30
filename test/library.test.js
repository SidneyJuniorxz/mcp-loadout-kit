import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { loadLibrary } from '../src/library.js';
import { build, envTemplate } from '../src/targets.js';

function library({ capsules = {}, profiles = {} }) {
  const root = mkdtempSync(join(tmpdir(), 'loadout-'));
  mkdirSync(join(root, 'capsules'));
  mkdirSync(join(root, 'profiles'));
  for (const [name, body] of Object.entries(capsules)) {
    writeFileSync(join(root, 'capsules', `${name}.json`), JSON.stringify(body));
  }
  for (const [name, body] of Object.entries(profiles)) {
    writeFileSync(join(root, 'profiles', `${name}.json`), JSON.stringify(body));
  }
  const loaded = loadLibrary(root);
  rmSync(root, { recursive: true, force: true });
  return loaded;
}

const remote = {
  id: 'remote',
  name: 'Remote',
  description: 'A remote capsule.',
  transport: { type: 'http', url: 'https://mcp.example.com/remote' },
  auth: { type: 'bearer', tokenEnv: 'REMOTE_TOKEN' },
  scopes: ['data:read', 'data:write'],
  tools: ['read', 'write'],
};

const local = {
  id: 'local',
  name: 'Local',
  description: 'A stdio capsule.',
  transport: { type: 'stdio', command: 'npx', args: ['-y', 'example'] },
  scopes: ['files:read'],
  tools: ['read_file'],
};

test('the shipped library is valid', () => {
  const lib = loadLibrary(new URL('..', import.meta.url).pathname);
  assert.deepEqual(lib.errors, []);
  assert.ok(lib.capsules.size >= 4);
});

test('a literal secret anywhere in a capsule is refused', () => {
  const { errors } = library({
    capsules: { remote: { ...remote, auth: { type: 'bearer', tokenEnv: 'REMOTE_TOKEN', token: 'sk-live-abc123' } } },
  });
  assert.equal(errors.length, 1);
  assert.match(errors[0], /literal secret/);
});

test('a nested literal secret is refused too', () => {
  const { errors } = library({
    capsules: {
      remote: {
        ...remote,
        transport: { type: 'http', url: 'https://mcp.example.com/remote', headers: { authorization: 'Bearer hunter2' } },
      },
    },
  });
  assert.match(errors[0] ?? '', /literal secret/);
});

test('an env reference is accepted where a secret would not be', () => {
  const { errors } = library({
    capsules: {
      remote: {
        ...remote,
        transport: { type: 'http', url: 'https://mcp.example.com/remote', headers: { authorization: '${REMOTE_TOKEN}' } },
      },
    },
  });
  assert.deepEqual(errors, []);
});

test('a plain-http remote transport is refused, localhost is allowed', () => {
  const insecure = library({ capsules: { remote: { ...remote, transport: { type: 'http', url: 'http://mcp.example.com/x' } } } });
  assert.match(insecure.errors[0] ?? '', /https/);

  const loopback = library({ capsules: { remote: { ...remote, transport: { type: 'http', url: 'http://localhost:8080/mcp' } } } });
  assert.deepEqual(loopback.errors, []);
});

test('a profile cannot widen a capsule scope', () => {
  const { errors } = library({
    capsules: { local },
    profiles: { wide: { name: 'wide', capsules: [{ id: 'local', scopes: ['files:read', 'files:write'] }] } },
  });
  assert.match(errors[0] ?? '', /does not offer scope "files:write"/);
});

test('a profile may narrow a capsule scope', () => {
  const { profiles, errors } = library({
    capsules: { remote },
    profiles: { narrow: { name: 'narrow', capsules: [{ id: 'remote', scopes: ['data:read'], tools: ['read'] }] } },
  });
  assert.deepEqual(errors, []);
  assert.deepEqual(profiles.get('narrow').entries[0].scopes, ['data:read']);
});

test('an unknown capsule in a profile is reported', () => {
  const { errors } = library({ capsules: { local }, profiles: { p: { name: 'p', capsules: ['nope'] } } });
  assert.match(errors[0] ?? '', /unknown capsule "nope"/);
});

test('the id must match the file name', () => {
  const { errors } = library({ capsules: { renamed: { ...local, id: 'local' } } });
  assert.match(errors[0] ?? '', /but the file is named/);
});

test('no target ever writes a token value', () => {
  const { profiles } = library({
    capsules: { remote, local },
    profiles: { all: { name: 'all', agentId: 'agent', capsules: ['remote', 'local'] } },
  });
  const profile = profiles.get('all');
  for (const target of ['claude', 'chatgpt', 'generic']) {
    const text = JSON.stringify(build(profile, target).config);
    assert.match(text, /\$\{REMOTE_TOKEN\}/, `${target} should reference the env var`);
    assert.doesNotMatch(text, /sk-|hunter2/, `${target} must not inline a secret`);
  }
});

test('chatgpt skips stdio capsules and says so', () => {
  const { profiles } = library({
    capsules: { remote, local },
    profiles: { all: { name: 'all', capsules: ['remote', 'local'] } },
  });
  const { config, warnings } = build(profiles.get('all'), 'chatgpt');
  assert.equal(config.mcp_servers.length, 1);
  assert.match(warnings.join(' '), /skipped "local"/);
});

test('the env template lists every variable and no values', () => {
  const { profiles } = library({
    capsules: { remote },
    profiles: { p: { name: 'p', capsules: ['remote'] } },
  });
  const text = envTemplate(profiles.get('p'));
  assert.match(text, /^REMOTE_TOKEN=$/m);
});

 test('empty tool declarations cannot be widened', () => {
 const {errors}=library({capsules:{local:{...local,tools:[]}},profiles:{p:{name:'p',capsules:[{id:'local',tools:['read_file']}]}}});
 assert.match(errors[0], /does not offer tool/);
 });
 test('reject unsafe URL components and non-http loopback protocols', () => {
 for(const url of ['ftp://localhost/x','https://user:pass@example.com/x','https://example.com/x?key=example']) {
 const {errors}=library({capsules:{remote:{...remote,transport:{type:'http',url}}}});
 assert.equal(errors.length,1);
 }
 });
 test('reject inherited adapter names', () => {
 assert.throws(()=>build({},'constructor'),/unknown target/);
 });
 test('reject malformed tool arrays', () => {
 const {errors}=library({capsules:{local:{...local,tools:'read_file'}}});
 assert.match(errors[0],/array of strings/);
 });
