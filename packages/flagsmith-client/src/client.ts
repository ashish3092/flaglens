import { buildFlagMatrix } from './drift.js';
import type {
  AuthScheme,
  CreateFlagInput,
  ExperimentResultsPayload,
  FlagsmithClientConfig,
  FlagsmithEnvironment,
  FlagsmithExperiment,
  FlagsmithFeature,
  FlagsmithFeatureState,
  FlagsmithProject,
  SimulateTrafficResult,
  ToggleFlagInput,
  WorkspaceSnapshot,
} from './types.js';

interface PaginatedResponse<T> {
  count?: number;
  next?: string | null;
  results?: T[];
}

export class FlagsmithApiError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly endpoint: string,
    public readonly body?: unknown
  ) {
    super(message);
    this.name = 'FlagsmithApiError';
  }
}

export class FlagsmithManagementClient {
  private readonly baseUrl: string;
  private readonly apiToken: string;
  private readonly authScheme: AuthScheme;
  private readonly projectId?: number;
  private readonly timeoutMs: number;

  constructor(config: FlagsmithClientConfig) {
    this.baseUrl = config.apiUrl.replace(/\/+$/, '');
    this.apiToken = config.apiToken.trim();
    this.authScheme = config.authScheme || (this.apiToken.startsWith('ser.') ? 'Api-Key' : 'Token');
    this.projectId = config.projectId;
    this.timeoutMs = config.timeoutMs ?? 12_000;
  }

  get apiUrl(): string {
    return this.baseUrl;
  }

