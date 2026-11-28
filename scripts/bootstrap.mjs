#!/usr/bin/env node
/**
 * FlagLens Zero-Touch Self-Hosted Flagsmith Bootstrapper
 *
 * Waits for self-hosted open-source Flagsmith (Docker Compose) to become healthy,
 * then idempotently provisions:
 *   1. Admin account + auth token (+ Organisation Master API Key)
 *   2. Organisation & Project ("FlagLens Demo Store")
 *   3. Three Environments: Development, Staging, Production
 *   4. Five realistic feature flags (including a Multivariate flag + intentional Dev/Prod drift)
 *   5. Built-in PostgreSQL Data Warehouse connection for Experimentation
 *   6. Conversion & Revenue Metrics + Active A/B Experiment
 *   7. Auto-generated .env, apps/demo-store/.env, .flaglens.json, and AI Agent MCP configs
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');

// --- Minimal .env loader & writer (zero external runtime dependencies) ---
function parseEnvFile(filePath) {
  if (!fs.existsSync(filePath)) return {};
  const out = {};
  const lines = fs.readFileSync(filePath, 'utf8').split(/\r?\n/);
  for (const raw of lines) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq === -1) continue;
    const key = line.slice(0, eq).trim();
    const val = line.slice(eq + 1).trim().replace(/^['"]|['"]$/g, '');
    out[key] = val;
  }
  return out;
}

function upsertEnvFile(filePath, updates) {
  const existing = fs.existsSync(filePath) ? fs.readFileSync(filePath, 'utf8') : '';
  const lines = existing ? existing.split(/\r?\n/) : [];
  const seen = new Set();

  const updatedLines = lines.map((line) => {
    const match = line.match(/^([A-Z0-9_]+)=/);
    if (match && Object.prototype.hasOwnProperty.call(updates, match[1])) {
      seen.add(match[1]);
      return `${match[1]}=${updates[match[1]]}`;
    }
    return line;
  });

  for (const [k, v] of Object.entries(updates)) {
    if (!seen.has(k)) {
      updatedLines.push(`${k}=${v}`);
    }
  }

  fs.writeFileSync(filePath, `${updatedLines.join('\n').replace(/\n+$/, '')}\n`, 'utf8');
}

const envPath = path.join(ROOT_DIR, '.env');
const envExamplePath = path.join(ROOT_DIR, '.env.example');
if (!fs.existsSync(envPath) && fs.existsSync(envExamplePath)) {
  fs.copyFileSync(envExamplePath, envPath);
}

const fileEnv = parseEnvFile(envPath);
const env = { ...fileEnv, ...process.env };

const FLAGSMITH_URL = (env.FLAGSMITH_URL || 'http://localhost:8000').replace(/\/+$/, '');
const ADMIN_EMAIL = env.FLAGSMITH_ADMIN_EMAIL || 'admin@flaglens.local';
const ADMIN_PASSWORD = env.FLAGSMITH_ADMIN_PASSWORD || 'FlagLens2026!Secure';
const ADMIN_FIRST_NAME = env.FLAGSMITH_ADMIN_FIRST_NAME || 'FlagLens';
const ADMIN_LAST_NAME = env.FLAGSMITH_ADMIN_LAST_NAME || 'Admin';
const ORG_NAME = env.FLAGSMITH_ORG_NAME || 'FlagLens Workspace';
const PROJECT_NAME = env.FLAGSMITH_PROJECT_NAME || 'FlagLens Demo Store';

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function logStep(step, msg) {
  console.log(`\x1b[36m[${step}]\x1b[0m ${msg}`);
}
function logOk(msg) {
  console.log(`  \x1b[32m✓\x1b[0m ${msg}`);
}
function logWarn(msg) {
  console.log(`  \x1b[33m!\x1b[0m ${msg}`);
}

async function apiRequest(apiPath, { method = 'GET', token, authScheme = 'Token', body, okStatuses = [200, 201, 204] } = {}) {
  const url = `${FLAGSMITH_URL}${apiPath}`;
  const headers = { 'Content-Type': 'application/json', Accept: 'application/json' };
  if (token) {
    headers.Authorization = `${authScheme} ${token}`;
  }
  const res = await fetch(url, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  const text = await res.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = text;
  }

  if (!okStatuses.includes(res.status)) {
    const err = new Error(`HTTP ${res.status} on ${method} ${apiPath}: ${typeof data === 'string' ? data : JSON.stringify(data)}`);
    err.status = res.status;
    err.data = data;
    throw err;
  }
  return { status: res.status, data };
}

async function waitForHealth(timeoutMs = 120_000) {
  logStep('1/8', `Waiting for self-hosted Flagsmith at ${FLAGSMITH_URL} ...`);
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(`${FLAGSMITH_URL}/health`);
      if (res.ok) {
        logOk(`Flagsmith is healthy (${Math.round((Date.now() - start) / 1000)}s)`);
        return;
      }
    } catch {
      // Keep waiting until container starts accepting HTTP connections
    }
    process.stdout.write('.');
    await sleep(2000);
  }
  console.log('');
  throw new Error(
    `Timed out waiting for Flagsmith at ${FLAGSMITH_URL}/health.\n` +
      `Make sure Docker containers are running: docker compose up -d`
  );
}

async function ensureAuthToken() {
  logStep('2/8', `Authenticating admin user (${ADMIN_EMAIL}) ...`);

  // Attempt login first (idempotent for re-runs)
  try {
    const login = await apiRequest('/api/v1/auth/login/', {
      method: 'POST',
      body: { email: ADMIN_EMAIL, password: ADMIN_PASSWORD },
    });
    if (login.data?.key) {
      logOk('Logged into existing admin account');
      return login.data.key;
    }
  } catch {
    // Not registered yet; proceed to register
  }

  // Register new admin user on fresh self-hosted instance
  try {
    const reg = await apiRequest('/api/v1/auth/users/', {
      method: 'POST',
      body: {
        email: ADMIN_EMAIL,
        password: ADMIN_PASSWORD,
        re_password: ADMIN_PASSWORD,
        first_name: ADMIN_FIRST_NAME,
        last_name: ADMIN_LAST_NAME,
      },
      okStatuses: [200, 201],
    });
    if (reg.data?.key) {
      logOk('Registered initial admin user');
      return reg.data.key;
    }
  } catch (err) {
    logWarn(`Registration returned ${err.status || 'error'}, retrying login ...`);
  }

  const loginAfter = await apiRequest('/api/v1/auth/login/', {
    method: 'POST',
    body: { email: ADMIN_EMAIL, password: ADMIN_PASSWORD },
  });
  if (!loginAfter.data?.key) {
    throw new Error('Could not obtain auth token from Flagsmith /api/v1/auth/login/');
  }
  logOk('Registered & authenticated admin user');
  return loginAfter.data.key;
}

async function ensureOrganisation(token) {
  logStep('3/8', `Ensuring Organisation "${ORG_NAME}" ...`);
  const list = await apiRequest('/api/v1/organisations/', { token });
  const orgs = list.data?.results || list.data || [];
  let org = orgs.find((o) => o.name === ORG_NAME) || orgs[0];
  if (!org) {
    const created = await apiRequest('/api/v1/organisations/', {
      method: 'POST',
      token,
      body: { name: ORG_NAME },
    });
    org = created.data;
    logOk(`Created organisation "${org.name}" (id=${org.id})`);
  } else {
    logOk(`Using existing organisation "${org.name}" (id=${org.id})`);
  }

  // Optionally mint an Organisation Master API Key for MCP / headless CLI
  let masterApiKey = env.FLAGSMITH_MASTER_API_KEY || '';
  if (!masterApiKey) {
    try {
      const keyRes = await apiRequest(`/api/v1/organisations/${org.id}/master-api-keys/`, {
        method: 'POST',
        token,
        body: { name: `flaglens-devkit-${Date.now()}`, is_admin: true },
        okStatuses: [200, 201],
      });
      if (keyRes.data?.key) {
        masterApiKey = keyRes.data.key;
        logOk('Created Organisation Master API Key for VS Code & MCP agents');
      }
    } catch (err) {
      logWarn(`Master API Key creation skipped (${err.status || err.message}); using user auth token instead`);
    }
  }

  return { org, masterApiKey };
}

async function ensureProjectAndEnvs(token, orgId) {
  logStep('4/8', `Ensuring Project "${PROJECT_NAME}" and Dev / Staging / Production environments ...`);
  const projList = await apiRequest(`/api/v1/projects/?organisation=${orgId}`, { token });
  const projects = projList.data?.results || projList.data || [];
  let project = projects.find((p) => p.name === PROJECT_NAME);
  if (!project) {
    const created = await apiRequest('/api/v1/projects/', {
      method: 'POST',
      token,
      body: { name: PROJECT_NAME, organisation: orgId },
    });
    project = created.data;
    logOk(`Created project "${project.name}" (id=${project.id})`);
  } else {
    logOk(`Using existing project "${project.name}" (id=${project.id})`);
  }

  const envListRes = await apiRequest(`/api/v1/environments/?project=${project.id}`, { token });
  const existingEnvs = envListRes.data?.results || envListRes.data || [];
  const byName = new Map(existingEnvs.map((e) => [e.name.toLowerCase(), e]));

  for (const desired of ['Development', 'Staging', 'Production']) {
    if (!byName.has(desired.toLowerCase())) {
      const createdEnv = await apiRequest('/api/v1/environments/', {
        method: 'POST',
        token,
        body: { name: desired, project: project.id },
      });
      byName.set(desired.toLowerCase(), createdEnv.data);
      logOk(`Created environment "${desired}" (key=${createdEnv.data.api_key.slice(0, 8)}...)`);
    } else {
      const e = byName.get(desired.toLowerCase());
      logOk(`Found environment "${e.name}" (key=${e.api_key.slice(0, 8)}...)`);
    }
  }

  return {
    project,
    envs: {
      development: byName.get('development'),
      staging: byName.get('staging'),
      production: byName.get('production'),
    },
  };
}

async function updateFeatureStateForEnv(token, envObj, featureId, { enabled, value }) {
  const statesRes = await apiRequest(
    `/api/v1/environments/${envObj.api_key}/featurestates/?feature=${featureId}`,
    { token }
  );
  const states = statesRes.data?.results || statesRes.data || [];
  const state = states.find((s) => s.feature === featureId && !s.feature_segment && !s.identity) || states[0];
  if (!state) return;

  try {
    await apiRequest(`/api/v1/environments/${envObj.api_key}/featurestates/${state.id}/`, {
      method: 'PATCH',
      token,
      body: {
        enabled,
        feature_state_value: value !== undefined ? value : state.feature_state_value,
      },
      okStatuses: [200, 201],
    });
  } catch (err) {
    // Fallback for Feature Versioning v2 environments
    if (err.status === 400) {
      await apiRequest(`/api/v1/environments/${envObj.id}/features/${featureId}/versions/`, {
        method: 'POST',
        token,
        body: {
          publish_immediately: true,
          feature_states_to_update: [
            {
              feature: featureId,
              enabled,
              feature_state_value: {
                type: 'unicode',
                string_value: value !== undefined ? String(value) : String(state.feature_state_value ?? ''),
              },
            },
          ],
        },
        okStatuses: [200, 201],
      });
    } else {
      throw err;
    }
  }
}

async function seedFeatureFlags(token, projectId, envs) {
  logStep('5/8', 'Seeding realistic feature flags & multivariate experiment flag ...');
  const existingRes = await apiRequest(`/api/v1/projects/${projectId}/features/?page_size=100`, { token });
  const existing = existingRes.data?.results || existingRes.data || [];
  const featureByName = new Map(existing.map((f) => [f.name, f]));

  const desiredFlags = [
    {
      name: 'pricing_hero_cta',
      type: 'MULTIVARIATE',
      default_enabled: true,
      initial_value: 'control_monthly_first',
      description: 'A/B Experiment: Monthly-First pricing vs Annual-Savings-First hero layout',
      multivariate_options: [
        { type: 'unicode', string_value: 'variant_annual_savings', default_percentage_allocation: 50 },
      ],
      envStates: {
        development: { enabled: true },
        staging: { enabled: true },
        production: { enabled: false },
      },
    },
    {
      name: 'instant_checkout_drawer',
      type: 'STANDARD',
      default_enabled: true,
      initial_value: 'slide_over_v2',
      description: 'One-click slide-over checkout drawer (ON in Dev/Staging, OFF in Prod -> demonstrates drift detection)',
      envStates: {
        development: { enabled: true, value: 'slide_over_v2' },
        staging: { enabled: true, value: 'slide_over_v2' },
        production: { enabled: false, value: 'classic_modal' },
      },
    },
    {
      name: 'ai_bundle_recommender',
      type: 'STANDARD',
      default_enabled: true,
      initial_value: JSON.stringify({ badge: 'AI Recommended', discountPercent: 20, highlightPlan: 'pro_annual' }),
      description: 'Remote JSON config controlling AI bundle upsell badge and discount rate',
      envStates: {
        development: {
          enabled: true,
          value: JSON.stringify({ badge: 'AI Recommended', discountPercent: 20, highlightPlan: 'pro_annual' }),
        },
        staging: {
          enabled: true,
          value: JSON.stringify({ badge: 'Smart Pick', discountPercent: 15, highlightPlan: 'pro_annual' }),
        },
        production: {
          enabled: false,
          value: JSON.stringify({ badge: 'Popular', discountPercent: 10, highlightPlan: 'pro_monthly' }),
        },
      },
    },
    {
      name: 'dark_neon_theme',
      type: 'STANDARD',
      default_enabled: true,
      initial_value: 'cyber_emerald',
      description: 'Toggle instant cyber-neon visual theme in the demo store right from VS Code',
      envStates: {
        development: { enabled: true, value: 'cyber_emerald' },
        staging: { enabled: true, value: 'cyber_emerald' },
        production: { enabled: true, value: 'classic_slate' },
      },
    },
    {
      name: 'promo_banner_copy',
      type: 'STANDARD',
      default_enabled: true,
      initial_value: 'Toggle Wars Live: Switch to Annual & Save 30% Today',
      description: 'Live remote-config announcement banner copy editable without redeploying',
      envStates: {
        development: { enabled: true, value: 'Toggle Wars Live: Switch to Annual & Save 30% Today' },
        staging: { enabled: true, value: 'Staging Preview: Annual Plan Launch Offer' },
        production: { enabled: true, value: 'Ship Faster with Feature Flags & Experimentation' },
      },
    },
  ];

  for (const spec of desiredFlags) {
    let feature = featureByName.get(spec.name);
    if (!feature) {
      const payload = {
        name: spec.name,
        type: spec.type,
        default_enabled: spec.default_enabled,
        initial_value: spec.initial_value,
        description: spec.description,
      };
      if (spec.multivariate_options) {
        payload.multivariate_options = spec.multivariate_options;
      }
      const created = await apiRequest(`/api/v1/projects/${projectId}/features/`, {
        method: 'POST',
        token,
        body: payload,
      });
      feature = created.data;
      featureByName.set(spec.name, feature);
      logOk(`Created flag "${feature.name}" (${feature.type}, id=${feature.id})`);
    } else {
      logOk(`Flag "${feature.name}" already exists (id=${feature.id})`);
    }

    // Apply intentional cross-environment states (skipping multivariate value overwrite on Dev)
    for (const [envKey, targetState] of Object.entries(spec.envStates)) {
      if (spec.type === 'MULTIVARIATE' && envKey === 'development') continue;
      try {
        await updateFeatureStateForEnv(token, envs[envKey], feature.id, targetState);
      } catch (err) {
        logWarn(`Could not customize ${spec.name} in ${envKey}: ${err.message}`);
      }
    }
  }

  return featureByName;
}

async function setupExperimentation(token, devEnv, pricingFeature) {
  logStep('6/8', 'Configuring self-hosted PostgreSQL Warehouse, Metrics & A/B Experiment ...');

  // 1. Ensure built-in Flagsmith PostgreSQL warehouse connection
  try {
    const whList = await apiRequest(`/api/v1/environments/${devEnv.api_key}/warehouse-connections/`, { token });
    const connections = whList.data?.results || whList.data || [];
    let wh = connections[0];
    if (!wh) {
      const createdWh = await apiRequest(`/api/v1/environments/${devEnv.api_key}/warehouse-connections/`, {
        method: 'POST',
        token,
        body: {
          warehouse_type: 'postgres',
          name: 'Flagsmith database - Development',
          config: { source: 'flagsmith_database' },
        },
      });
      wh = createdWh.data;
      logOk(`Connected Flagsmith built-in Postgres warehouse (id=${wh.id})`);
    } else {
      logOk(`Warehouse already connected ("${wh.name}", status=${wh.status})`);
    }

    try {
      await apiRequest(
        `/api/v1/environments/${devEnv.api_key}/warehouse-connections/${wh.id}/test-warehouse-connection/`,
        { method: 'POST', token, body: {}, okStatuses: [200, 201, 202] }
      );
      logOk('Verified Postgres warehouse connection');
    } catch (err) {
      logWarn(`Warehouse verification check returned: ${err.message}`);
    }
  } catch (err) {
    logWarn(`Warehouse API setup note: ${err.message}`);
  }

  // 2. Ensure Checkout Conversion Metric
  let conversionMetric = null;
  try {
    const mList = await apiRequest(`/api/v1/environments/${devEnv.api_key}/experiment-metrics/`, { token });
    const metrics = mList.data?.results || mList.data || [];
    conversionMetric = metrics.find((m) => m.name === 'Checkout Conversion');
    if (!conversionMetric) {
      const createdMetric = await apiRequest(`/api/v1/environments/${devEnv.api_key}/experiment-metrics/`, {
        method: 'POST',
        token,
        body: {
          name: 'Checkout Conversion',
          description: 'Percentage of exposed users who complete checkout',
          aggregation: 'occurrence',
          direction: 'up',
          definition: { version: 1, event: 'checkout_completed' },
        },
      });
      conversionMetric = createdMetric.data;
      logOk(`Created primary metric "Checkout Conversion" (id=${conversionMetric.id})`);
    } else {
      logOk(`Metric "Checkout Conversion" already exists (id=${conversionMetric.id})`);
    }

    // Secondary revenue metric
    if (!metrics.find((m) => m.name === 'Checkout Revenue')) {
      const revMetric = await apiRequest(`/api/v1/environments/${devEnv.api_key}/experiment-metrics/`, {
        method: 'POST',
        token,
        body: {
          name: 'Checkout Revenue',
          description: 'Average revenue per exposed user in USD',
          aggregation: 'mean',
          direction: 'up',
          definition: { version: 1, event: 'checkout_completed' },
        },
      });
      logOk(`Created secondary metric "Checkout Revenue" (id=${revMetric.data.id})`);
    }
  } catch (err) {
    logWarn(`Metric setup note: ${err.message}`);
  }

  // 3. Ensure active A/B Experiment on pricing_hero_cta
  let experiment = null;
  try {
    const expList = await apiRequest(`/api/v1/environments/${devEnv.api_key}/experiments/`, { token });
    const experiments = expList.data?.results || expList.data || [];
    experiment = experiments.find((e) => e.name === 'Annual vs Monthly Pricing Hero') || experiments[0];

    if (!experiment && pricingFeature) {
      const mvOptions = pricingFeature.multivariate_options || [];
      const payload = {
        feature: pricingFeature.id,
        name: 'Annual vs Monthly Pricing Hero',
        hypothesis:
          'Showing Annual Savings upfront (variant_annual_savings) lifts checkout conversion rate vs Monthly-First default (control_monthly_first).',
      };
      if (conversionMetric) {
        payload.metrics = [{ metric: conversionMetric.id, expected_direction: 'increase' }];
      }
      if (mvOptions.length > 0) {
        payload.experiment_rollout = {
          enabled: true,
          rollout_percentage: 100,
          feature_state_value: { type: 'unicode', value: 'control_monthly_first' },
          multivariate_feature_state_values: mvOptions.map((opt) => ({
            multivariate_feature_option: opt.id,
            percentage_allocation: 50,
          })),
        };
      }

      const createdExp = await apiRequest(`/api/v1/environments/${devEnv.api_key}/experiments/`, {
        method: 'POST',
        token,
        body: payload,
      });
      experiment = createdExp.data;
      logOk(`Created experiment "${experiment.name}" (id=${experiment.id}, status=${experiment.status})`);
    } else if (experiment) {
      logOk(`Experiment "${experiment.name}" already exists (id=${experiment.id}, status=${experiment.status})`);
    }

    if (experiment && experiment.status === 'created') {
      const started = await apiRequest(
        `/api/v1/environments/${devEnv.api_key}/experiments/${experiment.id}/start/`,
        { method: 'POST', token, body: {} }
      );
      experiment = started.data || experiment;
      logOk(`Started experiment "${experiment.name}" (status=running)`);
    }
  } catch (err) {
    logWarn(`Experiment setup note: ${err.message}`);
  }

  return experiment;
}

function writeWorkspaceConfigs({ token, masterApiKey, org, project, envs, experiment }) {
  logStep('7/8', 'Writing .env, apps/demo-store/.env, .flaglens.json & AI Agent MCP configs ...');

  const authHeaderToken = masterApiKey || token;
  const authScheme = masterApiKey ? 'Api-Key' : 'Token';

  // 1. Update root .env
  upsertEnvFile(envPath, {
    FLAGSMITH_URL,
    FLAGSMITH_AUTH_TOKEN: token,
    FLAGSMITH_MASTER_API_KEY: masterApiKey,
    FLAGSMITH_AUTH_SCHEME: authScheme,
    FLAGSMITH_ORG_ID: String(org.id),
    FLAGSMITH_PROJECT_ID: String(project.id),
    FLAGSMITH_DEV_ENV_KEY: envs.development.api_key,
    FLAGSMITH_STAGING_ENV_KEY: envs.staging.api_key,
    FLAGSMITH_PROD_ENV_KEY: envs.production.api_key,
    FLAGSMITH_EXPERIMENT_ID: experiment ? String(experiment.id) : '',
  });
  logOk('Updated root .env');

  // 2. Write apps/demo-store/.env
  const demoEnvPath = path.join(ROOT_DIR, 'apps', 'demo-store', '.env');
  fs.mkdirSync(path.dirname(demoEnvPath), { recursive: true });
  upsertEnvFile(demoEnvPath, {
    VITE_FLAGSMITH_API_URL: `${FLAGSMITH_URL}/api/v1/`,
    VITE_FLAGSMITH_ENV_KEY: envs.development.api_key,
    VITE_FLAGSMITH_STAGING_KEY: envs.staging.api_key,
    VITE_FLAGSMITH_PROD_KEY: envs.production.api_key,
  });
  logOk('Wrote apps/demo-store/.env');

  // 3. Write .flaglens.json (auto-discovered by vscode-flaglens extension!)
  const flaglensConfig = {
    apiUrl: FLAGSMITH_URL,
    authScheme,
    apiToken: authHeaderToken,
    organisationId: org.id,
    projectId: project.id,
    projectName: project.name,
    defaultEnvironment: 'Development',
    environments: {
      Development: { id: envs.development.id, apiKey: envs.development.api_key },
      Staging: { id: envs.staging.id, apiKey: envs.staging.api_key },
      Production: { id: envs.production.id, apiKey: envs.production.api_key },
    },
    experimentId: experiment?.id ?? null,
    generatedAt: new Date().toISOString(),
  };
  fs.writeFileSync(
    path.join(ROOT_DIR, '.flaglens.json'),
    `${JSON.stringify(flaglensConfig, null, 2)}\n`,
    'utf8'
  );
  logOk('Wrote .flaglens.json (VS Code FlagLens extension will auto-connect!)');

  // 4. Write ready-to-use local MCP configs for top open-source GitHub AI agents
  const agentDir = path.join(ROOT_DIR, 'agent-configs');
  fs.mkdirSync(agentDir, { recursive: true });

  const mcpEndpoint = `${FLAGSMITH_URL}/mcp/`;
  const authHeader = `${authScheme} ${authHeaderToken}`;

  const clineConfig = {
    mcpServers: {
      'flagsmith-selfhosted': {
        url: mcpEndpoint,
        transport: 'streamable-http',
        headers: { Authorization: authHeader },
        autoApprove: ['list_projects', 'list_environments', 'list_features'],
      },
    },
  };
  fs.writeFileSync(
    path.join(agentDir, 'cline.local.json'),
    `${JSON.stringify(clineConfig, null, 2)}\n`,
    'utf8'
  );

  const opencodeConfig = {
    $schema: 'https://opencode.ai/config.json',
    mcp: {
      'flagsmith-selfhosted': {
        type: 'remote',
        url: mcpEndpoint,
        headers: { Authorization: authHeader },
        enabled: true,
      },
    },
  };
  fs.writeFileSync(
    path.join(agentDir, 'opencode.local.json'),
    `${JSON.stringify(opencodeConfig, null, 2)}\n`,
    'utf8'
  );
  logOk('Generated local MCP configs in agent-configs/ (Cline & OpenCode ready)');
}

async function main() {
  console.log('\n\x1b[1m\x1b[35m======================================================\x1b[0m');
  console.log('\x1b[1m  FlagLens — Self-Hosted Open Source Flagsmith Setup  \x1b[0m');
  console.log('\x1b[1m\x1b[35m======================================================\x1b[0m\n');

  await waitForHealth();
  const token = await ensureAuthToken();
  const { org, masterApiKey } = await ensureOrganisation(token);
  const { project, envs } = await ensureProjectAndEnvs(token, org.id);
  const features = await seedFeatureFlags(token, project.id, envs);
  const experiment = await setupExperimentation(token, envs.development, features.get('pricing_hero_cta'));
  writeWorkspaceConfigs({ token, masterApiKey, org, project, envs, experiment });

  logStep('8/8', 'Bootstrap complete!\n');
  console.log('  Flagsmith Dashboard : ' + FLAGSMITH_URL);
  console.log('  Admin Login         : ' + ADMIN_EMAIL + ' / ' + ADMIN_PASSWORD);
  console.log('  Dev Env Key         : ' + envs.development.api_key);
  console.log('  Staging Env Key     : ' + envs.staging.api_key);
  console.log('  Prod Env Key        : ' + envs.production.api_key);
  console.log('\nNext steps:');
  console.log('  1. Run \x1b[36mnpm run simulate\x1b[0m   -> send realistic A/B test traffic into Experimentation');
  console.log('  2. Run \x1b[36mnpm run dev:demo\x1b[0m   -> open the interactive FlagLens Demo Store');
  console.log('  3. Open this folder in VS Code with \x1b[36mvscode-flaglens\x1b[0m installed!\n');
}

main().catch((err) => {
  console.error('\n\x1b[31mBootstrap failed:\x1b[0m', err.message);
  process.exit(1);
});
