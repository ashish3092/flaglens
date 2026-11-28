/**
 * Self-Hosted Flagsmith Experimentation Event Dispatcher
 * Sends $flag_exposure and conversion events directly to your self-hosted
 * Flagsmith /api/v1/events/ endpoint using X-Environment-Key authentication.
 */

export interface ExperimentEventLog {
  id: string;
  event: string;
  featureName?: string;
  identifier: string;
  value?: string | number | null;
  timestamp: number;
  status: 'sent' | 'failed';
}

export async function dispatchFlagsmithEvent(params: {
  apiUrl: string;
  environmentKey: string;
  event: string;
  identifier: string;
  featureName?: string;
  value?: string | number | null;
  metadata?: Record<string, unknown>;
}): Promise<ExperimentEventLog> {
  const baseApi = params.apiUrl.replace(/\/+$/, '');
  const endpoint = baseApi.endsWith('/api/v1') ? `${baseApi}/events/` : `${baseApi}/api/v1/events/`;
  const timestamp = Date.now();

  const payload = {
    events: [
      {
        event: params.event,
        identifier: params.identifier,
        timestamp,
        ...(params.featureName ? { feature_name: params.featureName } : {}),
        ...(params.value !== undefined && params.value !== null ? { value: params.value } : {}),
        ...(params.metadata ? { metadata: params.metadata } : {}),
      },
    ],
  };

  let status: 'sent' | 'failed' = 'failed';
  if (params.environmentKey) {
    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Environment-Key': params.environmentKey,
        },
        body: JSON.stringify(payload),
      });
      if (res.ok) status = 'sent';
    } catch {
      status = 'failed';
    }
  }

  return {
    id: `${timestamp}-${Math.random().toString(36).slice(2, 7)}`,
    event: params.event,
    featureName: params.featureName,
    identifier: params.identifier,
    value: params.value ?? null,
    timestamp,
    status,
  };
}
