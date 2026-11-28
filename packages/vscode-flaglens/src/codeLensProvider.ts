import * as vscode from 'vscode';
import { findFlagOccurrences } from './flagParser.js';
import type { FlagLensStore } from './store.js';

export class FlagLensCodeLensProvider implements vscode.CodeLensProvider {
  private readonly _onDidChangeCodeLenses = new vscode.EventEmitter<void>();
  readonly onDidChangeCodeLenses = this._onDidChangeCodeLenses.event;

  constructor(private readonly store: FlagLensStore) {
    this.store.onDidUpdate(() => this._onDidChangeCodeLenses.fire());
  }

  provideCodeLenses(document: vscode.TextDocument): vscode.CodeLens[] {
    const snap = this.store.currentSnapshot;
    if (!snap) return [];

    const occurrences = findFlagOccurrences(document.getText());
    const lenses: vscode.CodeLens[] = [];
    const seenLineAndFlag = new Set<string>();
    const defaultEnvName = this.store.currentConfig.defaultEnvironment || 'Development';

    for (const occ of occurrences) {
      const dedupe = `${occ.line}:${occ.flagName}`;
      if (seenLineAndFlag.has(dedupe)) continue;
      seenLineAndFlag.add(dedupe);

      const range = new vscode.Range(occ.line, occ.startChar, occ.line, occ.endChar);
      const entry = this.store.getFlag(occ.flagName);

      if (!entry) {
        lenses.push(
          new vscode.CodeLens(range, {
            title: `$(warning) FlagLens: "${occ.flagName}" not found in self-hosted Flagsmith`,
            command: 'flaglens.createFlag',
            arguments: [occ.flagName],
            tooltip: `Click to create "${occ.flagName}" in ${snap.project.name}`,
          })
        );
        continue;
      }

      const envSummaries = snap.environments
        .map((env) => {
          const st = entry.environments[env.name];
          if (!st) return null;
          const shortEnv = env.name.slice(0, 4);
          return `${st.enabled ? '●' : '○'} ${shortEnv}: ${st.enabled ? 'ON' : 'OFF'}`;
        })
        .filter(Boolean)
        .join(' | ');

      const driftTag = entry.hasDrift ? ' [DRIFT]' : '';
      const expTag = entry.activeExperiment ? ` • EXP: ${entry.activeExperiment.status.toUpperCase()}` : '';

      const primaryEnv =
        entry.environments[defaultEnvName] || Object.values(entry.environments)[0];

      lenses.push(
        new vscode.CodeLens(range, {
          title: `$(rocket) FlagLens: ${envSummaries}${driftTag}${expTag}`,
          command: 'flaglens.toggleFlag',
          arguments: [occ.flagName, primaryEnv?.environment.name || defaultEnvName],
          tooltip: `Click to toggle "${occ.flagName}" in ${primaryEnv?.environment.name || defaultEnvName}`,
        })
      );

      if (primaryEnv) {
        lenses.push(
          new vscode.CodeLens(range, {
            title: `$(arrow-swap) Toggle ${primaryEnv.environment.name}`,
            command: 'flaglens.toggleFlag',
            arguments: [occ.flagName, primaryEnv.environment.name],
          })
        );
      }

      if (entry.hasDrift && entry.environments.Production) {
        lenses.push(
          new vscode.CodeLens(range, {
            title: '$(cloud-upload) Promote → Prod',
            command: 'flaglens.promoteToProd',
            arguments: [occ.flagName],
          })
        );
      }

      if (entry.activeExperiment) {
        lenses.push(
          new vscode.CodeLens(range, {
            title: '$(beaker) Simulate A/B Traffic',
            command: 'flaglens.simulateTraffic',
            arguments: [entry.activeExperiment.id],
          })
        );
      }
    }

    return lenses;
  }

  dispose(): void {
    this._onDidChangeCodeLenses.dispose();
  }
}
