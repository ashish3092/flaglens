export type AuthScheme = 'Api-Key' | 'Token';

export interface FlagsmithClientConfig {
  apiUrl: string;
  apiToken: string;
  authScheme?: AuthScheme;
  projectId?: number;
  timeoutMs?: number;
}

export interface FlagsmithOrganisation {
  id: number;
  name: string;
}

export interface FlagsmithProject {
  id: number;
  name: string;
  organisation: number;
}

export interface FlagsmithEnvironment {
  id: number;
  name: string;
  api_key: string;
  project: number;
  use_v2_feature_versioning?: boolean;
}

export interface MultivariateOption {
  id: number;
  type: 'unicode' | 'int' | 'bool';
  string_value?: string | null;
  integer_value?: number | null;
  boolean_value?: boolean | null;
  default_percentage_allocation: number;
}

export interface FlagsmithFeature {
  id: number;
  name: string;
  type: 'STANDARD' | 'MULTIVARIATE';
  description?: string | null;
  initial_value?: string | null;
  default_enabled: boolean;
  is_archived?: boolean;
  created_date?: string;
  multivariate_options?: MultivariateOption[];
}

export interface MultivariateFeatureStateValue {
  id?: number;
  multivariate_feature_option: number;
  percentage_allocation: number;
}

export interface FlagsmithFeatureState {
  id: number;
  feature: number;
  environment: number;
  enabled: boolean;
  feature_state_value: string | number | boolean | null;
  feature_segment?: number | null;
  identity?: number | null;
  multivariate_feature_state_values?: MultivariateFeatureStateValue[];
}

export interface FlagsmithExperiment {
  id: number;
  feature: number;
  name: string;
  hypothesis: string;
  status: 'created' | 'running' | 'paused' | 'completed';
  created_at?: string;
  started_at?: string | null;
  ended_at?: string | null;
  rollout_decision?: 'control' | 'variant' | 'disable' | null;
  rollout_variant?: number | null;
}

export interface ExperimentVariantResult {
  variant_name?: string;
  value?: string;
  exposures?: number;
  conversions?: number;
  conversion_rate?: number;
  win_probability?: number;
  lift?: number;
  [key: string]: unknown;
}

export interface ExperimentResultsPayload {
  as_of?: string | null;
  is_final?: boolean;
  payload?: Record<string, unknown> | null;
  [key: string]: unknown;
}

export interface FlagEnvironmentSnapshot {
  environment: FlagsmithEnvironment;
  featureStateId: number;
  enabled: boolean;
  value: string | number | boolean | null;
  multivariateSplits: Array<{
    optionId: number;
    label: string;
    percentage: number;
  }>;
}

export interface FlagMatrixEntry {
  feature: FlagsmithFeature;
  environments: Record<string, FlagEnvironmentSnapshot>;
  hasDrift: boolean;
  driftReasons: string[];
  activeExperiment?: FlagsmithExperiment;
}

export interface WorkspaceSnapshot {
  apiUrl: string;
  project: FlagsmithProject;
  environments: FlagsmithEnvironment[];
  flags: FlagMatrixEntry[];
  experiments: FlagsmithExperiment[];
  fetchedAt: string;
}

export interface CreateFlagInput {
  name: string;
  description?: string;
  defaultEnabled?: boolean;
  initialValue?: string;
  type?: 'STANDARD' | 'MULTIVARIATE';
}

export interface ToggleFlagInput {
  environment: FlagsmithEnvironment;
  featureId: number;
  featureStateId: number;
  enabled: boolean;
  value?: string | number | boolean | null;
}

export interface SimulateTrafficResult {
  eventsSent: number;
  controlExposed: number;
  controlConverted: number;
  variantExposed: number;
  variantConverted: number;
  refreshed: boolean;
}
