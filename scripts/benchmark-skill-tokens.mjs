#!/usr/bin/env node
/**
 * Measures real byte & token efficiency of our Track 04 Flagsmith Agent Skill
 * (`skills/flagsmith-selfhosted-experiment/SKILL.md`) against your live self-hosted
 * Flagsmith instance (unfiltered Management API JSON vs --json --jq projections).
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const cfg = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, '.flaglens.json'), 'utf8'));
const base = cfg.apiUrl.replace(/\/+$/, '');
const headers = { Authorization: `${cfg.authScheme || 'Token'} ${cfg.apiToken}` };
const devKey = cfg.environments.Development.apiKey;

// Standard BPE approximation (~4 chars per token for JSON)
const estTokens = (obj) => Math.ceil(JSON.stringify(obj).length / 4);

async function fetchJson(p) {
  const res = await fetch(`${base}${p}`, { headers });
  if (!res.ok) throw new Error(`${p} -> HTTP ${res.status}`);
  return res.json();
}

const [projects, envs, features, states, experiments, results] = await Promise.all([
  fetchJson('/api/v1/projects/'),
  fetchJson(`/api/v1/environments/?project=${cfg.projectId}`),
  fetchJson(`/api/v1/projects/${cfg.projectId}/features/?page_size=100`),
  fetchJson(`/api/v1/environments/${devKey}/featurestates/?page_size=100`),
  fetchJson(`/api/v1/environments/${devKey}/experiments/`),
  fetchJson(`/api/v1/environments/${devKey}/experiments/${cfg.experimentId}/results/`),
]);

const unwrap = (x) => (Array.isArray(x) ? x : x.results || []);

const steps = [
  {
    name: 'List Projects',
    raw: projects,
    filtered: unwrap(projects).map((p) => ({ id: p.id, name: p.name })),
  },
  {
    name: 'List Environments',
    raw: envs,
    filtered: unwrap(envs).map((e) => ({ name: e.name, id: e.id, api_key: e.api_key })),
  },
  {
    name: 'List Flags & States',
    raw: { features, states },
    filtered: unwrap(features).map((f) => {
      const st = unwrap(states).find((s) => s.feature === f.id);
      return { name: f.name, enabled: st?.enabled ?? false, value: st?.feature_state_value ?? null };
    }),
  },
  {
    name: 'List Experiments',
    raw: experiments,
    filtered: unwrap(experiments).map((e) => ({ id: e.id, name: e.name, status: e.status, feature: e.feature })),
  },
  {
    name: 'Inspect Results',
    raw: results,
    filtered: {
      as_of: results?.results?.as_of,
      variants: results?.results?.payload?.metrics?.[0]?.variants || {},
    },
  },
];

let rawTotal = 0;
let filteredTotal = 0;

console.log('\nFlagLens Track 04 Skill — Live Token Efficiency Benchmark');
console.log('=========================================================');
for (const s of steps) {
  const rTok = estTokens(s.raw);
  const fTok = estTokens(s.filtered);
  rawTotal += rTok;
  filteredTotal += fTok;
  const savedPct = (((rTok - fTok) / Math.max(1, rTok)) * 100).toFixed(1);
  console.log(
    `  ${s.name.padEnd(20)} | Raw: ${String(rTok).padStart(5)} tok | Filtered (--jq): ${String(fTok).padStart(4)} tok | Saved: ${savedPct}%`
  );
}
const totalSaved = (((rawTotal - filteredTotal) / Math.max(1, rawTotal)) * 100).toFixed(1);
console.log('---------------------------------------------------------');
console.log(
  `  ${'TOTAL WORKFLOW'.padEnd(20)} | Raw: ${String(rawTotal).padStart(5)} tok | Filtered (--jq): ${String(filteredTotal).padStart(4)} tok | Saved: ${totalSaved}%\n`
);
