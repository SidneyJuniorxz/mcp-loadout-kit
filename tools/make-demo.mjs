#!/usr/bin/env node
// Regenerate assets/demo.svg — the animated terminal demo in the README.
//
// Every line below is literal output from the CLI. If behaviour changes,
// re-run the commands, paste the new output here, and run:
//   node tools/make-demo.mjs
import { writeFileSync } from 'node:fs';

const C = {
  dim: '#8B949E',
  text: '#E6EDF3',
  id: '#79C0FF',
  str: '#A5D6FF',
  env: '#FFA657',
  bad: '#FF7B72',
  good: '#3FB950',
  prompt: '#58A6FF',
};

const cmd = (text) => [
  { t: '$ ', c: C.prompt },
  { t: text, c: C.text, bold: true },
];

// ---------------------------------------------------------------- scenes
const scenes = [
  {
    command: cmd('npx mcp-loadout-kit list'),
    output: [
      [{ t: 'example-notes      ', c: C.id }, { t: 'memory  stdio  ', c: C.dim }, { t: '[notes:read notes:write]', c: C.str }],
      [{ t: 'example-sandbox    ', c: C.id }, { t: 'dev     stdio  ', c: C.dim }, { t: '[sandbox:run]', c: C.str }],
      [{ t: 'example-tracker    ', c: C.id }, { t: 'work    http   ', c: C.dim }, { t: '[issues:read issues:write comments:write]', c: C.str }],
      [{ t: 'example-weather    ', c: C.id }, { t: 'data    http   ', c: C.dim }, { t: '[weather:read]', c: C.str }],
      [],
      [{ t: 'profiles: remote-only, research', c: C.dim }],
    ],
    hold: 3800,
  },
  {
    command: cmd('npx mcp-loadout-kit build research --target claude'),
    output: [
      [{ t: '{', c: C.text }],
      [{ t: '  "mcpServers": {', c: C.id }],
      [{ t: '    "example-weather": {', c: C.id }],
      [{ t: '      "type": ', c: C.id }, { t: '"http",', c: C.str }],
      [{ t: '      "url": ', c: C.id }, { t: '"https://mcp.example.com/weather",', c: C.str }],
      [{ t: '      "headers": {', c: C.id }],
      [{ t: '        "Authorization": ', c: C.id }, { t: '"Bearer ', c: C.str }, { t: '${WEATHER_MCP_TOKEN}', c: C.env, bold: true }, { t: '",', c: C.str }],
      [{ t: '        "X-Agent-Id": ', c: C.id }, { t: '"research-agent"', c: C.str }],
      [{ t: '  } } }', c: C.text }],
    ],
    note: 'the token is referenced, never written',
    hold: 5200,
  },
  {
    command: cmd('npx mcp-loadout-kit validate'),
    output: [
      [{ t: '  ✗ ', c: C.bad }, { t: 'research.json: capsule "example-weather" does not', c: C.text }],
      [{ t: '      offer scope "weather:write"', c: C.text }],
      [],
      [{ t: 'error: 1 problem(s)', c: C.bad }],
    ],
    note: 'a loadout may narrow a capsule, never widen it',
    hold: 4200,
  },
  {
    command: cmd('npx mcp-loadout-kit validate'),
    output: [
      [{ t: '  ✗ ', c: C.bad }, { t: 'example-weather.json: field "auth.token" holds a', c: C.text }],
      [{ t: '      literal secret; use an env reference like ', c: C.text }, { t: '${MY_TOKEN}', c: C.env }],
      [],
      [{ t: 'error: 1 problem(s)', c: C.bad }],
    ],
    note: 'a pasted token fails the build, not the review',
    hold: 4200,
  },
];

// ---------------------------------------------------------------- layout
const W = 840;
const PAD = 22;
const TOP = 54;
const LH = 20;
const FS = 13;
const TYPE_MS = 650;
const BODY_ROWS = 10;
const H = TOP + (BODY_ROWS + 3) * LH + PAD;

