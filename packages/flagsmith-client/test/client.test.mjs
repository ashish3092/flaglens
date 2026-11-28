import test from 'node:test';
import assert from 'node:assert/strict';
import { buildFlagMatrix, detectDrift } from '../dist/index.js';

test('detectDrift flags differing enabled states and remote config values across environments', () => {
  const envs = [
    { id: 1, name: 'Development', api_key: 'dev_key', project: 10 },
    { id: 2, name: 'Production', api_key: 'prod_key', project: 10 },
  ];
  const features = [
    {
      id: 101,
      name: 'instant_checkout_drawer',
      type: 'STANDARD',
      default_enabled: true,
      initial_value: 'slide_over_v2',
    },
    {
      id: 102,
      name: 'synced_feature',
      type: 'STANDARD',
      default_enabled: true,
      initial_value: 'v1',
    },
  ];
  const statesByEnv = new Map([
    [
      'dev_key',
      [
        { id: 1, feature: 101, environment: 1, enabled: true, feature_state_value: 'slide_over_v2' },
        { id: 2, feature: 102, environment: 1, enabled: true, feature_state_value: 'v1' },
      ],
    ],
    [
      'prod_key',
      [
        { id: 3, feature: 101, environment: 2, enabled: false, feature_state_value: 'classic_modal' },
        { id: 4, feature: 102, environment: 2, enabled: true, feature_state_value: 'v1' },
      ],
    ],
  ]);

  const matrix = buildFlagMatrix(features, envs, statesByEnv);
  assert.equal(matrix.length, 2);

  const drifted = matrix.find((m) => m.feature.name === 'instant_checkout_drawer');
  assert.ok(drifted);
  assert.equal(drifted.hasDrift, true);
  assert.equal(drifted.driftReasons.length, 2);

  const synced = matrix.find((m) => m.feature.name === 'synced_feature');
  assert.ok(synced);
  assert.equal(synced.hasDrift, false);
  assert.equal(synced.driftReasons.length, 0);
});

test('buildFlagMatrix computes control + variant splits for multivariate experiment flags', () => {
  const envs = [{ id: 1, name: 'Development', api_key: 'dev_key', project: 10 }];
  const features = [
    {
      id: 201,
      name: 'pricing_hero_cta',
      type: 'MULTIVARIATE',
      default_enabled: true,
      initial_value: 'control_monthly_first',
      multivariate_options: [
        { id: 9, type: 'unicode', string_value: 'variant_annual_savings', default_percentage_allocation: 50 },
      ],
    },
  ];
  const statesByEnv = new Map([
    [
      'dev_key',
      [
        {
          id: 50,
          feature: 201,
          environment: 1,
          enabled: true,
          feature_state_value: 'control_monthly_first',
          multivariate_feature_state_values: [{ multivariate_feature_option: 9, percentage_allocation: 50 }],
        },
      ],
    ],
  ]);
  const experiments = [
    {
      id: 7,
      feature: 201,
      name: 'Annual vs Monthly Pricing Hero',
      hypothesis: 'Annual savings lifts checkout conversion',
      status: 'running',
    },
  ];

  const matrix = buildFlagMatrix(features, envs, statesByEnv, experiments);
  assert.equal(matrix[0].activeExperiment?.id, 7);
  const devSplits = matrix[0].environments.Development.multivariateSplits;
  assert.deepEqual(devSplits, [
    { optionId: -1, label: 'control_monthly_first', percentage: 50 },
    { optionId: 9, label: 'variant_annual_savings', percentage: 50 },
  ]);
});

test('detectDrift returns false for single-environment flags', () => {
  const res = detectDrift({
    Development: {
      environment: { id: 1, name: 'Development', api_key: 'k', project: 1 },
      featureStateId: 1,
      enabled: true,
      value: 'hello',
      multivariateSplits: [],
    },
  });
  assert.equal(res.hasDrift, false);
});
