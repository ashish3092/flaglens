import type {
  FlagEnvironmentSnapshot,
  FlagMatrixEntry,
  FlagsmithEnvironment,
  FlagsmithExperiment,
  FlagsmithFeature,
  FlagsmithFeatureState,
} from './types.js';

function normalizeValue(val: string | number | boolean | null | undefined): string {
  if (val === null || val === undefined) return '';
  return String(val);
}

/**
 * Computes a unified cross-environment flag matrix and detects configuration drift
 * (enabled mismatch or remote-config value mismatch across environments).
 */
export function buildFlagMatrix(
  features: FlagsmithFeature[],
  environments: FlagsmithEnvironment[],
  statesByEnvKey: Map<string, FlagsmithFeatureState[]>,
  experiments: FlagsmithExperiment[] = []
): FlagMatrixEntry[] {
  const experimentByFeatureId = new Map<number, FlagsmithExperiment>();
  for (const exp of experiments) {
    if (exp.status === 'running' || !experimentByFeatureId.has(exp.feature)) {
      experimentByFeatureId.set(exp.feature, exp);
    }
  }

  return features
    .filter((f) => !f.is_archived)
    .map((feature) => {
      const envSnapshots: Record<string, FlagEnvironmentSnapshot> = {};
      const optionLabels = new Map<number, string>();
      for (const opt of feature.multivariate_options || []) {
        const label =
          opt.string_value ??
          (opt.integer_value !== null && opt.integer_value !== undefined
            ? String(opt.integer_value)
            : opt.boolean_value !== null && opt.boolean_value !== undefined
              ? String(opt.boolean_value)
              : `variant_${opt.id}`);
        optionLabels.set(opt.id, label);
      }

      for (const env of environments) {
        const states = statesByEnvKey.get(env.api_key) || [];
        const match =
          states.find((s) => s.feature === feature.id && !s.feature_segment && !s.identity) ||
          states.find((s) => s.feature === feature.id);

        if (!match) continue;

        const splits = (match.multivariate_feature_state_values || []).map((mv) => ({
          optionId: mv.multivariate_feature_option,
          label: optionLabels.get(mv.multivariate_feature_option) || `variant_${mv.multivariate_feature_option}`,
          percentage: mv.percentage_allocation,
        }));

        // Include control allocation if multivariate options exist
        if (feature.type === 'MULTIVARIATE' && splits.length > 0) {
          const variantTotal = splits.reduce((acc, s) => acc + s.percentage, 0);
          const controlPct = Math.max(0, Math.round((100 - variantTotal) * 100) / 100);
          splits.unshift({
            optionId: -1,
            label: normalizeValue(match.feature_state_value ?? feature.initial_value) || 'control',
            percentage: controlPct,
          });
        }

        envSnapshots[env.name] = {
          environment: env,
          featureStateId: match.id,
          enabled: Boolean(match.enabled),
          value: match.feature_state_value ?? null,
          multivariateSplits: splits,
        };
      }

      const { hasDrift, driftReasons } = detectDrift(envSnapshots);

      return {
        feature,
        environments: envSnapshots,
        hasDrift,
        driftReasons,
        activeExperiment: experimentByFeatureId.get(feature.id),
      };
    })
    .sort((a, b) => a.feature.name.localeCompare(b.feature.name));
}

export function detectDrift(
  envSnapshots: Record<string, FlagEnvironmentSnapshot>
): { hasDrift: boolean; driftReasons: string[] } {
  const entries = Object.values(envSnapshots);
  if (entries.length < 2) {
    return { hasDrift: false, driftReasons: [] };
  }

  const driftReasons: string[] = [];

  const enabledStates = new Set(entries.map((e) => e.enabled));
  if (enabledStates.size > 1) {
    const summary = entries
      .map((e) => `${e.environment.name}: ${e.enabled ? 'ON' : 'OFF'}`)
      .join(' vs ');
    driftReasons.push(`Toggle state differs (${summary})`);
  }

  const values = new Set(entries.map((e) => normalizeValue(e.value)));
  if (values.size > 1) {
    const summary = entries
      .map((e) => `${e.environment.name}: "${truncate(normalizeValue(e.value), 24)}"`)
      .join(' vs ');
    driftReasons.push(`Remote config value differs (${summary})`);
  }

  return {
    hasDrift: driftReasons.length > 0,
    driftReasons,
  };
}

function truncate(str: string, max: number): string {
  return str.length > max ? `${str.slice(0, max - 1)}…` : str;
}
