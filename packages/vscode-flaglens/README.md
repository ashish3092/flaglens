# FlagLens — Self-Hosted Flagsmith Studio for VS Code

Bring your **self-hosted open-source Flagsmith** instance directly into VS Code:

- **Inline CodeLens Badges:** Live `Dev / Staging / Prod` toggle states and Experiment badges directly above `hasFeature()`, `getValue()`, `useFlags()`, Python, and Go SDK calls.
- **Rich Hover Popups:** Full cross-environment status table, multivariate percentage splits, drift warnings, and active experiment hypotheses.
- **Cross-Environment Drift Detection & Production Guardrails:** Spot `Dev != Prod` mismatches immediately and promote flags to Production with explicit modal confirmation.
- **Missing-Flag Diagnostics + Quick-Fix:** Catch typos in flag keys inline and create missing flags directly in Flagsmith with `Ctrl+.`.
- **Experiment Traffic Simulator & AI-Agent MCP Export:** Stream realistic test exposures/conversions into self-hosted Flagsmith and generate ready-to-paste MCP configs for Cline, OpenCode, Goose, and Claude Code.

## Quick Setup
1. Run `npm run setup` in the FlagLens monorepo (starts self-hosted Flagsmith + auto-generates `.flaglens.json`).
2. Or run **FlagLens: Configure Self-Hosted Flagsmith Connection** from the Command Palette to point at any self-hosted Flagsmith URL.
