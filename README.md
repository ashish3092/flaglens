# FlagLens — Self-Hosted Open-Source Flagsmith DevKit & VS Code Studio

![License: MIT](https://img.shields.io/badge/License-MIT-10b981.svg)
![Track 03: Open Source Flagsmith](https://img.shields.io/badge/Toggle%20Wars-Track%2003%20%E2%80%A2%20Open%20Source%20Flagsmith-6366f1.svg)
![Tests: 5/5 Passing](https://img.shields.io/badge/Tests-5%2F5%20Passing-10b981.svg)
![VSIX Size: 19 KB](https://img.shields.io/badge/VS%20Code%20Extension-19%20KB%20.vsix-0ea5e9.svg)
![Token Savings: 88.4%](https://img.shields.io/badge/Track%2004%20Skill-88.4%25%20Token%20Savings-8b5cf6.svg)

> **Built for Toggle Wars: The Flagsmith Experimentation Hackathon (WeMakeDevs)**
> - **Primary Track:** Track 03 — *Build on Open Source Flagsmith*
> - **Bonus Track Hooks (Rule 05):** Track 01 (*Live Multivariate A/B Experiment in Demo Store*) & Track 04 (*Token-Efficient `agentskills.io` CLI Skill*)

**FlagLens** is everything you wish existed the moment you decide to self-host open-source **Flagsmith** with **Experimentation**:

1. **Zero-Friction Self-Hosted Flagsmith + Experimentation Stack (`docker-compose.yml` + `scripts/bootstrap.mjs`):** Spins up self-hosted open-source Flagsmith + PostgreSQL analytics (`EXPERIMENTATION_ENABLED=true`, `USE_POSTGRES_FOR_ANALYTICS=true`) and automatically provisions an admin account, Organisation, Master API Key, Project, `Development / Staging / Production` environments, 5 realistic feature flags (including a 50/50 multivariate A/B test), built-in PostgreSQL Data Warehouse connection, Conversion & Revenue metrics, an active running Experiment, app `.env`, `.flaglens.json`, and AI-agent MCP configs—in **one command**.
2. **Native VS Code Extension (`packages/vscode-flaglens` → `flaglens-1.0.0.vsix`):** Flagsmith has no official VS Code Marketplace extension. **FlagLens** brings your self-hosted Flagsmith instance directly inside your editor:
   - **Live Inline CodeLens** above `hasFeature()`, `getValue()`, `useFlags()`, Python & Go SDK calls (`● Dev: ON | ○ Prod: OFF [DRIFT] • Toggle Dev`).
   - **Rich Hover Popups** showing every environment's live state, remote config values, multivariate variant splits, drift warnings, and active experiment hypotheses.
   - **Cross-Environment Drift Detection & Production Guardrails** (`Promote → Prod` with an explicit human-in-the-loop confirmation diff modal).
   - **Missing-Flag Diagnostics + Quick-Fix (`Ctrl+.`)** to catch typos inline and create the missing flag directly in self-hosted Flagsmith.
   - **Sidebar Activity View** for Flags, Experiments, live Bayesian results inspection, 1-click **Simulate Experiment Traffic**, and 1-click **Export Self-Hosted MCP Config** for open-source GitHub coding agents (**Cline, OpenCode, Goose, Claude Code, Cursor**).
3. **Interactive Demo Store (`apps/demo-store`):** React + Vite storefront powered by the latest official **`@flagsmith/flagsmith` v12.6** SDK that syncs live as you toggle flags in VS Code and streams real `$flag_exposure` and `checkout_completed` conversion events to `/api/v1/events/`.
4. **GitHub Codespaces 1-Click Cloud Setup (`.devcontainer/devcontainer.json`):** No local Docker? Click **Code → Codespaces → Create codespace on main**—Docker-in-Docker, Node.js 22, forwarded ports (`8000`, `5173`), and the packaged `.vsix` build automatically.
5. **Token-Efficient Agent Skill (`skills/flagsmith-selfhosted-experiment/SKILL.md`):** Follows the `agentskills.io` specification using `@flagsmith/cli --json --jq` (**88.4% measured token reduction**) with an explicit Production human approval gate.

---

## Visual Walkthrough

### 1. Native VS Code Extension + Live Split-Screen Store Sync
![FlagLens VS Code CodeLens and Live Demo Store Sync](docs/images/vscode-live-sync.png)

### 2. Missing-Flag Quick-Fix Diagnostics & Production Safety Guardrails
![FlagLens Quick-Fix Diagnostics and Production Guardrail](docs/images/guardrails-and-quickfix.png)

### 3. Live Self-Hosted Flagsmith Experimentation Results (PostgreSQL Warehouse)
![FlagLens Self-Hosted Flagsmith Experimentation Results](docs/images/experiment-results.png)

### 4. 1-Click Self-Hosted AI-Agent MCP Bridge & Track 04 Skill Token Benchmark
![FlagLens MCP Bridge and Track 04 Skill Benchmark](docs/images/mcp-and-skill-benchmark.png)

---

## Architecture

```mermaid
flowchart LR
    subgraph SelfHosted["Self-Hosted Open Source Stack (Docker Compose / Codespaces)"]
        PG["PostgreSQL 15 (Flags + Analytics Warehouse)"]
        FS["Flagsmith OSS API & Dashboard (:8000)"]
        TP["Flagsmith Task Processor (:8001)"]
        FS --- PG
        TP --- PG
    end

    subgraph DevTools["FlagLens Developer Toolkit"]
        BOOT["Bootstrap & Traffic Simulator CLI"]
        VSC["VS Code Extension (flaglens-1.0.0.vsix)"]
        MCP["AI Coding Agents (Cline / OpenCode / Goose / Claude Code)"]
        SKILL["Track 04 Agent Skill (SKILL.md)"]
    end

    subgraph App["Interactive Sample App (React + @flagsmith/flagsmith v12)"]
        STORE["FlagLens Demo Store (:5173)"]
    end

    BOOT -->|"Management API /api/v1/"| FS
    VSC -->|"Read, Toggle, Drift & Promote"| FS
    MCP -->|"Self-Hosted /mcp/"| FS
    SKILL -.->|"@flagsmith/cli --json --jq"| FS
    STORE -->|"SDK Flags & /api/v1/events/"| FS
    VSC -.->|"Inline CodeLens & Diagnostics"| STORE
```

---

## 60-Second Quickstart (Local Docker or GitHub Codespaces)

### Option A — Local Machine with Docker Desktop
```bash
git clone https://github.com/ashish3092/flaglens.git
cd flaglens
npm install
npm run build
npm run package:vsix
npm run setup        # Starts Flagsmith OSS on :8000 & auto-seeds flags + experiment
npm run simulate     # Streams realistic user exposures + conversions into Postgres warehouse
npm run dev:demo     # Starts interactive Demo Store on http://localhost:5173
code --install-extension flaglens-1.0.0.vsix
```
*(Windows note: `scripts/docker-run.mjs` automatically locates Docker Desktop even if an IDE terminal hasn't refreshed `PATH`.)*

### Option B — GitHub Codespaces (Zero Local Docker Required)
1. Open [github.com/ashish3092/flaglens](https://github.com/ashish3092/flaglens) → click **Code → Codespaces → Create codespace on main**.
2. Once the devcontainer finishes (`npm install && npm run build && npm run package:vsix`), run:
   ```bash
   npm run setup && npm run simulate && code --install-extension flaglens-1.0.0.vsix && npm run dev:demo
   ```

### Option C — Reuse FlagLens With ANY Existing Self-Hosted Flagsmith Instance
Download `flaglens-1.0.0.vsix` from [**GitHub Releases**](https://github.com/ashish3092/flaglens/releases/latest), install it in VS Code:
```bash
code --install-extension flaglens-1.0.0.vsix
```
Then press `Ctrl+Shift+P` → **`FlagLens: Configure Self-Hosted Flagsmith Connection`** and point it to your self-hosted Flagsmith URL and API token.

---

## Verified Live Experimentation Results (Self-Hosted PostgreSQL Warehouse)

Our live A/B experiment **`Annual vs Monthly Pricing Hero`** tests whether highlighting annual savings upfront (`variant_annual_savings`) beats the monthly-first default (`control_monthly_first`) on the `checkout_completed` conversion metric:

| Variant (`pricing_hero_cta`) | Exposed Users (`n`) | Conversions (`checkout_completed`) | Conversion Rate | Relative Lift |
| :--- | :---: | :---: | :---: | :---: |
| **`control_monthly_first`** (Control) | 391 | 52 | **13.3%** | Baseline |
| **`variant_annual_savings`** (Variant) | 391 | 86 | **22.0%** | **+65.4% lift** |

*All 782 exposures and conversions are stored and computed natively inside self-hosted Flagsmith's built-in PostgreSQL warehouse (`http://localhost:8000` → Development → Experiments).*

---

## How Flagsmith Powers Every Layer (Core Requirement)

Removing Flagsmith breaks the entire toolkit—Flagsmith is the live source of truth for every feature:

| Seeded Flag | Type | Purpose in Demo Store & VS Code |
| :--- | :--- | :--- |
| `pricing_hero_cta` | **MULTIVARIATE (A/B Experiment)** | 50/50 split between `control_monthly_first` and `variant_annual_savings`, linked to **Checkout Conversion** & **Checkout Revenue** metrics. |
| `instant_checkout_drawer` | Standard Boolean | **ON** in Dev/Staging, **OFF** in Production → demonstrates **Cross-Environment Drift Detection** and guarded **Promote → Prod**. |
| `ai_bundle_recommender` | Remote JSON Config | Controls `{ badge, discountPercent, highlightPlan }` dynamically without redeploying; editable live from the FlagLens VS Code sidebar. |
| `dark_neon_theme` | Standard Boolean | Flips the Demo Store between Cyber Emerald Dark and Clean Light within 2.5s when toggled inside VS Code. |
| `promo_banner_copy` | Remote String Config | Live top announcement bar copy controlled via Flagsmith remote config. |

---

## Track 04 Agent Skill — Verified Token Efficiency Benchmark

Run `npm run benchmark:tokens` against your live self-hosted Flagsmith instance to reproduce these exact numbers for [`skills/flagsmith-selfhosted-experiment/SKILL.md`](skills/flagsmith-selfhosted-experiment/SKILL.md):

| Workflow Step | Raw Management API JSON | Filtered (`--json --jq`) | Token Savings |
| :--- | :---: | :---: | :---: |
| List Projects | 135 tok | **10 tok** | 92.6% |
| List Environments | 379 tok | **48 tok** | 87.3% |
| List Flags & States | 1,795 tok | **117 tok** | 93.5% |
| List Experiments | 262 tok | **100 tok** | 61.8% |
| Inspect Experiment Results | 190 tok | **44 tok** | 76.8% |
| **Total Full Workflow** | **2,761 tok** | **319 tok** | **88.4% saved** |

---

## Try the FlagLens Features Live

1. **Inline Live Toggling:** Open `apps/demo-store/src/App.tsx` in VS Code and click **`Toggle Development`** above `flagsmith.hasFeature('dark_neon_theme')` → watch the browser storefront at `http://localhost:5173` transform live.
2. **Catch Flag Typos with Quick-Fix:** Type `flagsmith.hasFeature('typo_nonexistent_flag')` in `App.tsx` → a yellow diagnostic appears immediately → press `Ctrl+.` → **`FlagLens: Create flag "typo_nonexistent_flag" in self-hosted Flagsmith`**.
3. **Inspect & Fix Environment Drift:** Open the **FlagLens → Flags & Drift** sidebar → notice `instant_checkout_drawer` shows a **DRIFT** warning (`Dev: ON` vs `Prod: OFF`) → click **Promote → Prod** and review the **Production Guardrail** modal.
4. **Live Bayesian Experimentation:** Click **Simulate Experiment Traffic** in the FlagLens sidebar (or run `npm run simulate`), then inspect live results inside VS Code or at `http://localhost:8000`.
5. **Connect Top Open-Source AI Agents:** Run **`FlagLens: Export Self-Hosted MCP Config`** to generate ready-to-use self-hosted MCP configs for **Cline, OpenCode, Goose, or Claude Code** (templates in `agent-configs/`).

---

## Workspace Layout

```text
flaglens/
├── .devcontainer/devcontainer.json             # 1-click GitHub Codespaces (Docker-in-Docker + ports)
├── docker-compose.yml                          # Self-hosted OSS Flagsmith + Postgres analytics + task processor
├── .env.example                                # Safe defaults for self-hosted deployment
├── scripts/
│   ├── docker-run.mjs                          # Cross-platform Docker launcher (auto-finds Windows Docker Desktop)
│   ├── bootstrap.mjs                           # Zero-touch idempotent setup (org, envs, flags, warehouse, experiment, MCP)
│   ├── simulate-traffic.mjs                    # Streams realistic $flag_exposure & checkout_completed SDK events
│   └── benchmark-skill-tokens.mjs              # Live token-efficiency benchmark for Track 04 Skill
├── packages/
│   ├── flagsmith-client/                       # Shared typed Management + Experimentation + Versioning v2 API client
│   └── vscode-flaglens/                        # Native VS Code Extension (bundles to 19 KB flaglens-1.0.0.vsix)
├── apps/
│   └── demo-store/                             # Interactive React + Vite app using official `@flagsmith/flagsmith` v12 SDK
├── agent-configs/                              # MCP config templates for Cline, OpenCode, Claude Code & Goose
├── skills/flagsmith-selfhosted-experiment/
│   └── SKILL.md                                # Track 04 agentskills.io-compliant CLI workflow (--json --jq)
└── TRACK3_PLAN.md                              # Hackathon architecture & GitHub agent research plan
```

---

## Verification & Tests

```bash
npm run build             # Type-checks and builds client, VS Code extension bundle, and Demo Store
npm test                  # Runs 5 unit & HTTP integration tests (drift, multivariate splits, parser, v2 fallback, events)
npm run package:vsix      # Produces standalone 19 KB installable flaglens-1.0.0.vsix
npm run benchmark:tokens  # Measures live Track 04 Skill token efficiency against self-hosted Flagsmith
```

---

## License

MIT — built for developers running open-source Flagsmith everywhere.
