import * as vscode from 'vscode';
import type {
  FlagEnvironmentSnapshot,
  FlagMatrixEntry,
  FlagsmithExperiment,
} from '@flaglens/flagsmith-client';
import type { FlagLensStore } from './store.js';

export class FlagRootTreeItem extends vscode.TreeItem {
  constructor(public readonly entry: FlagMatrixEntry) {
    super(entry.feature.name, vscode.TreeItemCollapsibleState.Expanded);
    this.contextValue = 'flagRoot';

    const badges: string[] = [];
    if (entry.feature.type === 'MULTIVARIATE') badges.push('A/B');
    if (entry.activeExperiment) badges.push(`EXP:${entry.activeExperiment.status}`);
    if (entry.hasDrift) badges.push('DRIFT');

    this.description = badges.join(' • ') || 'Synced';
    this.tooltip = entry.hasDrift
      ? `${entry.feature.description || entry.feature.name}\n\n⚠ Drift: ${entry.driftReasons.join('; ')}`
      : entry.feature.description || entry.feature.name;

    this.iconPath = entry.activeExperiment
      ? new vscode.ThemeIcon('beaker', new vscode.ThemeColor('charts.purple'))
      : entry.hasDrift
        ? new vscode.ThemeIcon('warning', new vscode.ThemeColor('charts.yellow'))
        : new vscode.ThemeIcon('check', new vscode.ThemeColor('charts.green'));
  }
}

export class FlagEnvTreeItem extends vscode.TreeItem {
  constructor(
    public readonly flagName: string,
    public readonly envSnapshot: FlagEnvironmentSnapshot
  ) {
    super(envSnapshot.environment.name, vscode.TreeItemCollapsibleState.None);
    this.contextValue = 'flagEnvState';

    const statusText = envSnapshot.enabled ? 'ON' : 'OFF';
    const valStr =
      envSnapshot.multivariateSplits.length > 0
        ? envSnapshot.multivariateSplits.map((s) => `${s.label} (${s.percentage}%)`).join(' / ')
        : envSnapshot.value !== null && envSnapshot.value !== ''
          ? String(envSnapshot.value)
          : '';

    this.description = valStr ? `${statusText} — ${valStr}` : statusText;
    this.iconPath = new vscode.ThemeIcon(
      envSnapshot.enabled ? 'circle-filled' : 'circle-outline',
      new vscode.ThemeColor(envSnapshot.enabled ? 'charts.green' : 'charts.red')
    );
    this.command = {
      command: 'flaglens.toggleFlag',
      title: 'Toggle Flag',
      arguments: [flagName, envSnapshot.environment.name],
    };
  }
}

export class InfoTreeItem extends vscode.TreeItem {
  constructor(label: string, description: string, iconId: string, command?: vscode.Command) {
    super(label, vscode.TreeItemCollapsibleState.None);
    this.description = description;
    this.iconPath = new vscode.ThemeIcon(iconId);
    if (command) this.command = command;
  }
}

export class FlagTreeProvider implements vscode.TreeDataProvider<vscode.TreeItem> {
  private readonly _onDidChangeTreeData = new vscode.EventEmitter<void>();
  readonly onDidChangeTreeData = this._onDidChangeTreeData.event;

  constructor(private readonly store: FlagLensStore) {
    this.store.onDidUpdate(() => this._onDidChangeTreeData.fire());
  }

  getTreeItem(element: vscode.TreeItem): vscode.TreeItem {
    return element;
  }

  getChildren(element?: vscode.TreeItem): vscode.TreeItem[] {
    const snap = this.store.currentSnapshot;
    if (!snap) {
      return [
        new InfoTreeItem(
          'Connect to Self-Hosted Flagsmith',
          this.store.error || 'Run npm run setup or click here',
          'plug',
          { command: 'flaglens.configure', title: 'Configure' }
        ),
      ];
    }

    if (!element) {
      if (snap.flags.length === 0) {
        return [
          new InfoTreeItem('No flags yet', 'Click to create one', 'add', {
            command: 'flaglens.createFlag',
            title: 'Create Flag',
          }),
        ];
      }
      return snap.flags.map((entry) => new FlagRootTreeItem(entry));
    }

    if (element instanceof FlagRootTreeItem) {
      return snap.environments
        .map((env) => element.entry.environments[env.name])
        .filter((s): s is FlagEnvironmentSnapshot => Boolean(s))
        .map((s) => new FlagEnvTreeItem(element.entry.feature.name, s));
    }

    return [];
  }

