import test from 'node:test';
import assert from 'node:assert/strict';
import { findFlagOccurrences } from '../dist/flagParser.mjs';

test('findFlagOccurrences extracts JS, React, Python, and Go Flagsmith SDK calls while ignoring comments', () => {
  const sampleCode = `
// flagsmith.hasFeature('commented_out_flag')
const dark = flagsmith.hasFeature('dark_neon_theme');
const variant = flagsmith.getValue("pricing_hero_cta");
const exp = flagsmith.getExperimentFlag(\`checkout_banner\`);
const flags = useFlags(['instant_checkout_drawer', 'ai_bundle_recommender']);
# Python example:
enabled = flags.is_feature_enabled("py_feature_flag")
val = flags.get_feature_value('py_remote_val')
// Go example:
ok, _ := flags.IsFeatureEnabled("go_checkout_v2")
`;

  const found = findFlagOccurrences(sampleCode);
  const names = found.map((f) => f.flagName);

  assert.deepEqual(names, [
    'dark_neon_theme',
    'pricing_hero_cta',
    'checkout_banner',
    'instant_checkout_drawer',
    'ai_bundle_recommender',
    'py_feature_flag',
    'py_remote_val',
    'go_checkout_v2',
  ]);

  assert.equal(found[0].method, 'hasFeature');
  assert.equal(found[3].method, 'useFlags');
  assert.equal(found[5].method, 'is_feature_enabled');
});
