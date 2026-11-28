# Toggle Wars — Track 3 Master Plan (`Build on Open Source Flagsmith`)

> **Deadline Alert (Rule 03):** Hacking runs until **8:00 PM IST on Sunday, Nov 29, 2026** (no late submissions). This plan is scoped to ship a polished, reproducible, demo-ready **Track 3 (PS5 + GTA 6 bundle)** submission well before the cutoff—with optional **Multi-Track eligibility under Rule 05**!

---

## 0. Hackathon Rules & Official Technical Grounding

### Key Rules to Never Miss
- **Rule 03 (Hard Deadline):** **8:00 PM IST, Nov 29, 2026** — no late submissions.
- **Rule 05 (Multi-Track Advantage!):** Flagsmith must be core (removing it breaks the app). **You CAN enter more than one track**, and your project is judged independently in each track you enter!
  - **Primary Target — Track 03 (PS5 + GTA 6):** Self-hosted OSS Flagsmith + Native VS Code Extension (`FlagLens`) + 1-command Docker Bootstrapper + Demo App.
  - **Clean Optional Add-Ons (Zero Bloat, Same Repo):**
    - **Track 01 (\$2,000):** Our included `demo-store` runs a real multivariate A/B experiment (clear hypothesis, simulated traffic, real Bayesian win probability & lift).
    - **Track 04 (\$500):** Bundle a token-efficient, `agentskills.io`-compliant `SKILL.md` using `@flagsmith/cli --json --jq` for self-hosted experiment setup + winner rollout.
    - **Track 02 (\$1,000):** Self-hosted Flagsmith MCP bridge + human-in-the-loop approval flow before Production toggles / rollouts.
- **Rule 07:** AI coding assistants are allowed — make sure you understand and can explain every piece of submitted code.
- **Rule 08 (Mandatory Submission Checklist):**
  1. Public GitHub repository
  2. Clear `README.md` with setup steps + how Flagsmith was used
  3. Short working demo video (2–3 minutes)

### Verified Official SDK, CLI & Self-Hosting Specs (from Resources)
- **Self-Hosted Docker Compose:** Official `Flagsmith/flagsmith` `docker-compose.yml` includes **Experimentation by default** (`docs.flagsmith.com/deployment-self-hosting/hosting-guides/docker#experimentation`).
- **Experimentation SDK Requirements:**
  - Use JS/React SDK **`12.4.0+`** (or Node `9.1.0+` / Python `6.3.0+`).
  - Initialize with `enableEvents: true` pointing at your self-hosted API URL (`http://localhost:8000/api/v1/`).
  - Identify users consistently (`flagsmith.identify(userId)`).
  - Evaluating a multivariate experiment flag automatically records **exposure**; track conversions via `flagsmith.trackEvent('event_name', { value })` matching your dashboard metric name.
- **Official CLI (`@flagsmith/cli`):** Supports `--json` and `--jq '<expr>'` (`flagsmith flag list`, `flagsmith evaluate`, `flagsmith environment document`, `flagsmith api /projects/`).
- **Agent Skills Spec (`agentskills.io/specification`):** Folder `<skill-name>/SKILL.md` with required YAML frontmatter (`name` lowercase `a-z0-9-` <= 64 chars matching folder name, `description` <= 1024 chars, optional `license`, `compatibility`, `metadata`).

