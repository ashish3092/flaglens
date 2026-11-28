import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import flagsmith from '@flagsmith/flagsmith';
import { dispatchFlagsmithEvent, type ExperimentEventLog } from './flagsmithEvents';

type EnvChoice = 'Development' | 'Staging' | 'Production';

interface BundleConfig {
  badge: string;
  discountPercent: number;
  highlightPlan: string;
}

const ENV_KEYS: Record<EnvChoice, string> = {
  Development: import.meta.env.VITE_FLAGSMITH_ENV_KEY || '',
  Staging: import.meta.env.VITE_FLAGSMITH_STAGING_KEY || '',
  Production: import.meta.env.VITE_FLAGSMITH_PROD_KEY || '',
};

const API_URL = import.meta.env.VITE_FLAGSMITH_API_URL || 'http://localhost:8000/api/v1/';

function randomVisitorId(): string {
  return `visitor_${Math.floor(1000 + Math.random() * 9000)}`;
}

function parseBundleConfig(raw: unknown): BundleConfig {
  const fallback: BundleConfig = {
    badge: 'AI Recommended',
    discountPercent: 20,
    highlightPlan: 'pro_annual',
  };
  if (typeof raw !== 'string' || !raw.trim()) return fallback;
  try {
    const parsed = JSON.parse(raw) as Partial<BundleConfig>;
    return {
      badge: parsed.badge || fallback.badge,
      discountPercent: Number(parsed.discountPercent ?? fallback.discountPercent),
      highlightPlan: parsed.highlightPlan || fallback.highlightPlan,
    };
  } catch {
    return fallback;
  }
}

