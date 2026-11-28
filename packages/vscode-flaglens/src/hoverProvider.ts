import * as vscode from 'vscode';
import { findFlagOccurrences } from './flagParser.js';
import type { FlagLensStore } from './store.js';

export class FlagLensHoverProvider implements vscode.HoverProvider {
  constructor(private readonly store: FlagLensStore) {}

  provideHover(
    document: vscode.TextDocument,
    position: vscode.Position
  ): vscode.Hover | undefined {
    const snap = this.store.currentSnapshot;
    if (!snap) return undefined;

    const lineOccurrences = findFlagOccurrences(document.lineAt(position.line).text);
    const hit = lineOccurrences.find(
      (occ) => position.character >= occ.startChar && position.character <= occ.endChar
    );
    if (!hit) return undefined;

    const entry = this.store.getFlag(hit.flagName);
    const md = new vscode.MarkdownString(undefined, true);
    md.isTrusted = true;

    if (!entry) {
      const createArgs = encodeURIComponent(JSON.stringify([hit.flagName]));
      md.appendMarkdown(`### $(warning) FlagLens: Unknown Flag \`${hit.flagName}\`\n\n`);
      md.appendMarkdown(
        `This key was not found in self-hosted Flagsmith project **${snap.project.name}** (\`${snap.apiUrl}\`).\n\n`
      );
      md.appendMarkdown(`[$(add) Create flag in Flagsmith](command:flaglens.createFlag?${createArgs})`);
      return new vscode.Hover(md);
    }

    md.appendMarkdown(`### $(rocket) FlagLens: \`${entry.feature.name}\` *(${entry.feature.type})*\n\n`);
    if (entry.feature.description) {
      md.appendMarkdown(`${entry.feature.description}\n\n`);
    }

    md.appendMarkdown(`| Environment | Status | Value / Variants |\n| :--- | :--- | :--- |\n`);
    for (const env of snap.environments) {
      const st = entry.environments[env.name];
      if (!st) continue;
      const statusBadge = st.enabled ? '🟢 **ON**' : '🔴 **OFF**';
      let valueSummary = st.value !== null && st.value !== '' ? `\`${String(st.value).slice(0, 48)}\`` : '*empty*';
      if (st.multivariateSplits.length > 0) {
        valueSummary = st.multivariateSplits
          .map((s) => `\`${s.label}\` (${s.percentage}%)`)
          .join(' / ');
      }
      md.appendMarkdown(`| **${env.name}** | ${statusBadge} | ${valueSummary} |\n`);
    }

    if (entry.hasDrift) {
      md.appendMarkdown(`\n> **⚠ Environment Drift Detected:** ${entry.driftReasons.join(' • ')}\n`);
    }

    if (entry.activeExperiment) {
      md.appendMarkdown(
        `\n**🧪 Active Experiment:** *${entry.activeExperiment.name}* (\`${entry.activeExperiment.status}\`)\n\n` +
          `> Hypothesis: ${entry.activeExperiment.hypothesis}\n`
      );
    }

    const defaultEnv = this.store.currentConfig.defaultEnvironment || 'Development';
    const toggleArgs = encodeURIComponent(JSON.stringify([entry.feature.name, defaultEnv]));
    const promoteArgs = encodeURIComponent(JSON.stringify([entry.feature.name]));
    md.appendMarkdown(
      `\n---\n[$(arrow-swap) Toggle ${defaultEnv}](command:flaglens.toggleFlag?${toggleArgs}) &nbsp;|&nbsp; ` +
        `[$(cloud-upload) Promote → Prod](command:flaglens.promoteToProd?${promoteArgs}) &nbsp;|&nbsp; ` +
        `[$(link-external) Open Dashboard](command:flaglens.openDashboard)`
    );

    const range = new vscode.Range(position.line, hit.startChar, position.line, hit.endChar);
    return new vscode.Hover(md, range);
  }
}