### Official Reference Links
- [Experimentation Docs](https://docs.flagsmith.com/experimentation) | [Self-Host Docker Compose](https://docs.flagsmith.com/deployment-self-hosting/hosting-guides/docker#experimentation) | [Example: PayPal Button](https://docs.flagsmith.com/experimentation/example-paypal-button)
- [Experimentation Demo App](https://github.com/Flagsmith/experimentation-demo-app) | [Coding Agent Setup Prompt](https://docs.flagsmith.com/experimentation/set-up-with-a-coding-agent)
- [Flagsmith CLI Docs](https://docs.flagsmith.com/integrating-with-flagsmith/CLI) | [Agent Skills Spec](https://agentskills.io/specification) | [Bayesian Stats Glossary](https://docs.flagsmith.com/experimentation/statistics)
- [Flagsmith Discord](https://discord.gg/hFhxNtXzgm) (for live help during hacking)

---

## 1. GitHub Exploration: Best Open-Source Agents & Flagsmith Ecosystem

### A. Top Open-Source AI Coding Agents on GitHub (2026)

| Agent | GitHub Repo | Approx. Stars | Interface | Why It Matters Here |
| :--- | :--- | :--- | :--- | :--- |
| **OpenCode** | `opencode-ai/opencode` | ~170k–200k+ | Terminal TUI / Desktop / IDE | Model-agnostic (75+ providers + Ollama), fast Go/Bubble Tea TUI, native MCP & LSP support. |
| **OpenHands** | `All-Hands-AI/OpenHands` | ~70k–85k+ | Self-hosted Web UI / Docker | Full autonomous SWE platform for multi-file repo engineering in isolated sandboxes. |
| **Cline** | `cline/cline` | ~60k–67k+ | VS Code / JetBrains | Best open-source IDE coding agent with explicit human-in-the-loop approval + MCP support. |
| **Goose** | `block/goose` | ~48k–54k+ | Desktop / CLI | Linux Foundation (AAIF) tool-driven agent built around deep MCP extensibility. |
| **Aider** | `Aider-AI/aider` | ~45k–48k+ | Terminal CLI | Git-native coding agent that creates clean atomic commits on every change. |
| **Roo Code** | `RooCodeInc/Roo-Code` | Fast-growing | VS Code Extension | Highly customizable fork of Cline with custom modes/personas and MCP workflows. |

### B. Top Open-Source Agent Orchestration Frameworks on GitHub

| Framework | GitHub Repo | Approx. Stars | Language | Best Use Case |
| :--- | :--- | :--- | :--- | :--- |
| **AutoGen** | `microsoft/autogen` | ~62k | Python / Multi | Multi-agent event-driven collaboration & tool calling. |
| **CrewAI** | `crewAIInc/crewAI` | ~48k–52k | Python | Role-based multi-agent pipelines (e.g., planner, coder, reviewer). |
| **LangGraph** | `langchain-ai/langgraph` | ~45k | Python / TS | Stateful graph workflows with human-in-the-loop checkpoints. |
| **Mastra** | `mastra-ai/mastra` | ~25k–30k | TypeScript | Full-stack TypeScript agent framework with workflows & MCP. |
| **PydanticAI** | `pydantic/pydantic-ai` | ~21k | Python | Type-safe, schema-validated production AI agents. |

### C. Official & Community Flagsmith GitHub Ecosystem

| Repo / Tool | Purpose | Relevance to Track 3 |
| :--- | :--- | :--- |
| **`Flagsmith/flagsmith`** | Open-source core platform (Django API + React UI + Postgres + Experimentation + built-in MCP Server). | **Core foundation** we self-host via Docker Compose (`USE_POSTGRES_FOR_ANALYTICS=true`, `ALLOW_ADMIN_INITIATION_VIA_CLI=true`). |
| **`Flagsmith/flagsmith-cli`** | Official Go CLI (`@flagsmith/cli`) for managing flags, environments, and local evaluations. | Great companion for bootstrapping & scripting workflows. |
| **`Flagsmith/edge-proxy` & `edge-proxy-rs`** | Self-hostable Python & Rust (Axum, 6–10x faster) low-latency local evaluation proxies. | Optional stretch add-on for self-hosted architecture showcase. |
| **`Flagsmith/flagsmith-backstage-plugin`** | Official Backstage developer portal plugin. | Proves Flagsmith values reusable developer portal tooling. |
| **`Flagsmith/warehouse-delivery`** | Streams experiment/evaluation events to external data warehouses. | Context for how Flagsmith Experimentation scales beyond Postgres. |
| **Flagsmith MCP Server (`flagsmith-mcp`)** | Built-in Streamable HTTP / local MCP connecting coding agents (OpenCode, Cline, Claude Code, Cursor, Goose) to the Management API. | Lets our Track 3 self-hosted setup be **AI-Agent Ready out of the box**! |

### D. Verified Ecosystem Gaps (Why Track 3 Is Wide Open!)

1. **No official VS Code extension exists on the VS Code Marketplace** for Flagsmith! Developers must constantly leave their editor to check flag states, multivariate splits, or toggle flags across environments.
2. **Self-hosting "Bootstrap Friction":** Running open-source Flagsmith locally requires manually wiring `docker-compose.yml`, hitting the onboarding wizard, creating an org/project/environments, enabling Postgres analytics for Experimentation, creating multivariate flags/metrics, copying SDK keys into `.env`, and configuring MCP for coding agents.
3. **No lightweight cross-environment Terminal Dashboard (TUI) or live Editor Guardrails** (like flagging typos / non-existent flag keys in code or showing live Bayesian Experimentation stats right next to code).

---

## 2. Track 3 Strategy & Project Options

> **What Track 3 Judges Score On:**
> 1. **Self-hosted Flagsmith** (running OSS Flagsmith yourself, not just SaaS)
> 2. **Integrations and plugins** (real dev tool / IDE extension / TUI / plugin)
> 3. **Developer tools** (solves a pain point you hit while setting it up)
> 4. **Easy for others to reuse** (1-command setup, sane defaults, clean README, working demo)
> 5. **Core Flagsmith + Experimentation usage** (removing Flagsmith breaks the tool)

### Option 1 (Recommended): **FlagLens** — *VS Code Extension + One-Command Self-Hosted Flagsmith & AI-Agent DevKit*
Build the missing **VS Code Extension for Open-Source Flagsmith** packaged with a **1-command self-hosted Flagsmith + Experimentation bootstrapper** and **live demo app**.
- **Self-Hosted Stack (`docker/` + `cli/`):** One command launches self-hosted Flagsmith + Postgres analytics, auto-bootstraps Admin/Org/Project/Environments (`Dev`, `Staging`, `Prod`), seeds feature flags + a live multivariate A/B experiment, writes `.env` for the demo app, and generates ready-to-use `mcp.json` configs for **Cline, OpenCode, Goose, Cursor, and Claude Code**.
- **VS Code Extension (`packages/vscode-flaglens` — installable `.vsix`):**
  - **Inline CodeLens & Live Badges** directly above `flagsmith.hasFeature(...)`, `flagsmith.getValue(...)`, and `useFlags([...])` across JS/TS/React/Python files (e.g., `● Dev: ON | ○ Prod: OFF | Toggle`).
  - **Rich Hover Popups** displaying flag values, multivariate variant splits, and live experiment telemetry.
  - **Sidebar Activity View ("FlagLens"):** Tree of Environments -> Flags & Experiments, 1-click toggle (with safety confirmation for `Production`), cross-environment **Drift Detection** (`Dev != Prod`), and a **Simulate Experiment Traffic** button to watch Flagsmith's Bayesian stats update live.
  - **Live Code Diagnostics:** Highlights references to undefined/typo flag keys in your editor with a Quick-Fix to create the flag in your self-hosted Flagsmith instance.
  - **AI Agent Bridge:** Command `FlagLens: Export Self-Hosted MCP Config` so any GitHub coding agent (Cline, OpenCode, Goose, Claude Code) connects to your local Flagsmith immediately.
- **Included Sample App (`apps/demo-store`):** Sleek React/Vite storefront connected to self-hosted Flagsmith so toggling a flag in VS Code updates the live UI instantly and fires real conversion events into Flagsmith Experimentation.
- **Why it wins:** Directly hits **every** Track 3 judge criterion, fills the #1 missing official tool in Flagsmith's ecosystem, looks extraordinary in a 2–3 minute video, and leverages Node.js + VS Code already installed on this machine.

### Option 2: **FlagTerm** — *Interactive Terminal Dashboard (TUI) + Self-Hosted Flagsmith Docker Kit*
- A sleek keyboard-driven TUI (`npx flagterm` using React Ink / TypeScript) to manage flags across `Dev / Staging / Prod` side-by-side, inspect drift diffs, toggle flags safely, view live Experimentation lift/win-probability bars, and launch AI agent commands (`OpenCode` / `Aider` / `Flagsmith CLI`).
- **Pros:** Very fast to build (~8 hours), clean npm package, zero VS Code API quirks.
- **Cons:** Slightly less "wow" visual factor for judges than live inline VS Code CodeLens + browser sync.

### Option 3: **FlagDock** — *Drop-in React DevTools Overlay + Self-Hosted Starter Template*
- An installable npm package (`@flagdock/react`) that renders a floating in-browser developer control panel for self-hosted Flagsmith (flip flags, force multivariate variants per session, fire test experiment events, inspect raw evaluation payloads) + 1-command self-hosted Docker Compose starter.
- **Pros:** Instant browser demo, super easy to reuse in React/Next.js apps.
- **Cons:** Narrower scope (web frontend only vs full multi-language IDE tooling).

---

## 3. Ready-to-Use Track 3 Project Description (for Option 1: `FlagLens`)

> Ready to use for the WeMakeDevs submission page and `README.md`:

### **FlagLens: Self-Hosted Flagsmith DevKit & VS Code Extension (Agent-Ready)**

**The Problem**
Self-hosting open-source Flagsmith gives engineering teams complete ownership over feature flags and Experimentation—without vendor lock-in. However, setting up a local self-hosted Flagsmith stack with Experimentation and using it daily inside a codebase has three real friction points:
1. **The Bootstrap Trap:** Spinning up Flagsmith via Docker leaves you with an empty instance—requiring manual onboarding, org/project/environment setup, Postgres analytics wiring, flag/experiment seeding, and manual `.env` copying.
2. **Constant Context Switching:** Flagsmith has no official VS Code extension. Developers must leave their editor to check flag states across Dev/Staging/Prod, inspect multivariate variants, detect stale/typo flag keys, or toggle flags while debugging.
3. **Disconnected AI Coding Agents:** Modern coding agents (OpenCode, Cline, Goose, Claude Code, Cursor) can automate experiments via Flagsmith's MCP server, but wiring them securely to a *self-hosted* instance takes tedious manual config.

**The Solution — FlagLens**
**FlagLens** packages everything a developer wishes existed when self-hosting open-source Flagsmith into one zero-friction open-source toolkit:
1. **One-Command Self-Hosted Flagsmith + Experimentation Stack:** Runs open-source Flagsmith + PostgreSQL (`USE_POSTGRES_FOR_ANALYTICS=true`) and automatically bootstraps admin access, environments (`Development`, `Staging`, `Production`), sample feature flags, a multivariate A/B experiment, app `.env` keys, and AI-agent `mcp.json` configuration.
2. **Native VS Code Extension (`vscode-flaglens`):** Brings your self-hosted Flagsmith instance directly inside the editor with inline CodeLens live states, hover cards for multivariate variants, 1-click toggling with Production guardrails, cross-environment drift alerts, undefined-flag squiggly diagnostics + Quick-Fix creation, and an Experiment traffic simulator.
3. **Live Experimentation Demo App & Agent Bridge:** Ships with a ready-to-run React demo app instrumented with the Flagsmith SDK (exposures + conversion tracking) and 1-click MCP config export so top open-source GitHub agents (Cline, OpenCode, Goose, Claude Code) can manage flags and experiments on your self-hosted instance right away.

**Why It's Built for Reuse**
Clone the repo, run one command (`npm run setup`), install the packaged `.vsix` extension in VS Code, and point `FlagLens` at **any** self-hosted Flagsmith URL (`http://localhost:8000` or your team's private deployment). Zero manual setup, sane defaults, MIT licensed.

---

## 4. Technical Architecture (Option 1: `FlagLens`)

```mermaid
flowchart LR
    subgraph LocalStack["Self-Hosted Open Source Stack (Docker Compose)"]
        PG["PostgreSQL 15 (Flags + Analytics Warehouse)"]
        FS["Flagsmith OSS API & Dashboard (:8000)"]
        FS --- PG
    end

    subgraph DevTools["FlagLens Developer Toolkit"]
        CLI["Bootstrap CLI (Auto-seed Org, Flags, Exp, .env, MCP)"]
        VSC["VS Code Extension (CodeLens, Sidebar, Drift, Diagnostics)"]
        AGENTS["GitHub AI Agents (Cline / OpenCode / Goose / Claude Code via MCP)"]
    end

    subgraph SampleApp["Live Demo Web App (React + Flagsmith SDK)"]
        UI["Interactive Storefront / Pricing A/B Test (:5173)"]
    end

    CLI -->|"Management API /api/v1/"| FS
    VSC -->|"Read & Toggle Flags / Experiments"| FS
    AGENTS -->|"Self-Hosted MCP Config"| FS
    UI -->|"SDK Flags & Conversion Events"| FS
    VSC -.->|"Inline Inspection in Source Code"| UI
```

### Planned Repository Layout (`d:\Ashish\Project\Track3`)

```text
flaglens/
├── docker-compose.yml              # Self-hosted OSS Flagsmith + Postgres analytics
├── .env.example                    # Safe default configuration
├── scripts/
│   └── bootstrap.mjs               # Zero-touch init: admin, envs, flags, multivariate exp, .env, mcp.json
├── packages/
│   ├── flagsmith-client/           # Shared typed Flagsmith Management API client (v1 + v2 versioning aware)
│   └── vscode-flaglens/            # Installable VS Code Extension (.vsix)
│       ├── src/
│       │   ├── extension.ts        # Activation, commands, status bar
│       │   ├── flagParser.ts       # Regex/AST scanner for hasFeature / getValue / useFlags (JS/TS/Py/Go)
│       │   ├── codeLensProvider.ts # Inline live Dev/Staging/Prod badges + Toggle action
│       │   ├── hoverProvider.ts    # Rich markdown hover with variant splits & metadata
│       │   ├── diagnostics.ts      # Red/yellow warnings for missing flags + Quick-Fix create
│       │   ├── treeProvider.ts     # Sidebar tree (Envs, Flags, Drift badges, Experiments)
│       │   └── mcpExporter.ts      # Generates self-hosted mcp.json for Cline/OpenCode/Cursor/Claude
│       └── package.json
├── apps/
│   └── demo-store/                 # React + Vite SaaS/Storefront app showing real-time flags + A/B experiment
├── agent-configs/                  # Ready-to-use MCP templates for Cline, OpenCode, Goose, Claude Code
└── README.md                       # Crisp 60-second Quickstart, architecture, GIFs/screenshots, troubleshooting
```

---

## 5. Local Machine Readiness Check

| Tool | Status on This PC | Notes |
| :--- | :--- | :--- |
| **Node.js** | Installed (`v26.7.0`) | Ready for VS Code extension, CLI bootstrapper, and React demo app. |
| **npm** | Installed (`11.19.0`) | Ready for monorepo scripts and `.vsix` packaging. |
| **Python** | Installed (`3.14.7`) | Available if needed for scripts or Python SDK testing. |
| **VS Code** | Installed (`1.143.1`) | Ready to run, debug, and demo `vscode-flaglens` live! |
| **Git** | Installed (`2.55.0`) | Ready to push to a public GitHub repo. |
| **Docker / WSL** | **Not Installed** | **Action needed** to run self-hosted Flagsmith containers locally! |

### Self-Hosted Flagsmith Runtime Options
1. **Install Docker Desktop on Windows (Best):** Lets you run `docker compose up -d` right on `http://localhost:8000` for the cleanest local demo.
2. **Use GitHub Codespaces (Fastest — zero local install):** Free tier includes Docker out-of-the-box; runs `docker compose up -d` and forwards port `8000` straight to your local VS Code (`vscode-flaglens` connects seamlessly).
3. **Deploy OSS Flagsmith on a cloud container (Railway / Render / Fly.io / VPS):** Gives you a live self-hosted URL while still shipping `docker-compose.yml` for 1-command self-hosting.

---

## 6. Execution Roadmap (Saturday Nov 28 -> Sunday Nov 29)

| Phase | Target Time | Deliverables |
| :--- | :--- | :--- |
| **Phase 1: Repo & Self-Hosted Stack** | ~2 hours | Initialize monorepo, craft rock-solid `docker-compose.yml` (OSS Flagsmith + Postgres analytics), build `scripts/bootstrap.mjs` to auto-seed org/envs/flags/multivariate experiment + generate `.env` & `mcp.json`. |
| **Phase 2: Shared API Client & Demo App** | ~2.5 hours | Build typed Flagsmith Management API client (handling both standard and Feature Versioning v2 endpoints) + build interactive `apps/demo-store` React app wired to real Flagsmith flags & conversion tracking events. |
| **Phase 3: `vscode-flaglens` Extension** | ~4.5 hours | Implement flag scanner (JS/TS/React/Python), inline CodeLens, Hover cards, Sidebar Tree View with 1-click toggle & Production confirmation guard, Environment Drift badges, Missing-Flag Diagnostics + Quick-Fix, Experiment Traffic Simulator, and MCP Exporter. |
| **Phase 4: Package & End-to-End Test** | ~2 hours | Package installable `.vsix` (`vsce package`), run clean-slate test from scratch against live self-hosted Flagsmith, verify zero broken steps, and test MCP config with an open-source agent. |
| **Phase 5: Docs, GitHub Push & Demo Video** | ~2–3 hours | Polish `README.md` (60-sec quickstart, screenshots/GIFs, architecture diagram), push public GitHub repo, record crisp **2.5-minute demo video**, and submit on WeMakeDevs! |

---

## 7. Demo Video Blueprint (2.5 Minutes — Built for Judges' Scorecard)

1. **0:00–0:25 — The Hook & Problem:** Show the real pain of self-hosting Flagsmith manually + constantly alt-tabbing out of VS Code to check/toggle flags.
2. **0:25–0:55 — One-Command Self-Hosted Setup:** Run `docker compose up -d && npm run bootstrap` -> show self-hosted Flagsmith live at `localhost:8000` already populated with `Dev/Staging/Prod`, flags, and an active multivariate A/B Experiment.
3. **0:55–1:45 — `FlagLens` Live in VS Code (The Wow Moment):**
   - Open `demo-store` in VS Code -> inline CodeLens shows live `Dev: ON | Prod: OFF` right above `hasFeature(...)`.
   - Click **Toggle** inside VS Code -> split-screen browser app updates immediately!
   - Type a typo flag name -> red diagnostic appears -> click **Quick Fix: Create Flag in Flagsmith** -> appears instantly in self-hosted Flagsmith!
   - Show **Environment Drift** warning (`Dev != Prod`) and safe **Promote to Prod** modal.
4. **1:45–2:15 — Live Experimentation + AI Agent MCP Bridge:** Click **Simulate Experiment Traffic** -> show events flowing into self-hosted Flagsmith Experimentation Bayesian results + show 1-click `Export MCP Config` powering Cline/OpenCode.
5. **2:15–2:30 — Open-Source Reuse & Wrap-up:** Show clean GitHub repo, `.vsix` download, and 3-step README so any team can adopt it in 60 seconds.

---

## Decisions Needed Before Starting

1. **Project Choice:** Option 1 (`FlagLens` — Recommended), Option 2 (`FlagTerm`), or Option 3 (`FlagDock`)?
2. **Self-Hosted Flagsmith Runtime:** Docker Desktop on Windows (A), GitHub Codespaces (B), or Cloud Container (C)?