export function App() {
  const [envName, setEnvName] = useState<EnvChoice>('Development');
  const [visitorId, setVisitorId] = useState<string>(() => randomVisitorId());
  const [connected, setConnected] = useState<boolean>(false);
  const [syncCount, setSyncCount] = useState<number>(0);
  const [lastError, setLastError] = useState<string | null>(null);
  const [selectedPlan, setSelectedPlan] = useState<{ name: string; price: number; billing: string } | null>(null);
  const [checkoutDone, setCheckoutDone] = useState<string | null>(null);
  const [events, setEvents] = useState<ExperimentEventLog[]>([]);
  const lastExposureKeyRef = useRef<string>('');

  const activeEnvKey = ENV_KEYS[envName];

  // Live flags read through official Flagsmith JS SDK — inspected inline by FlagLens VS Code Extension!
  const darkNeonEnabled = flagsmith.hasFeature('dark_neon_theme');
  const instantCheckoutEnabled = flagsmith.hasFeature('instant_checkout_drawer');
  const aiBundleEnabled = flagsmith.hasFeature('ai_bundle_recommender');
  const promoBannerText = String(
    flagsmith.getValue('promo_banner_copy') || 'Toggle Wars Live: Self-Hosted Flagsmith Demo Store'
  );
  const pricingVariant = String(flagsmith.getValue('pricing_hero_cta') || 'control_monthly_first');
  const bundleConfig = useMemo(
    () => parseBundleConfig(flagsmith.getValue('ai_bundle_recommender')),
    // Re-parse whenever Flagsmith syncs new values
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [syncCount]
  );

  const isAnnualVariant = pricingVariant === 'variant_annual_savings';

  const recordExposureIfNeeded = useCallback(
    async (envKey: string, user: string, variantVal: string) => {
      const dedupeKey = `${envKey}:${user}:${variantVal}`;
      if (!envKey || lastExposureKeyRef.current === dedupeKey) return;
      lastExposureKeyRef.current = dedupeKey;

      const entry = await dispatchFlagsmithEvent({
        apiUrl: API_URL,
        environmentKey: envKey,
        event: '$flag_exposure',
        featureName: 'pricing_hero_cta',
        identifier: user,
        value: variantVal,
      });
      setEvents((prev) => [entry, ...prev].slice(0, 12));
    },
    []
  );

  useEffect(() => {
    let cancelled = false;
    let pollTimer: number | undefined;

    async function connect() {
      if (!activeEnvKey) {
        setConnected(false);
        setLastError('Missing environment key in apps/demo-store/.env — run `npm run setup` first.');
        return;
      }

      try {
        setLastError(null);
        await flagsmith.init({
          environmentID: activeEnvKey,
          api: API_URL,
          identity: visitorId,
          cacheFlags: false,
          onChange: () => {
            if (!cancelled) {
              setConnected(true);
              setSyncCount((c) => c + 1);
            }
          },
          onError: (err) => {
            if (!cancelled) {
              setConnected(false);
              setLastError(err instanceof Error ? err.message : 'Unable to reach self-hosted Flagsmith');
            }
          },
        });

        if (!cancelled) {
          setConnected(true);
          setSyncCount((c) => c + 1);
          const evaluatedVariant = String(flagsmith.getValue('pricing_hero_cta') || 'control_monthly_first');
          await recordExposureIfNeeded(activeEnvKey, visitorId, evaluatedVariant);
        }

        // Poll every 2.5s so toggling any flag in VS Code updates this browser tab live!
        pollTimer = window.setInterval(async () => {
          try {
            await flagsmith.getFlags();
            if (!cancelled) {
              setConnected(true);
              setSyncCount((c) => c + 1);
            }
          } catch {
            // Keep existing UI state during brief restarts
          }
        }, 2500);
      } catch (err) {
        if (!cancelled) {
          setConnected(false);
          setLastError(err instanceof Error ? err.message : 'Failed to connect to self-hosted Flagsmith');
        }
      }
    }

    connect();
    return () => {
      cancelled = true;
      if (pollTimer) window.clearInterval(pollTimer);
    };
  }, [activeEnvKey, visitorId, recordExposureIfNeeded]);

  const handleCheckoutConfirm = async () => {
    if (!selectedPlan) return;
    const entry = await dispatchFlagsmithEvent({
      apiUrl: API_URL,
      environmentKey: activeEnvKey,
      event: 'checkout_completed',
      identifier: visitorId,
      value: selectedPlan.price,
      metadata: {
        plan: selectedPlan.name,
        billing: selectedPlan.billing,
        variant: pricingVariant,
        checkout_mode: instantCheckoutEnabled ? 'instant_drawer' : 'classic_modal',
      },
    });
    setEvents((prev) => [entry, ...prev].slice(0, 12));
    setCheckoutDone(`Order confirmed for ${selectedPlan.name} ($${selectedPlan.price}) — event streamed to Flagsmith!`);
    setSelectedPlan(null);
  };

  const plans = isAnnualVariant
    ? [
        {
          id: 'pro_annual',
          name: 'Pro Annual',
          price: 149,
          billing: 'per year (Save 30%)',
          tagline: 'Best value for fast-shipping engineering teams',
          features: ['Unlimited self-hosted flags', 'Bayesian Experimentation', 'FlagLens VS Code Sync', 'MCP AI Agent Bridge'],
        },
        {
          id: 'pro_monthly',
          name: 'Pro Monthly',
          price: 29,
          billing: 'per month',
          tagline: 'Flexible month-to-month access',
          features: ['Unlimited self-hosted flags', 'Bayesian Experimentation', 'FlagLens VS Code Sync'],
        },
      ]
    : [
        {
          id: 'pro_monthly',
          name: 'Pro Monthly',
          price: 29,
          billing: 'per month',
          tagline: 'Start small and pay monthly',
          features: ['Unlimited self-hosted flags', 'Bayesian Experimentation', 'FlagLens VS Code Sync'],
        },
        {
          id: 'pro_annual',
          name: 'Pro Annual',
          price: 149,
          billing: 'per year',
          tagline: 'Lock in annual billing',
          features: ['Unlimited self-hosted flags', 'Bayesian Experimentation', 'FlagLens VS Code Sync', 'MCP AI Agent Bridge'],
        },
      ];

  return (
    <div className={`app-shell ${darkNeonEnabled ? 'theme-neon' : 'theme-light'}`}>
      {/* Live Remote Config Banner (`promo_banner_copy`) */}
      <div className="promo-banner">
        <span className="pill">REMOTE CONFIG</span>
        <span>{promoBannerText}</span>
      </div>

      {/* Header & Live Self-Hosted Control Bar */}
      <header className="topbar">
        <div className="brand">
          <span className="brand-dot" />
          <strong>FlagLens Store</strong>
          <span className={`status-chip ${connected ? 'ok' : 'offline'}`}>
            {connected ? `LIVE • ${API_URL.replace('/api/v1/', '')}` : 'OFFLINE'}
          </span>
        </div>

        <div className="controls">
          <div className="env-tabs" role="tablist" aria-label="Flagsmith Environment">
            {(['Development', 'Staging', 'Production'] as EnvChoice[]).map((e) => (
              <button
                key={e}
                className={envName === e ? 'active' : ''}
                onClick={() => {
                  setCheckoutDone(null);
                  setEnvName(e);
                }}
              >
                {e}
              </button>
            ))}
          </div>

          <button
            className="btn-secondary"
            onClick={() => {
              setCheckoutDone(null);
              setVisitorId(randomVisitorId());
            }}
            title="Switch user identity to test 50/50 multivariate A/B bucketing"
          >
            Visitor: <code>{visitorId}</code> ↻
          </button>
        </div>
      </header>

      {lastError && (
        <div className="error-banner">
          <strong>Self-Hosted Flagsmith Not Reachable:</strong> {lastError}
          <span> Run <code>npm run setup</code> in Docker / GitHub Codespaces, then this page auto-connects.</span>
        </div>
      )}

      {checkoutDone && (
        <div className="success-banner">
          <span>✓ {checkoutDone}</span>
          <button onClick={() => setCheckoutDone(null)}>Dismiss</button>
        </div>
      )}

      {/* Experiment Hero (`pricing_hero_cta` multivariate flag) */}
      <main className="container">
        <section className="hero">
          <div className="experiment-tag">
            A/B EXPERIMENT ACTIVE • <code>pricing_hero_cta</code> = <strong>{pricingVariant}</strong>
          </div>
          <h1>
            {isAnnualVariant
              ? 'Save 30% Immediately with Annual Self-Hosted Feature Flags'
              : 'Ship Safer Releases with Open-Source Feature Flags'}
          </h1>
          <p className="subtitle">
            Toggle flags inside <strong>VS Code (FlagLens)</strong> and watch this live storefront react in real time.
            Every visit records an exposure and every checkout streams a conversion event into self-hosted Flagsmith.
          </p>
        </section>

        {/* Pricing Cards */}
        <section className="pricing-grid">
          {plans.map((plan) => {
            const isHighlighted = aiBundleEnabled && bundleConfig.highlightPlan === plan.id;
            const effectivePrice = isHighlighted
              ? Math.round(plan.price * (1 - bundleConfig.discountPercent / 100))
              : plan.price;

            return (
              <article key={plan.id} className={`plan-card ${isHighlighted ? 'highlighted' : ''}`}>
                {isHighlighted && (
                  <div className="ai-badge">
                    ✦ {bundleConfig.badge} • {bundleConfig.discountPercent}% OFF
                  </div>
                )}
                <h2>{plan.name}</h2>
                <p className="plan-tagline">{plan.tagline}</p>
                <div className="price-row">
                  <span className="price">${effectivePrice}</span>
                  {isHighlighted && <span className="price-strike">${plan.price}</span>}
                  <span className="billing">{plan.billing}</span>
                </div>
                <ul className="feature-list">
                  {plan.features.map((item) => (
                    <li key={item}>✓ {item}</li>
                  ))}
                </ul>
                <button
                  className="btn-primary"
                  onClick={() => setSelectedPlan({ name: plan.name, price: effectivePrice, billing: plan.billing })}
                >
                  {isAnnualVariant && plan.id === 'pro_annual' ? 'Claim Annual Savings →' : `Choose ${plan.name}`}
                </button>
              </article>
            );
          })}
        </section>

        {/* Live Flag Inspector & Event Telemetry */}
        <section className="telemetry-grid">
          <div className="panel">
            <h3>Live Evaluated Flags ({envName})</h3>
            <table className="flag-table">
              <thead>
                <tr>
                  <th>Flag Key</th>
                  <th>State</th>
                  <th>Value / Variant</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td><code>pricing_hero_cta</code></td>
                  <td><span className="badge on">MULTIVARIATE</span></td>
                  <td><code>{pricingVariant}</code></td>
                </tr>
                <tr>
                  <td><code>instant_checkout_drawer</code></td>
                  <td><span className={`badge ${instantCheckoutEnabled ? 'on' : 'off'}`}>{instantCheckoutEnabled ? 'ON' : 'OFF'}</span></td>
                  <td>{instantCheckoutEnabled ? 'Slide-over Drawer' : 'Classic Modal'}</td>
                </tr>
                <tr>
                  <td><code>ai_bundle_recommender</code></td>
                  <td><span className={`badge ${aiBundleEnabled ? 'on' : 'off'}`}>{aiBundleEnabled ? 'ON' : 'OFF'}</span></td>
                  <td><code>{bundleConfig.badge} (-{bundleConfig.discountPercent}%)</code></td>
                </tr>
                <tr>
                  <td><code>dark_neon_theme</code></td>
                  <td><span className={`badge ${darkNeonEnabled ? 'on' : 'off'}`}>{darkNeonEnabled ? 'ON' : 'OFF'}</span></td>
                  <td>{darkNeonEnabled ? 'Cyber Emerald Dark' : 'Classic Light'}</td>
                </tr>
                <tr>
                  <td><code>promo_banner_copy</code></td>
                  <td><span className="badge on">REMOTE</span></td>
                  <td>{promoBannerText.slice(0, 36)}…</td>
                </tr>
              </tbody>
            </table>
          </div>

          <div className="panel">
            <h3>Experiment Event Stream → <code>/api/v1/events/</code></h3>
            {events.length === 0 ? (
              <p className="muted">Events will appear here as visitors evaluate experiments and complete checkouts.</p>
            ) : (
              <ul className="event-log">
                {events.map((ev) => (
                  <li key={ev.id}>
                    <span className={`ev-dot ${ev.status}`} />
                    <code>{ev.event}</code>
                    <span className="muted">
                      {ev.featureName ? `(${ev.featureName}=${ev.value})` : ev.value ? `($${ev.value})` : ''} • {ev.identifier}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>
      </main>

      {/* Checkout Flow: Instant Drawer (`instant_checkout_drawer=ON`) vs Classic Modal (`OFF`) */}
      {selectedPlan && (
        <div className="overlay" onClick={() => setSelectedPlan(null)}>
          <div
            className={instantCheckoutEnabled ? 'checkout-drawer' : 'checkout-modal'}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="checkout-header">
              <span className="pill">
                {instantCheckoutEnabled ? 'INSTANT CHECKOUT DRAWER (FLAG ON)' : 'CLASSIC CHECKOUT MODAL (FLAG OFF)'}
              </span>
              <button className="close-btn" onClick={() => setSelectedPlan(null)}>✕</button>
            </div>
            <h2>Complete Your Upgrade</h2>
            <p className="muted">
              Plan: <strong>{selectedPlan.name}</strong> ({selectedPlan.billing})
            </p>
            <div className="checkout-summary">
              <span>Total due today</span>
              <strong>${selectedPlan.price} USD</strong>
            </div>
            <p className="muted small">
              Clicking confirm sends a real <code>checkout_completed</code> conversion event to your self-hosted
              Flagsmith Experimentation warehouse for visitor <code>{visitorId}</code>.
            </p>
            <button className="btn-primary full" onClick={handleCheckoutConfirm}>
              Confirm & Track Conversion Event
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
