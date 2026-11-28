#!/usr/bin/env node
/**
 * FlagLens Experiment Traffic Simulator
 *
 * Streams realistic user exposures ($flag_exposure) and conversion events
 * (checkout_completed) into your self-hosted Flagsmith instance via POST /api/v1/events/
 * and triggers a live Bayesian stats refresh so you can watch win probabilities
 * converge in both the Flagsmith dashboard and the FlagLens VS Code extension!
 *
 * Usage:
 *   node scripts/simulate-traffic.mjs [--users=200] [--control-rate=0.14] [--variant-rate=0.23]
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');

function parseArgs(argv) {
  const args = { users: 240, controlRate: 0.14, variantRate: 0.24, feature: 'pricing_hero_cta' };
  for (const arg of argv.slice(2)) {
    const m = arg.match(/^--([a-z-]+)=(.+)$/);
    if (!m) continue;
    if (m[1] === 'users') args.users = Math.max(10, Number(m[2]) || 240);
    if (m[1] === 'control-rate') args.controlRate = Number(m[2]) || 0.14;
    if (m[1] === 'variant-rate') args.variantRate = Number(m[2]) || 0.24;
    if (m[1] === 'feature') args.feature = m[2];
  }
  return args;
}

function loadConfig() {
  const cfgPath = path.join(ROOT_DIR, '.flaglens.json');
  if (!fs.existsSync(cfgPath)) {
    throw new Error('Missing .flaglens.json — run `npm run bootstrap` first.');
  }
  return JSON.parse(fs.readFileSync(cfgPath, 'utf8'));
}

// Deterministic pseudo-random helper so demo runs show crisp, realistic lift
function seededRandom(seed) {
  let x = Math.sin(seed) * 10000;
  return x - Math.floor(x);
}

async function main() {
  const opts = parseArgs(process.argv);
  const cfg = loadConfig();
  const baseUrl = cfg.apiUrl.replace(/\/+$/, '');
  const devEnvKey = cfg.environments?.Development?.apiKey;
  if (!devEnvKey) {
    throw new Error('Development environment key missing from .flaglens.json');
  }

  console.log(`\n\x1b[36mFlagLens Experiment Traffic Simulator\x1b[0m`);
  console.log(`Target      : ${baseUrl}/api/v1/events/`);
  console.log(`Feature     : ${opts.feature}`);
  console.log(`Users       : ${opts.users} (50/50 split)`);
  console.log(
    `Conv. Rates : control=${Math.round(opts.controlRate * 100)}% vs variant=${Math.round(opts.variantRate * 100)}%\n`
  );

  // Fetch experiment started_at so every simulated exposure falls strictly AFTER started_at
  let minTs = Date.now() - 3000;
  if (cfg.experimentId && cfg.apiToken) {
    try {
      const expRes = await fetch(
        `${baseUrl}/api/v1/environments/${devEnvKey}/experiments/${cfg.experimentId}/`,
        { headers: { Authorization: `${cfg.authScheme || 'Token'} ${cfg.apiToken}` } }
      );
      if (expRes.ok) {
        const expData = await expRes.json();
        if (expData?.started_at) {
          const startedMs = Date.parse(expData.started_at);
          if (!Number.isNaN(startedMs)) {
            minTs = Math.max(Date.now() - 30 * 60 * 1000, startedMs + 500);
          }
        }
      }
    } catch {
      // Fall back to recent 3s window
    }
  }

  // Ensure a small positive window even right after experiment start
  await new Promise((r) => setTimeout(r, 1200));
  const now = Date.now();
  const safeMin = Math.min(minTs, now - 500);
  const windowSpan = Math.max(100, now - 300 - safeMin);

  const events = [];
  let controlExposed = 0;
  let controlConverted = 0;
  let variantExposed = 0;
  let variantConverted = 0;
  const runId = Math.floor(now / 1000);

  for (let i = 0; i < opts.users; i++) {
    const isVariant = i % 2 === 1;
    const variantValue = isVariant ? 'variant_annual_savings' : 'control_monthly_first';
    const userId = `togglewars_${runId}_u${i + 1}`;
    const exposureTs = Math.floor(safeMin + (i / opts.users) * windowSpan);

    events.push({
      event: '$flag_exposure',
      feature_name: opts.feature,
      identifier: userId,
      timestamp: exposureTs,
      value: variantValue,
      traits: { plan_tier: isVariant ? 'annual_preview' : 'standard', source: 'flaglens_sim' },
    });

    const convProb = isVariant ? opts.variantRate : opts.controlRate;
    const didConvert = seededRandom(runId + i * 31.7) < convProb;

    if (isVariant) {
      variantExposed++;
      if (didConvert) variantConverted++;
    } else {
      controlExposed++;
      if (didConvert) controlConverted++;
    }

    if (didConvert) {
      events.push({
        event: 'checkout_completed',
        identifier: userId,
        timestamp: Math.min(now, exposureTs + 150),
        value: isVariant ? 149 : 29,
        metadata: { variant: variantValue, currency: 'USD' },
      });
    }
  }

  // Send in chunks of 100 events to stay well under body size limits
  const chunkSize = 100;
  let sent = 0;
  for (let i = 0; i < events.length; i += chunkSize) {
    const batch = events.slice(i, i + chunkSize);
    const res = await fetch(`${baseUrl}/api/v1/events/`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Environment-Key': devEnvKey,
      },
      body: JSON.stringify({ events: batch }),
    });
    if (!res.ok) {
      const txt = await res.text();
      throw new Error(`Event ingestion failed (${res.status}): ${txt}`);
    }
    sent += batch.length;
    process.stdout.write(`\r  Ingested ${sent}/${events.length} SDK events...`);
  }
  console.log('\n');

  const ctrlPct = ((controlConverted / controlExposed) * 100).toFixed(1);
  const varPct = ((variantConverted / variantExposed) * 100).toFixed(1);
  console.log(`  \x1b[32m✓\x1b[0m Control (control_monthly_first) : ${controlConverted}/${controlExposed} (${ctrlPct}%)`);
  console.log(`  \x1b[32m✓\x1b[0m Variant (variant_annual_savings): ${variantConverted}/${variantExposed} (${varPct}%)`);

  // Trigger Bayesian exposures & results refresh on self-hosted Flagsmith
  if (cfg.experimentId && cfg.apiToken) {
    const authHeader = `${cfg.authScheme || 'Token'} ${cfg.apiToken}`;
    for (const action of ['exposures/refresh', 'results/refresh']) {
      try {
        const r = await fetch(
          `${baseUrl}/api/v1/environments/${devEnvKey}/experiments/${cfg.experimentId}/${action}/`,
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: authHeader,
            },
            body: '{}',
          }
        );
        if (r.ok) {
          console.log(`  \x1b[32m✓\x1b[0m Triggered self-hosted Flagsmith ${action}`);
        }
      } catch {
        // Non-fatal if background task processor hasn't picked up yet
      }
    }
  }

  console.log(`\nOpen ${baseUrl} -> Development -> Experiments to inspect live Bayesian win probabilities!\n`);
}

main().catch((err) => {
  console.error('\n\x1b[31mTraffic simulation failed:\x1b[0m', err.message);
  process.exit(1);
});
