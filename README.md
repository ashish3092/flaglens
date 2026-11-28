# FlagLens — Self-Hosted Open-Source Flagsmith DevKit & VS Code Studio

> **Built for Toggle Wars: The Flagsmith Experimentation Hackathon (WeMakeDevs)**
> **Primary Track:** Track 03 — *Build on Open Source Flagsmith*
> **Bonus Track Hooks (Rule 05):** Track 01 (*Live A/B Experiment in Demo Store*) & Track 04 (*Token-Efficient Agent Skill in `skills/`*)

**FlagLens** is everything you wish existed the moment you decide to self-host open-source **Flagsmith** with **Experimentation**:

1. **Zero-Friction Self-Hosted Flagsmith + Experimentation Stack (`docker-compose.yml` + `scripts/bootstrap.mjs`):** Spins up self-hosted open-source Flagsmith + PostgreSQL analytics (`EXPERIMENTATION_ENABLED=true`, `USE_POSTGRES_FOR_ANALYTICS=true`) and automatically provisions an admin user, Organisation, Master API Key, Project, `Development / Staging / Production` environments, 5 realistic feature flags (including a 50/50 multivariate A/B test), built-in Postgres Warehouse connection, Conversion & Revenue metrics, an active Experiment, app `.env`, `.flaglens.json`, and AI-agent MCP configs—in **one command**.
2. **Native VS Code Extension (`packages/vscode-flaglens` → `flaglens-1.0.0.vsix`):** Flagsmith has no official VS Code Marketplace extension. **FlagLens** brings your self-hosted Flagsmith instance right inside your code editor:
   - **Live Inline CodeLens** above `hasFeature()`, `getValue()`, `useFlags()`, Python & Go SDK calls (`● Dev: ON | ○ Prod: OFF [DRIFT] • Toggle Dev`).
   - **Rich Hover Popups** showing every environment's live state, remote config values, multivariate variant splits, drift warnings, and active experiment hypotheses.
   - **Cross-Environment Drift Detection & Production Guardrails** (`Promote → Prod` with an explicit confirmation diff modal).
   - **Missing-Flag Diagnostics + Quick-Fix (`Ctrl+.`)** to catch typos inline and create the missing flag directly in self-hosted Flagsmith.
   - **Sidebar Activity View** for Flags, Experiments, live Bayesian results inspection, 1-click **Simulate Experiment Traffic**, and 1-click **Export Self-Hosted MCP Config** for open-source GitHub coding agents (**Cline, OpenCode, Goose, Claude Code, Cursor**).
3. **Interactive Demo Store (`apps/demo-store`):** React + Vite storefront powered by the official `@flagsmith/flagsmith` JS SDK (`v12.6+`) that syncs live as you toggle flags in VS Code and streams real `$flag_exposure` and `checkout_completed` conversion events to `/api/v1/events/`.
4. **GitHub Codespaces 1-Click Cloud Setup (`.devcontainer/devcontainer.json`):** No local Docker? Click **Open in GitHub Codespaces**—Docker-in-Docker, Node.js, ports `8000` & `5173`, and the packaged `.vsix` build automatically.
5. **Token-Efficient Agent Skill (`skills/flagsmith-selfhosted-experiment/SKILL.md`):** Follows the `agentskills.io` specification using `@flagsmith/cli --json --jq` with an explicit human-in-the-loop Production approval gate.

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

    subgraph App["Interactive Sample App (React + Flagsmith SDK)"]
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

### Option A — GitHub Codespaces (Zero Local Docker Required!)
1. Push or open this repository on GitHub and click **Code → Codespaces → Create codespace on main**.
2. Wait for the devcontainer setup (`npm install && npm run build && npm run package:vsix`) to finish.
3. Run the 1-command self-hosted bootstrap:
   ```bash
   npm run setup
   ```
4. Stream simulated A/B test traffic into self-hosted Flagsmith Experimentation:
   ```bash
   npm run simulate
   ```
5. Start the live Demo Store:
   ```bash
   npm run dev:demo
   ```
6. Install the packaged VS Code extension right in Codespaces (or your local VS Code connected to Codespaces):
   ```bash
   code --install-extension flaglens-1.0.0.vsix
   ```
   Open `apps/demo-store/src/App.tsx` — **FlagLens auto-detects `.flaglens.json`** and illuminates every Flagsmith flag inline!

### Option B — Local Machine with Docker Desktop
```bash
git clone https://github.com/ashish3092/flaglens.git
cd flaglens
npm install
npm run build
npm run package:vsix
npm run setup        # Starts Flagsmith OSS on :8000 & auto-seeds flags + experiment
npm run simulate     # Streams 240 user exposures + conversions into Postgres warehouse
npm run dev:demo     # Starts interactive Demo Store on http://localhost:5173
code --install-extension flaglens-1.0.0.vsix
```

