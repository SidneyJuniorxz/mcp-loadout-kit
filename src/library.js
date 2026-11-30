import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { basename, extname, join } from 'node:path';

const ID = /^[a-z0-9][a-z0-9-]*$/;
const SCOPE = /^[a-z0-9-]+:[a-z0-9-]+$/;
const ENV_NAME = /^[A-Z][A-Z0-9_]*$/;

// Field names that must never hold a literal value in a committed capsule.
// A capsule points at an environment variable; it never carries the value.
const SECRET_KEYS = /^(token|secret|password|passwd|api_?key|authorization|bearer|credential|private_?key)$/i;
// Query parameter names are matched loosely, because a credential travels as
// access_token or apikey as often as it does as token.
const SECRET_QUERY = /(^|[_\-.])(api[_-]?key|key|token|secret|password|passwd|auth|authorization|credential|signature|sig)([_\-.]|$)/i;

class Issue extends Error {
  constructor(where, message) {
    super(`${where}: ${message}`);
    this.where = where;
  }
}

function readJson(path) {
  try {
    return JSON.parse(readFileSync(path, 'utf8'));
  } catch (err) {
    throw new Issue(basename(path), `invalid JSON — ${err.message}`);
  }
}

function listJson(dir) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((f) => extname(f) === '.json')
    .sort()
    .map((f) => join(dir, f));
}

/**
 * Refuse any literal secret anywhere in a capsule, at any depth.
 * This is what keeps a published library publishable.
 */
function assertNoLiteralSecrets(value, where, path = []) {
  if (Array.isArray(value)) {
    value.forEach((v, i) => assertNoLiteralSecrets(v, where, [...path, i]));
    return;
  }
  if (value === null || typeof value !== 'object') return;

  for (const [key, v] of Object.entries(value)) {
    const at = [...path, key].join('.');
    if (SECRET_KEYS.test(key) && typeof v === 'string' && !isEnvRef(v)) {
      throw new Issue(where, `field "${at}" holds a literal secret; use an env reference like \${MY_TOKEN}`);
    }
    assertNoLiteralSecrets(v, where, [...path, key]);
  }
}

export function isEnvRef(value) {
  return typeof value === 'string' && /^\$\{[A-Z][A-Z0-9_]*\}$/.test(value);
}

export function envRef(name) {
  return `\${${name}}`;
}

function validateCapsule(raw, file) {
  const where = basename(file);
  const expectedId = basename(file, '.json');

  if (!ID.test(raw.id ?? '')) throw new Issue(where, '"id" must be lowercase letters, digits and dashes');
  if (raw.id !== expectedId) throw new Issue(where, `"id" is "${raw.id}" but the file is named "${expectedId}.json"`);
  if (!raw.name) throw new Issue(where, '"name" is required');
  if (!raw.description) throw new Issue(where, '"description" is required');

  assertNoLiteralSecrets(raw, where);

  for (const key of ['scopes', 'tools']) {
    if (raw[key] !== undefined && (!Array.isArray(raw[key]) || raw[key].some(v => typeof v !== 'string'))) throw new Issue(where, `${key} must be an array of strings`);
  }
  const t = raw.transport;
  if (!t || typeof t !== 'object') throw new Issue(where, '"transport" is required');

  if (t.type === 'stdio') {
    if (!t.command) throw new Issue(where, 'a stdio transport needs "command"');
    if (t.args !== undefined && (!Array.isArray(t.args) || t.args.some(v => typeof v !== 'string'))) throw new Issue(where, '"transport.args" must be an array');
  } else if (t.type === 'http') {
    let url;
    try {
      url = new URL(t.url);
    } catch {
      throw new Issue(where, `"transport.url" is not a URL: ${t.url}`);
    }
    const local = url.hostname === 'localhost' || url.hostname === '127.0.0.1' || url.hostname === '[::1]';
    if (url.username || url.password) throw new Issue(where, 'transport URL must not carry credentials');
    for (const name of url.searchParams.keys()) {
      if (SECRET_QUERY.test(name)) throw new Issue(where, `transport URL carries a secret in the query: "${name}"`);
    }
    if (url.hash) throw new Issue(where, 'transport URL must not carry a fragment');
    if (url.protocol !== 'https:' && !(local && url.protocol === 'http:')) {
      throw new Issue(where, 'a remote transport must use https');
    }
  } else {
    throw new Issue(where, '"transport.type" must be "stdio" or "http"');
  }

  if (raw.auth) {
    if (raw.auth.type !== 'bearer' && raw.auth.type !== 'oauth' && raw.auth.type !== 'none') {
      throw new Issue(where, '"auth.type" must be "bearer", "oauth" or "none"');
    }
    if (raw.auth.type === 'bearer' && !ENV_NAME.test(raw.auth.tokenEnv ?? '')) {
      throw new Issue(where, 'bearer auth needs "auth.tokenEnv" naming an environment variable');
    }
  }

  for (const scope of raw.scopes ?? []) {
    if (!SCOPE.test(scope)) throw new Issue(where, `scope "${scope}" must look like "area:action"`);
  }

  for (const [name, spec] of Object.entries(raw.env ?? {})) {
    if (!ENV_NAME.test(name)) throw new Issue(where, `env var "${name}" must be UPPER_SNAKE_CASE`);
    if (spec && typeof spec === 'object' && 'value' in spec) {
      throw new Issue(where, `env var "${name}" must describe the variable, not carry its value`);
    }
  }

  return {
    id: raw.id,
    name: raw.name,
    category: raw.category ?? 'uncategorised',
    description: raw.description,
    transport: t,
    auth: raw.auth ?? { type: 'none' },
    scopes: raw.scopes ?? [],
    tools: raw.tools ?? [],
    toolsEnumerated: raw.tools !== undefined,
    env: raw.env ?? {},
    homepage: raw.homepage,
  };
}

