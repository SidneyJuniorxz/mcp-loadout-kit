import { envRef, requiredEnv } from './library.js';

/**
 * A target turns a profile into the config file one MCP client expects.
 * Every target follows the same two rules:
 *   1. a secret is written as ${ENV_VAR}, never as its value;
 *   2. a capsule the client cannot run is skipped with a warning, not silently dropped.
 */

function headersFor(capsule, agentId) {
  const headers = {};
  if (capsule.auth.type === 'bearer') {
    headers.Authorization = `Bearer ${envRef(capsule.auth.tokenEnv)}`;
  }
  if (agentId) headers['X-Agent-Id'] = agentId;
  return headers;
}

function envBlock(capsule) {
  const env = {};
  for (const name of Object.keys(capsule.env)) env[name] = envRef(name);
  return Object.keys(env).length ? env : undefined;
}

function claude(profile) {
  const mcpServers = {};
  for (const { capsule } of profile.entries) {
    if (capsule.transport.type === 'stdio') {
      mcpServers[capsule.id] = {
        command: capsule.transport.command,
        args: capsule.transport.args ?? [],
        ...(envBlock(capsule) ? { env: envBlock(capsule) } : {}),
      };
    } else {
      const headers = headersFor(capsule, profile.agentId);
      mcpServers[capsule.id] = {
        type: 'http',
        url: capsule.transport.url,
        ...(Object.keys(headers).length ? { headers } : {}),
      };
    }
  }
  return { config: { mcpServers }, warnings: [] };
}

function chatgpt(profile) {
  const warnings = [];
  const servers = [];
  for (const { capsule, tools } of profile.entries) {
    if (capsule.transport.type !== 'http') {
      warnings.push(`skipped "${capsule.id}": ChatGPT connectors reach remote servers only, and this capsule runs over stdio`);
      continue;
    }
    if (capsule.auth.type === 'oauth') {
      warnings.push(`"${capsule.id}" uses OAuth — add it in the ChatGPT UI so it can run the authorisation flow`);
    }
    servers.push({
      name: capsule.id,
      description: capsule.description,
      server_url: capsule.transport.url,
      ...(capsule.auth.type === 'bearer' ? { authorization: envRef(capsule.auth.tokenEnv) } : {}),
      ...(tools.length ? { allowed_tools: tools } : {}),
    });
  }
  return { config: { mcp_servers: servers }, warnings };
}

function generic(profile) {
  return {
    config: {
      agentId: profile.agentId,
      profile: profile.name,
      capsules: profile.entries.map(({ capsule, scopes, tools }) => ({
        id: capsule.id,
        transport: capsule.transport,
        auth:
          capsule.auth.type === 'bearer'
            ? { type: 'bearer', token: envRef(capsule.auth.tokenEnv) }
            : capsule.auth,
        scopes,
        tools,
      })),
    },
    warnings: [],
  };
}

export const TARGETS = { claude, chatgpt, generic };

export function build(profile, target) {
  const fn = TARGETS[target];
  if (!Object.hasOwn(TARGETS, target) || typeof fn !== 'function') throw new Error(`unknown target "${target}" — try ${Object.keys(TARGETS).join(', ')}`);
  return fn(profile);
}

export function envTemplate(profile) {
  const lines = [
    `# Environment for the "${profile.name}" loadout.`,
    '# Fill these in locally. Never commit the filled-in file.',
    '',
  ];
  for (const [name, { capsule, purpose }] of requiredEnv(profile)) {
    lines.push(`# ${capsule}: ${purpose}`);
    lines.push(`${name}=`);
    lines.push('');
  }
  if (requiredEnv(profile).size === 0) lines.push('# This loadout needs no secrets.');
  return lines.join('\n').trimEnd() + '\n';
}