  private async request<T>(
    apiPath: string,
    options: { method?: string; body?: unknown; headers?: Record<string, string> } = {}
  ): Promise<T> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);

    try {
      const headers: Record<string, string> = {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        ...(this.apiToken ? { Authorization: `${this.authScheme} ${this.apiToken}` } : {}),
        ...(options.headers || {}),
      };

      const url = apiPath.startsWith('http') ? apiPath : `${this.baseUrl}${apiPath}`;
      const res = await fetch(url, {
        method: options.method || 'GET',
        headers,
        body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
        signal: controller.signal,
      });

      const raw = await res.text();
      let parsed: unknown = null;
      try {
        parsed = raw ? JSON.parse(raw) : null;
      } catch {
        parsed = raw;
      }

      if (!res.ok) {
        const msg =
          typeof parsed === 'string' && parsed
            ? parsed
            : JSON.stringify(parsed ?? { status: res.status });
        throw new FlagsmithApiError(
          `Flagsmith API ${res.status} on ${options.method || 'GET'} ${apiPath}: ${msg}`,
          res.status,
          apiPath,
          parsed
        );
      }

      return parsed as T;
    } finally {
      clearTimeout(timer);
    }
  }

  private unwrapList<T>(payload: T[] | PaginatedResponse<T>): T[] {
    if (Array.isArray(payload)) return payload;
    return payload?.results || [];
  }

  async checkHealth(): Promise<boolean> {
    try {
      const res = await fetch(`${this.baseUrl}/health`);
      return res.ok;
    } catch {
      return false;
    }
  }

  async listProjects(): Promise<FlagsmithProject[]> {
    const data = await this.request<FlagsmithProject[] | PaginatedResponse<FlagsmithProject>>(
      '/api/v1/projects/'
    );
    return this.unwrapList(data);
  }

  async listEnvironments(projectId: number): Promise<FlagsmithEnvironment[]> {
    const data = await this.request<FlagsmithEnvironment[] | PaginatedResponse<FlagsmithEnvironment>>(
      `/api/v1/environments/?project=${projectId}`
    );
    const envs = this.unwrapList(data);
    // Keep canonical order: Development -> Staging -> Production -> others
    const order = (name: string) => {
      const low = name.toLowerCase();
      if (low.includes('dev')) return 0;
      if (low.includes('stag')) return 1;
      if (low.includes('prod')) return 2;
      return 3;
    };
    return envs.sort((a, b) => order(a.name) - order(b.name) || a.name.localeCompare(b.name));
  }

  async listFeatures(projectId: number): Promise<FlagsmithFeature[]> {
    const data = await this.request<FlagsmithFeature[] | PaginatedResponse<FlagsmithFeature>>(
      `/api/v1/projects/${projectId}/features/?page_size=200`
    );
    return this.unwrapList(data);
  }

  async listFeatureStates(environmentApiKey: string): Promise<FlagsmithFeatureState[]> {
    const data = await this.request<FlagsmithFeatureState[] | PaginatedResponse<FlagsmithFeatureState>>(
      `/api/v1/environments/${environmentApiKey}/featurestates/?page_size=200`
    );
    return this.unwrapList(data);
  }

  async listExperiments(environmentApiKey: string): Promise<FlagsmithExperiment[]> {
    try {
      const data = await this.request<FlagsmithExperiment[] | PaginatedResponse<FlagsmithExperiment>>(
        `/api/v1/environments/${environmentApiKey}/experiments/`
      );
      return this.unwrapList(data);
    } catch {
      return [];
    }
  }

  async getExperimentResults(
    environmentApiKey: string,
    experimentId: number
  ): Promise<ExperimentResultsPayload | null> {
    try {
      return await this.request<ExperimentResultsPayload>(
        `/api/v1/environments/${environmentApiKey}/experiments/${experimentId}/results/`
      );
    } catch {
      return null;
    }
  }

  async refreshExperimentStats(environmentApiKey: string, experimentId: number): Promise<boolean> {
    let ok = false;
    for (const action of ['exposures/refresh', 'results/refresh']) {
      try {
        await this.request(
          `/api/v1/environments/${environmentApiKey}/experiments/${experimentId}/${action}/`,
          { method: 'POST', body: {} }
        );
        ok = true;
      } catch {
        // Ignore rate-limit throttle (min refresh interval)
      }
    }
    return ok;
  }

  async fetchWorkspaceSnapshot(overrideProjectId?: number): Promise<WorkspaceSnapshot> {
    const projects = await this.listProjects();
    if (projects.length === 0) {
      throw new Error('No Flagsmith projects found on this self-hosted instance.');
    }

    const targetId = overrideProjectId ?? this.projectId;
    const project = (targetId ? projects.find((p) => p.id === targetId) : undefined) || projects[0];
    const environments = await this.listEnvironments(project.id);
    const features = await this.listFeatures(project.id);

    const statesByEnvKey = new Map<string, FlagsmithFeatureState[]>();
    const allExperiments: FlagsmithExperiment[] = [];

    await Promise.all(
      environments.map(async (env) => {
        const [states, experiments] = await Promise.all([
          this.listFeatureStates(env.api_key),
          this.listExperiments(env.api_key),
        ]);
        statesByEnvKey.set(env.api_key, states);
        for (const exp of experiments) {
          allExperiments.push(exp);
        }
      })
    );

    const flags = buildFlagMatrix(features, environments, statesByEnvKey, allExperiments);

    return {
      apiUrl: this.baseUrl,
      project,
      environments,
      flags,
      experiments: allExperiments,
      fetchedAt: new Date().toISOString(),
    };
  }

  async createFeature(projectId: number, input: CreateFlagInput): Promise<FlagsmithFeature> {
    return this.request<FlagsmithFeature>(`/api/v1/projects/${projectId}/features/`, {
      method: 'POST',
      body: {
        name: input.name,
        type: input.type || 'STANDARD',
        description: input.description || 'Created directly from FlagLens VS Code Extension',
        default_enabled: input.defaultEnabled ?? false,
        initial_value: input.initialValue ?? '',
      },
    });
  }

  /**
   * Toggles or updates a feature state. Automatically falls back to Flagsmith's
   * Feature Versioning v2 endpoint if the target environment has v2 enabled.
   */
  async updateFeatureState(input: ToggleFlagInput): Promise<void> {
    const body: Record<string, unknown> = { enabled: input.enabled };
    if (input.value !== undefined) {
      body.feature_state_value = input.value;
    }

    try {
      await this.request(
        `/api/v1/environments/${input.environment.api_key}/featurestates/${input.featureStateId}/`,
        { method: 'PATCH', body }
      );
    } catch (err) {
      if (err instanceof FlagsmithApiError && err.status === 400) {
        await this.request(
          `/api/v1/environments/${input.environment.id}/features/${input.featureId}/versions/`,
          {
            method: 'POST',
            body: {
              publish_immediately: true,
              feature_states_to_update: [
                {
                  feature: input.featureId,
                  enabled: input.enabled,
                  ...(input.value !== undefined
                    ? {
                        feature_state_value: {
                          type: 'unicode',
                          string_value: String(input.value ?? ''),
                        },
                      }
                    : {}),
                },
              ],
            },
          }
        );
      } else {
        throw err;
      }
    }
  }

  /**
   * Streams realistic exposure + conversion events to self-hosted Flagsmith
   * (/api/v1/events/) and triggers Bayesian results computation.
   */
  async simulateExperimentTraffic(options: {
    environmentApiKey: string;
    featureName: string;
    controlValue: string;
    variantValue: string;
    conversionEvent: string;
    users?: number;
    controlRate?: number;
    variantRate?: number;
    experimentId?: number;
  }): Promise<SimulateTrafficResult> {
    const users = options.users ?? 120;
    const controlRate = options.controlRate ?? 0.14;
    const variantRate = options.variantRate ?? 0.24;
    const now = Date.now();
    const runId = Math.floor(now / 1000);
    const events: Array<Record<string, unknown>> = [];

    let controlExposed = 0;
    let controlConverted = 0;
    let variantExposed = 0;
    let variantConverted = 0;

    // Keep timestamps within the most recent 2s window so they always fall after experiment.started_at
    const windowStart = now - 2000;
    const windowSpan = 1600;

    for (let i = 0; i < users; i++) {
      const isVariant = i % 2 === 1;
      const val = isVariant ? options.variantValue : options.controlValue;
      const id = `flaglens_sim_${runId}_${i + 1}`;
      const ts = Math.floor(windowStart + (i / users) * windowSpan);

      events.push({
        event: '$flag_exposure',
        feature_name: options.featureName,
        identifier: id,
        timestamp: ts,
        value: val,
      });

      const r = Math.abs(Math.sin(runId + i * 19.37) * 10000) % 1;
      const converted = r < (isVariant ? variantRate : controlRate);
      if (isVariant) {
        variantExposed++;
        if (converted) variantConverted++;
      } else {
        controlExposed++;
        if (converted) controlConverted++;
      }

      if (converted) {
        events.push({
          event: options.conversionEvent,
          identifier: id,
          timestamp: Math.min(now, ts + 150),
          value: isVariant ? 149 : 29,
        });
      }
    }

    for (let i = 0; i < events.length; i += 100) {
      await this.request('/api/v1/events/', {
        method: 'POST',
        headers: { 'X-Environment-Key': options.environmentApiKey },
        body: { events: events.slice(i, i + 100) },
      });
    }

    let refreshed = false;
    if (options.experimentId) {
      refreshed = await this.refreshExperimentStats(options.environmentApiKey, options.experimentId);
    }

    return {
      eventsSent: events.length,
      controlExposed,
      controlConverted,
      variantExposed,
      variantConverted,
      refreshed,
    };
  }
}