function validateProfile(raw, file, capsules) {
  const where = basename(file);
  const expectedName = basename(file, '.json');

  if (raw.name !== expectedName) throw new Issue(where, `"name" is "${raw.name}" but the file is "${expectedName}.json"`);
  if (!Array.isArray(raw.capsules) || raw.capsules.length === 0) {
    throw new Issue(where, '"capsules" must list at least one capsule');
  }
  if (raw.agentId && !ID.test(raw.agentId)) throw new Issue(where, '"agentId" must be lowercase letters, digits and dashes');

  const entries = raw.capsules.map((entry) => {
    const ref = typeof entry === 'string' ? { id: entry } : entry;
    const capsule = capsules.get(ref.id);
    if (!capsule) throw new Issue(where, `unknown capsule "${ref.id}"`);

    // A profile may only narrow what the capsule offers, never widen it.
    const granted = ref.scopes ?? capsule.scopes;
    for (const scope of granted) {
      if (!capsule.scopes.includes(scope)) {
        throw new Issue(where, `capsule "${ref.id}" does not offer scope "${scope}"`);
      }
    }

    const tools = ref.tools ?? capsule.tools;
    if (!Array.isArray(granted) || !Array.isArray(tools) || [...granted, ...tools].some(v => typeof v !== 'string')) throw new Issue(where, 'profile scopes and tools must be arrays of strings');
    for (const tool of tools) {
      if (capsule.toolsEnumerated && !capsule.tools.includes(tool)) {
        throw new Issue(where, `capsule "${ref.id}" does not offer tool "${tool}"`);
      }
    }

    return { capsule, scopes: granted, tools };
  });

  return {
    name: raw.name,
    description: raw.description ?? '',
    agentId: raw.agentId ?? raw.name,
    entries,
  };
}

export function loadLibrary(root = process.cwd()) {
  const capsules = new Map();
  const profiles = new Map();
  const errors = [];

  for (const file of listJson(join(root, 'capsules'))) {
    try {
      const capsule = validateCapsule(readJson(file), file);
      capsules.set(capsule.id, capsule);
    } catch (err) {
      errors.push(err.message);
    }
  }

  for (const file of listJson(join(root, 'profiles'))) {
    try {
      const profile = validateProfile(readJson(file), file, capsules);
      profiles.set(profile.name, profile);
    } catch (err) {
      errors.push(err.message);
    }
  }

  return { capsules, profiles, errors };
}

/** Every environment variable a profile needs, with where it came from. */
export function requiredEnv(profile) {
  const out = new Map();
  for (const { capsule } of profile.entries) {
    if (capsule.auth.type === 'bearer') {
      out.set(capsule.auth.tokenEnv, { capsule: capsule.id, purpose: 'bearer token' });
    }
    for (const [name, spec] of Object.entries(capsule.env)) {
      out.set(name, { capsule: capsule.id, purpose: spec?.description ?? 'required by this capsule' });
    }
  }
  return out;
}