const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

function line(segments, y) {
  if (!segments.length) return '';
  const spans = segments
    .map((s) => `<tspan fill="${s.c}"${s.bold ? ' font-weight="600"' : ''}>${esc(s.t)}</tspan>`)
    .join('');
  return `<text x="${PAD}" y="${y}" xml:space="preserve">${spans}</text>`;
}

function frame(scene, withOutput) {
  const rows = [line(scene.command, TOP)];
  if (withOutput) {
    scene.output.forEach((segs, i) => rows.push(line(segs, TOP + (i + 2) * LH)));
    if (scene.note) {
      rows.push(
        `<text x="${PAD}" y="${H - PAD - 2}" fill="${C.good}" font-style="italic" opacity="0.9">${esc('— ' + scene.note)}</text>`,
      );
    }
  } else {
    rows.push(`<rect x="${PAD + 0.5}" y="${TOP - FS + 2}" width="8" height="${FS + 2}" fill="${C.text}" opacity="0.85"/>`);
  }
  return rows.filter(Boolean).join('\n      ');
}

// ---------------------------------------------------------------- timing
const steps = [];
for (const scene of scenes) {
  steps.push({ scene, withOutput: false, ms: TYPE_MS });
  steps.push({ scene, withOutput: true, ms: scene.hold });
}
const total = steps.reduce((sum, s) => sum + s.ms, 0);

let elapsed = 0;
const groups = [];
const keyframes = [];
steps.forEach((step, i) => {
  const start = (elapsed / total) * 100;
  const end = ((elapsed + step.ms) / total) * 100;
  elapsed += step.ms;
  const p = (n) => `${n.toFixed(3)}%`;
  // A frame is visible for its slice and hidden everywhere else.
  keyframes.push(
    `@keyframes k${i}{0%,${p(Math.max(start - 0.001, 0))}{opacity:0}${p(start)},${p(end)}{opacity:1}${p(Math.min(end + 0.001, 100))},100%{opacity:0}}`,
  );
  const poster = i === 3 ? ' poster' : '';
  groups.push(
    `    <g class="fr f${i}${poster}">\n      ${frame(step.scene, step.withOutput)}\n    </g>`,
  );
});

const css = `
    .fr{opacity:0}
    .poster{opacity:1}
    text{font-family:ui-monospace,SFMono-Regular,"SF Mono",Menlo,Consolas,"Liberation Mono",monospace;font-size:${FS}px}
    @media (prefers-reduced-motion: no-preference){
      .poster{opacity:0}
      ${steps.map((_, i) => `.f${i}{animation:k${i} ${total}ms steps(1,end) infinite}`).join('')}
      ${keyframes.join('')}
    }`;

const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="Terminal demo: mcp-loadout-kit lists capsules, builds a Claude config with the token left as an environment reference, and refuses a widened scope and a pasted secret.">
  <style>${css}
  </style>
  <rect width="${W}" height="${H}" rx="10" fill="#0D1117"/>
  <rect x="0.5" y="0.5" width="${W - 1}" height="${H - 1}" rx="9.5" fill="none" stroke="#30363D"/>
  <circle cx="22" cy="20" r="5.5" fill="#FF5F57"/>
  <circle cx="41" cy="20" r="5.5" fill="#FEBC2E"/>
  <circle cx="60" cy="20" r="5.5" fill="#28C840"/>
  <text x="${W / 2}" y="24" fill="${C.dim}" text-anchor="middle" font-size="11">mcp-loadout-kit</text>
  <line x1="0" y1="40" x2="${W}" y2="40" stroke="#30363D"/>
${groups.join('\n')}
</svg>
`;

writeFileSync(new URL('../assets/demo.svg', import.meta.url), svg);
console.log(`assets/demo.svg — ${steps.length} frames, ${(total / 1000).toFixed(1)}s loop, ${(svg.length / 1024).toFixed(1)} kB`);
