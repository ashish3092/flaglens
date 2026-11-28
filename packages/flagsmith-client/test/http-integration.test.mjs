import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { FlagsmithManagementClient } from '../dist/index.js';

function startFakeFlagsmithServer() {
  const state = {
    v2FallbackTriggered: false,
    eventsReceived: [],
    refreshesCalled: [],
    createdFeatures: [],
    devEnabled: true,
    prodEnabled: false,
  };

  const server = http.createServer((req, res) => {
    const url = new URL(req.url || '/', 'http://127.0.0.1');
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => {
      const raw = Buffer.concat(chunks).toString('utf8');
      const body = raw ? JSON.parse(raw) : null;

      const send = (code, payload) => {
        res.writeHead(code, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify(payload));
      };

      if (url.pathname === '/health') return send(200, { status: 'ok' });

      if (url.pathname === '/api/v1/projects/' && req.method === 'GET') {
        return send(200, [{ id: 1, name: 'FlagLens Demo Store', organisation: 1 }]);
      }

      if (url.pathname === '/api/v1/environments/' && req.method === 'GET') {
        return send(200, {
          results: [
            { id: 10, name: 'Development', api_key: 'env_dev_key', project: 1 },
            { id: 11, name: 'Production', api_key: 'env_prod_key', project: 1 },
          ],
        });
      }

      if (url.pathname === '/api/v1/projects/1/features/' && req.method === 'GET') {
        return send(200, {
          results: [
            {
              id: 100,
              name: 'pricing_hero_cta',
              type: 'MULTIVARIATE',
              default_enabled: true,
              initial_value: 'control_monthly_first',
              multivariate_options: [
                { id: 5, type: 'unicode', string_value: 'variant_annual_savings', default_percentage_allocation: 50 },
              ],
            },
            ...state.createdFeatures,
          ],
        });
      }

      if (url.pathname === '/api/v1/projects/1/features/' && req.method === 'POST') {
        const created = { id: 101 + state.createdFeatures.length, ...body };
        state.createdFeatures.push(created);
        return send(201, created);
      }

      if (url.pathname === '/api/v1/environments/env_dev_key/featurestates/' && req.method === 'GET') {
        return send(200, {
          results: [
            {
              id: 501,
              feature: 100,
              environment: 10,
              enabled: state.devEnabled,
              feature_state_value: 'control_monthly_first',
              multivariate_feature_state_values: [
                { multivariate_feature_option: 5, percentage_allocation: 50 },
              ],
            },
          ],
        });
      }

      if (url.pathname === '/api/v1/environments/env_prod_key/featurestates/' && req.method === 'GET') {
        return send(200, {
          results: [
            {
              id: 502,
              feature: 100,
              environment: 11,
              enabled: state.prodEnabled,
              feature_state_value: 'control_monthly_first',
            },
          ],
        });
      }

      if (url.pathname === '/api/v1/environments/env_dev_key/featurestates/501/' && req.method === 'PATCH') {
        state.devEnabled = Boolean(body.enabled);
        return send(200, { id: 501, enabled: state.devEnabled });
      }

      // Simulate Feature Versioning v2 environment rejecting legacy PATCH with 400
      if (url.pathname === '/api/v1/environments/env_prod_key/featurestates/502/' && req.method === 'PATCH') {
        return send(400, { detail: 'Cannot update feature state directly when v2 versioning is enabled.' });
      }

      if (url.pathname === '/api/v1/environments/11/features/100/versions/' && req.method === 'POST') {
        state.v2FallbackTriggered = true;
        state.prodEnabled = Boolean(body.feature_states_to_update?.[0]?.enabled);
        return send(201, { uuid: 'v2-pub-1' });
      }

      if (url.pathname === '/api/v1/environments/env_dev_key/experiments/' && req.method === 'GET') {
        return send(200, {
          results: [
            {
              id: 77,
              feature: 100,
              name: 'Annual vs Monthly Pricing Hero',
              hypothesis: 'Annual savings lifts conversion',
              status: 'running',
            },
          ],
        });
      }

      if (url.pathname === '/api/v1/environments/env_prod_key/experiments/' && req.method === 'GET') {
        return send(200, { results: [] });
      }

      if (url.pathname === '/api/v1/events/' && req.method === 'POST') {
        assert.equal(req.headers['x-environment-key'], 'env_dev_key');
        state.eventsReceived.push(...(body.events || []));
        return send(200, { accepted: body.events?.length || 0 });
      }

      if (url.pathname.endsWith('/exposures/refresh/') || url.pathname.endsWith('/results/refresh/')) {
        state.refreshesCalled.push(url.pathname);
        return send(202, { status: 'queued' });
      }

      return send(404, { error: `Unhandled route: ${req.method} ${url.pathname}` });
    });
  });

  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve({
        url: `http://127.0.0.1:${addr.port}`,
        state,
        close: () => new Promise((r) => server.close(r)),
      });
    });
  });
}

test('FlagsmithManagementClient end-to-end HTTP integration: snapshot, toggle, v2 fallback, create & traffic sim', async () => {
  const srv = await startFakeFlagsmithServer();
  try {
    const client = new FlagsmithManagementClient({
      apiUrl: srv.url,
      apiToken: 'ser.test_master_key',
      authScheme: 'Api-Key',
    });

    assert.equal(await client.checkHealth(), true);

    const snap = await client.fetchWorkspaceSnapshot();
    assert.equal(snap.project.name, 'FlagLens Demo Store');
    assert.equal(snap.environments.length, 2);
    assert.equal(snap.flags.length, 1);
    assert.equal(snap.flags[0].hasDrift, true);
    assert.equal(snap.flags[0].activeExperiment?.id, 77);

    // 1. Standard PATCH toggle on Development
    await client.updateFeatureState({
      environment: snap.environments[0],
      featureId: 100,
      featureStateId: 501,
      enabled: false,
    });
    assert.equal(srv.state.devEnabled, false);

    // 2. Feature Versioning v2 automatic fallback on Production
    await client.updateFeatureState({
      environment: snap.environments[1],
      featureId: 100,
      featureStateId: 502,
      enabled: true,
    });
    assert.equal(srv.state.v2FallbackTriggered, true);
    assert.equal(srv.state.prodEnabled, true);

    // 3. Create missing flag from Quick-Fix
    const created = await client.createFeature(1, { name: 'new_quickfix_flag', defaultEnabled: true });
    assert.equal(created.name, 'new_quickfix_flag');

    // 4. Simulate A/B experiment traffic + Bayesian refresh
    const sim = await client.simulateExperimentTraffic({
      environmentApiKey: 'env_dev_key',
      featureName: 'pricing_hero_cta',
      controlValue: 'control_monthly_first',
      variantValue: 'variant_annual_savings',
      conversionEvent: 'checkout_completed',
      users: 40,
      experimentId: 77,
    });

    assert.equal(sim.controlExposed + sim.variantExposed, 40);
    assert.ok(sim.eventsSent >= 40);
    assert.equal(srv.state.eventsReceived.length, sim.eventsSent);
    assert.equal(sim.refreshed, true);
    assert.equal(srv.state.refreshesCalled.length, 2);
  } finally {
    await srv.close();
  }
});