> **Reusing FlagLens with ANY Existing Self-Hosted Flagsmith Instance:**
> Install `flaglens-1.0.0.vsix` in VS Code, press `Ctrl+Shift+P` → **`FlagLens: Configure Self-Hosted Flagsmith Connection`**, and enter your instance URL (e.g. `https://flags.yourcompany.internal`) and Organisation Master API Key.

---

## How Flagsmith Powers Every Layer (Core Requirement)

Removing Flagsmith breaks the entire toolkit—Flagsmith is the live source of truth for every feature:

| Seeded Flag | Type | Purpose in Demo Store & VS Code |
| :--- | :--- | :--- |
| `pricing_hero_cta` | **MULTIVARIATE (A/B Experiment)** | 50/50 split between `control_monthly_first` and `variant_annual_savings`, linked to the **Checkout Conversion** & **Checkout Revenue** Bayesian metrics. |
| `instant_checkout_drawer` | Standard Boolean | **ON** in Dev/Staging, **OFF** in Production → intentionally demonstrates **Cross-Environment Drift Detection** and guarded **Promote → Prod**. |
| `ai_bundle_recommender` | Remote JSON Config | Controls `{ badge, discountPercent, highlightPlan }` dynamically without redeploying; editable live from the FlagLens VS Code sidebar. |
| `dark_neon_theme` | Standard Boolean | Flips the Demo Store between Cyber Emerald Dark and Clean Light within 2.5 seconds when toggled inside VS Code. |
| `promo_banner_copy` | Remote String Config | Live top announcement bar copy controlled via Flagsmith remote config. |

---

## Try the FlagLens Features Live

1. **Inline Live Toggling:** Open `apps/demo-store/src/App.tsx` in VS Code and click **`Toggle Development`** above `flagsmith.hasFeature('dark_neon_theme')` → watch the browser storefront transform in real time.
2. **Catch Flag Typos with Quick-Fix:** Type `flagsmith.hasFeature('typo_nonexistent_flag')` in `App.tsx` → a yellow diagnostic appears immediately → press `Ctrl+.` → **`FlagLens: Create flag "typo_nonexistent_flag" in self-hosted Flagsmith`**.
3. **Inspect & Fix Environment Drift:** Check the **FlagLens → Flags & Drift** sidebar → notice `instant_checkout_drawer` shows a **DRIFT** warning (`Dev: ON` vs `Prod: OFF`) → click **Promote → Prod** and observe the **Production Guardrail** modal.
4. **Live Bayesian Experimentation:** Click **Simulate Experiment Traffic** in the FlagLens sidebar (or run `npm run simulate`), then click the experiment to inspect live Bayesian computation results—or view the full chart in your self-hosted Flagsmith dashboard at `http://localhost:8000`.
5. **Connect Top Open-Source AI Agents:** Run **`FlagLens: Export Self-Hosted MCP Config`** to generate ready-to-use self-hosted MCP configs for **Cline, OpenCode, Goose, or Claude Code** (templates also live in `agent-configs/`).

---

## Workspace Layout

```text
flaglens/
├── .devcontainer/devcontainer.json             # 1-click GitHub Codespaces (Docker-in-Docker + ports)
├── docker-compose.yml                          # Self-hosted OSS Flagsmith + Postgres analytics + task processor
├── .env.example                                # Safe defaults for self-hosted deployment
├── scripts/
│   ├── bootstrap.mjs                           # Zero-touch idempotent setup (org, envs, flags, warehouse, experiment, MCP)
│   └── simulate-traffic.mjs                    # Streams realistic $flag_exposure & checkout_completed SDK events
├── packages/
│   ├── flagsmith-client/                       # Shared typed Management + Experimentation + Versioning v2 API client
│   └── vscode-flaglens/                        # Native VS Code Extension (bundles to flaglens-1.0.0.vsix)
├── apps/
│   └── demo-store/                             # Interactive React + Vite app using official `flagsmith` JS SDK
├── agent-configs/                              # MCP config templates for Cline, OpenCode, Claude Code & Goose
├── skills/flagsmith-selfhosted-experiment/
│   └── SKILL.md                                # Track 04 agentskills.io-compliant CLI workflow (--json --jq)
└── TRACK3_PLAN.md                              # Hackathon architecture & GitHub agent research plan
```

---

## Verification & Tests

```bash
npm run build         # Type-checks and builds client, VS Code extension bundle, and Demo Store
npm test              # Runs unit tests for drift detection, multivariate splits, and multi-language flag parser
npm run package:vsix  # Produces standalone installable flaglens-1.0.0.vsix
```

---

## License

MIT — built for developers running open-source Flagsmith everywhere.
