---
name: flagsmith-selfhosted-experiment
description: End-to-end workflow to audit feature flag usage, launch or verify a multivariate A/B experiment on a self-hosted Flagsmith instance using the Flagsmith CLI with token-efficient --json --jq filtering, inspect Bayesian results, and roll out the winning variant to Production only after explicit human approval. Use when a user asks to run, verify, or roll out an experiment on self-hosted Flagsmith.
license: MIT
compatibility: Requires @flagsmith/cli v2+, Node.js 20+, git, and a reachable self-hosted Flagsmith instance (Docker Compose or remote URL).
metadata:
  author: ashish3092
  version: "1.0"
  hackathon: toggle-wars-2026
---

# Flagsmith Self-Hosted Experimentation Workflow

Execute this workflow step by step. **Never skip the human approval gate before Production changes.** Always use `--json --jq` on every `flagsmith` CLI call so output stays compact and token-efficient.

## Phase 1 — Verify Self-Hosted Instance & CLI Context (Low-Token Check)

1. Confirm the self-hosted Flagsmith server is reachable and check CLI auth without dumping full payloads:

```bash
curl -sf "${FLAGSMITH_URL:-http://localhost:8000}/health" && echo "OK"
flagsmith api /projects/ --json --jq '[.results[]? // .[] | {id, name}]'
```

2. If no local instance is running yet in a FlagLens workspace, start and seed it in one step:

```bash
npm run setup
```

3. Extract only the environment keys needed for the target project (single compact JSON object):

```bash
flagsmith api "/environments/?project=${FLAGSMITH_PROJECT_ID}" \
  --json --jq '[.results[]? // .[] | {name, id, api_key}]'
```

## Phase 2 — Audit Codebase Flag References vs Self-Hosted Flagsmith

1. Scan the repository for Flagsmith SDK call sites using `git grep` (fast, zero-dependency, respects `.gitignore`):

```bash
git grep -nE "(hasFeature|getValue|getExperimentFlag|is_feature_enabled|useFlags)\(" -- ':!*.md'
```

2. Fetch only active flag names and types from Flagsmith:

```bash
flagsmith flag list --json --jq '[.[] | {name, enabled, value: .feature_state_value}]'
```

3. Compare code references against the Flagsmith list and report two concise lists to the user:
   - **Missing in Flagsmith (potential runtime typos)**
   - **Unused in code (potential flag debt)**

## Phase 3 — Verify Experiment Health & Simulate or Collect Events

1. Inspect active experiments in the target environment (compact projection only):

```bash
flagsmith api "/environments/${FLAGSMITH_DEV_ENV_KEY}/experiments/" \
  --json --jq '[.results[]? // .[] | {id, name, status, feature, hypothesis}]'
```

2. Evaluate the multivariate flag for two sample identities via the CLI to verify 50/50 variant assignment:

```bash
flagsmith evaluate --identity test_user_a --json \
  --jq '.flags[] | select(.feature.name == "pricing_hero_cta") | {enabled, value: .feature_state_value}'
flagsmith evaluate --identity test_user_b --json \
  --jq '.flags[] | select(.feature.name == "pricing_hero_cta") | {enabled, value: .feature_state_value}'
```

3. If running in Development/Staging without production traffic yet, stream simulated exposures and conversions:

```bash
node scripts/simulate-traffic.mjs --users=200
```

4. Fetch the latest Bayesian experiment results (trim verbose metadata to keep token usage minimal):

```bash
flagsmith api "/environments/${FLAGSMITH_DEV_ENV_KEY}/experiments/${FLAGSMITH_EXPERIMENT_ID}/results/" \
  --json --jq '{as_of, is_final, payload}'
```

## Phase 4 — Mandatory Human Approval Gate (Production Safety)

Before modifying **any** Production environment flag, completing an experiment, or rolling out a winner:

1. Present a concise decision summary to the user:
   - **Experiment Name & Hypothesis**
   - **Control vs Variant** conversion rates, lift, and win probability
   - **Exact Production mutation** you plan to execute (environment, flag name, winning value)
2. **STOP and wait for explicit human confirmation** (`yes` / `approve`). Never auto-approve Production mutations.

## Phase 5 — Roll Out Winner & Open Clean Follow-Up Diff

Only after receiving explicit human approval:

1. Complete the experiment or promote the winning variant value via the Flagsmith API/CLI.
2. Verify the live Production evaluation state using a single filtered CLI read:

```bash
flagsmith evaluate --identity prod_smoke_check --json \
  --jq '.flags[] | select(.feature.name == "pricing_hero_cta") | {enabled, value: .feature_state_value}'
```

3. Check `git status` and offer to open a cleanup PR (via `gh pr create`) removing losing variant branches once the winner has soaked safely.

## Token Efficiency Benchmark (Verified Live)

Measured against a live self-hosted Flagsmith instance via `node scripts/benchmark-skill-tokens.mjs`:

| Workflow Step | Raw API JSON | With `--json --jq` | Token Savings |
| :--- | :---: | :---: | :---: |
| List Projects | 135 tok | **10 tok** | 92.6% |
| List Environments | 379 tok | **48 tok** | 87.3% |
| List Flags & States | 1,795 tok | **117 tok** | 93.5% |
| List Experiments | 262 tok | **100 tok** | 61.8% |
| Inspect Experiment Results | 190 tok | **44 tok** | 76.8% |
| **Full Workflow Total** | **2,761 tok** | **319 tok** | **88.4% saved** |