  dispose(): void {
    this._onDidChangeTreeData.dispose();
  }
}

export class ExperimentTreeItem extends vscode.TreeItem {
  constructor(public readonly experiment: FlagsmithExperiment, flagName?: string) {
    super(experiment.name, vscode.TreeItemCollapsibleState.None);
    this.contextValue = 'experimentItem';
    this.description = `${experiment.status.toUpperCase()}${flagName ? ` • ${flagName}` : ''}`;
    this.tooltip = `Hypothesis: ${experiment.hypothesis}\nStatus: ${experiment.status}`;
    this.iconPath = new vscode.ThemeIcon(
      'beaker',
      new vscode.ThemeColor(experiment.status === 'running' ? 'charts.green' : 'charts.blue')
    );
    this.command = {
      command: 'flaglens.viewExperimentResults',
      title: 'Inspect Results',
      arguments: [experiment.id],
    };
  }
}

export class ExperimentsTreeProvider implements vscode.TreeDataProvider<vscode.TreeItem> {
  private readonly _onDidChangeTreeData = new vscode.EventEmitter<void>();
  readonly onDidChangeTreeData = this._onDidChangeTreeData.event;

  constructor(private readonly store: FlagLensStore) {
    this.store.onDidUpdate(() => this._onDidChangeTreeData.fire());
  }

  getTreeItem(element: vscode.TreeItem): vscode.TreeItem {
    return element;
  }

  getChildren(): vscode.TreeItem[] {
    const snap = this.store.currentSnapshot;
    if (!snap) {
      return [new InfoTreeItem('Waiting for Flagsmith connection…', '', 'sync')];
    }

    if (snap.experiments.length === 0) {
      return [
        new InfoTreeItem(
          'No experiments found',
          'Run npm run bootstrap to seed an A/B test',
          'beaker'
        ),
      ];
    }

    const nameById = new Map(snap.flags.map((f) => [f.feature.id, f.feature.name]));
    return snap.experiments.map(
      (exp) => new ExperimentTreeItem(exp, nameById.get(exp.feature))
    );
  }

  dispose(): void {
    this._onDidChangeTreeData.dispose();
  }
}

export class AgentsActionsTreeProvider implements vscode.TreeDataProvider<vscode.TreeItem> {
  private readonly _onDidChangeTreeData = new vscode.EventEmitter<void>();
  readonly onDidChangeTreeData = this._onDidChangeTreeData.event;

  constructor(private readonly store: FlagLensStore) {
    this.store.onDidUpdate(() => this._onDidChangeTreeData.fire());
  }

  getTreeItem(element: vscode.TreeItem): vscode.TreeItem {
    return element;
  }

  getChildren(): vscode.TreeItem[] {
    const cfg = this.store.currentConfig;
    const snap = this.store.currentSnapshot;

    return [
      new InfoTreeItem(
        'Export Self-Hosted MCP Config',
        'Cline • OpenCode • Goose • Claude Code',
        'sparkle',
        { command: 'flaglens.exportMcp', title: 'Export MCP Config' }
      ),
      new InfoTreeItem(
        'Simulate Experiment Traffic',
        'Stream exposures & conversions to Flagsmith',
        'beaker',
        { command: 'flaglens.simulateTraffic', title: 'Simulate Experiment Traffic' }
      ),
      new InfoTreeItem(
        'Open Self-Hosted Dashboard',
        cfg.apiUrl,
        'link-external',
        { command: 'flaglens.openDashboard', title: 'Open Dashboard' }
      ),
      new InfoTreeItem(
        'Connection Source',
        snap ? `${cfg.source} (${snap.project.name})` : cfg.source,
        'plug',
        { command: 'flaglens.configure', title: 'Configure Connection' }
      ),
    ];
  }

  dispose(): void {
    this._onDidChangeTreeData.dispose();
  }
}
