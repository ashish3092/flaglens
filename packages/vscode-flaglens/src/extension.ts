import * as vscode from 'vscode';
import { FlagLensCodeLensProvider } from './codeLensProvider.js';
import { FlagLensDiagnosticsManager, FlagLensQuickFixProvider } from './diagnostics.js';
import { FlagLensHoverProvider } from './hoverProvider.js';
import { exportMcpConfigInteractive } from './mcpExporter.js';
import { FlagLensStore } from './store.js';
import {
  AgentsActionsTreeProvider,
  ExperimentTreeItem,
  ExperimentsTreeProvider,
  FlagEnvTreeItem,
  FlagRootTreeItem,
  FlagTreeProvider,
} from './treeProvider.js';

const DOCUMENT_SELECTOR: vscode.DocumentSelector = [
  { language: 'typescript' },
  { language: 'typescriptreact' },
  { language: 'javascript' },
  { language: 'javascriptreact' },
  { language: 'python' },
  { language: 'go' },
  { language: 'java' },
  { language: 'dart' },
];

export function activate(context: vscode.ExtensionContext): void {
  const store = new FlagLensStore();
  const statusBar = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Left, 50);
  statusBar.command = 'flaglens.refresh';
  statusBar.show();

  const updateStatusBar = () => {
    const snap = store.currentSnapshot;
    if (snap) {
      const driftCount = snap.flags.filter((f) => f.hasDrift).length;
      const host = snap.apiUrl.replace(/^https?:\/\//, '');
      statusBar.text = `$(rocket) FlagLens: ${snap.flags.length} flags${driftCount > 0 ? ` (${driftCount} drift)` : ''}`;
      statusBar.tooltip = `Connected to self-hosted Flagsmith (${host}) — Project: ${snap.project.name}\nClick to refresh`;
      statusBar.backgroundColor = undefined;
    } else {
      statusBar.text = '$(plug) FlagLens: Offline';
      statusBar.tooltip = store.error || 'Click to reconnect to self-hosted Flagsmith';
      statusBar.backgroundColor = new vscode.ThemeColor('statusBarItem.warningBackground');
    }
  };

  store.onDidUpdate(updateStatusBar);

  // Providers
  const codeLensProvider = new FlagLensCodeLensProvider(store);
  const hoverProvider = new FlagLensHoverProvider(store);
  const diagnosticsManager = new FlagLensDiagnosticsManager(store);
  const quickFixProvider = new FlagLensQuickFixProvider();
  const flagsTree = new FlagTreeProvider(store);
  const experimentsTree = new ExperimentsTreeProvider(store);
  const agentsTree = new AgentsActionsTreeProvider(store);

  context.subscriptions.push(
    store,
    statusBar,
    codeLensProvider,
    diagnosticsManager,
    flagsTree,
    experimentsTree,
    agentsTree,
    vscode.languages.registerCodeLensProvider(DOCUMENT_SELECTOR, codeLensProvider),
    vscode.languages.registerHoverProvider(DOCUMENT_SELECTOR, hoverProvider),
    vscode.languages.registerCodeActionsProvider(DOCUMENT_SELECTOR, quickFixProvider, {
      providedCodeActionKinds: FlagLensQuickFixProvider.providedCodeActionKinds,
    }),
    vscode.window.registerTreeDataProvider('flaglens.flagsView', flagsTree),
    vscode.window.registerTreeDataProvider('flaglens.experimentsView', experimentsTree),
    vscode.window.registerTreeDataProvider('flaglens.agentsView', agentsTree)
  );

  // Watch .flaglens.json so running `npm run bootstrap` auto-connects VS Code immediately
  const configWatcher = vscode.workspace.createFileSystemWatcher('**/.flaglens.json');
  configWatcher.onDidCreate(() => void store.refresh(true));
  configWatcher.onDidChange(() => void store.refresh(true));
  context.subscriptions.push(configWatcher);

  context.subscriptions.push(
    vscode.workspace.onDidChangeConfiguration((e) => {
      if (e.affectsConfiguration('flaglens')) {
        store.reloadConfig();
        void store.refresh(true);
      }
    })
  );

  // Commands
  context.subscriptions.push(
    vscode.commands.registerCommand('flaglens.refresh', async () => {
      const snap = await store.refresh(false);
      if (snap) {
        void vscode.window.setStatusBarMessage(
          `FlagLens synced ${snap.flags.length} flags from ${snap.apiUrl}`,
          3000
        );
      }
    }),

    vscode.commands.registerCommand('flaglens.configure', async () => {
      const cfg = store.currentConfig;
      const apiUrl = await vscode.window.showInputBox({
        title: 'FlagLens: Self-Hosted Flagsmith URL',
        prompt: 'Enter your self-hosted Flagsmith URL (e.g. http://localhost:8000 or your Codespaces URL)',
        value: cfg.apiUrl,
        ignoreFocusOut: true,
      });
      if (!apiUrl) return;

      const apiToken = await vscode.window.showInputBox({
        title: 'FlagLens: API Token or Master API Key',
        prompt: 'Enter a Flagsmith User Token or Organisation Master API Key',
        value: cfg.apiToken,
        password: true,
        ignoreFocusOut: true,
      });
      if (apiToken === undefined) return;

      const schemePick = await vscode.window.showQuickPick(
        [
          { label: 'Api-Key', description: 'Organisation Master API Key (Recommended for teams & MCP)' },
          { label: 'Token', description: 'User Auth Token from /api/v1/auth/login/' },
        ],
        { placeHolder: 'Select Authorization header scheme' }
      );
      if (!schemePick) return;

      const vsCfg = vscode.workspace.getConfiguration('flaglens');
      await vsCfg.update('apiUrl', apiUrl.replace(/\/+$/, ''), vscode.ConfigurationTarget.Workspace);
      await vsCfg.update('apiToken', apiToken.trim(), vscode.ConfigurationTarget.Workspace);
      await vsCfg.update('authScheme', schemePick.label, vscode.ConfigurationTarget.Workspace);

      store.reloadConfig();
      const snap = await store.refresh(false);
      if (snap) {
        void vscode.window.showInformationMessage(
          `FlagLens connected to "${snap.project.name}" (${snap.flags.length} flags across ${snap.environments.length} environments)!`
        );
      }
    }),

    vscode.commands.registerCommand(
      'flaglens.toggleFlag',
      async (arg1?: string | FlagEnvTreeItem, arg2?: string) => {
        const client = store.apiClient;
        const snap = store.currentSnapshot;
        if (!client || !snap) {
          void vscode.window.showWarningMessage('FlagLens is not connected to Flagsmith yet.');
          return;
        }

        let flagName: string | undefined;
        let envName: string | undefined;

        if (arg1 instanceof FlagEnvTreeItem) {
          flagName = arg1.flagName;
          envName = arg1.envSnapshot.environment.name;
        } else if (typeof arg1 === 'string') {
          flagName = arg1;
          envName = arg2 || store.currentConfig.defaultEnvironment;
        }

        if (!flagName) {
          const pickedFlag = await vscode.window.showQuickPick(
            snap.flags.map((f) => f.feature.name),
            { placeHolder: 'Select a flag to toggle' }
          );
          if (!pickedFlag) return;
          flagName = pickedFlag;
        }

        const entry = store.getFlag(flagName);
        if (!entry) return;

        if (!envName || !entry.environments[envName]) {
          const pickedEnv = await vscode.window.showQuickPick(Object.keys(entry.environments), {
            placeHolder: `Select environment for ${flagName}`,
          });
          if (!pickedEnv) return;
          envName = pickedEnv;
        }

        const envSnap = entry.environments[envName];
        const nextEnabled = !envSnap.enabled;

        // Human-in-the-loop safety guardrail for Production changes
        if (envName.toLowerCase().includes('prod')) {
          const confirm = await vscode.window.showWarningMessage(
            `Production Guardrail: Turn "${flagName}" ${nextEnabled ? 'ON' : 'OFF'} in ${envName}?`,
            { modal: true },
            `Confirm ${nextEnabled ? 'Enable' : 'Disable'} in ${envName}`
          );
          if (!confirm) return;
        }

        try {
          await client.updateFeatureState({
            environment: envSnap.environment,
            featureId: entry.feature.id,
            featureStateId: envSnap.featureStateId,
            enabled: nextEnabled,
          });
          await store.refresh(true);
          void vscode.window.showInformationMessage(
            `FlagLens: "${flagName}" is now ${nextEnabled ? 'ON' : 'OFF'} in ${envName}.`
          );
        } catch (err) {
          void vscode.window.showErrorMessage(
            `FlagLens failed to toggle "${flagName}": ${err instanceof Error ? err.message : String(err)}`
          );
        }
      }
    ),

    vscode.commands.registerCommand(
      'flaglens.editValue',
      async (item?: FlagEnvTreeItem | string, envArg?: string) => {
        const client = store.apiClient;
        if (!client) return;

        const flagName = item instanceof FlagEnvTreeItem ? item.flagName : item;
        const envName = item instanceof FlagEnvTreeItem ? item.envSnapshot.environment.name : envArg;
        if (!flagName || !envName) return;

        const entry = store.getFlag(flagName);
        const envSnap = entry?.environments[envName];
        if (!entry || !envSnap) return;

        const newVal = await vscode.window.showInputBox({
          title: `Edit Remote Config Value — ${flagName} (${envName})`,
          value: envSnap.value !== null && envSnap.value !== undefined ? String(envSnap.value) : '',
          ignoreFocusOut: true,
        });
        if (newVal === undefined) return;

        if (envName.toLowerCase().includes('prod')) {
          const confirm = await vscode.window.showWarningMessage(
            `Production Guardrail: Update remote value of "${flagName}" in ${envName}?`,
            { modal: true },
            'Apply Production Value'
          );
          if (!confirm) return;
        }

        try {
          await client.updateFeatureState({
            environment: envSnap.environment,
            featureId: entry.feature.id,
            featureStateId: envSnap.featureStateId,
            enabled: envSnap.enabled,
            value: newVal,
          });
          await store.refresh(true);
          void vscode.window.showInformationMessage(`FlagLens updated value of "${flagName}" in ${envName}.`);
        } catch (err) {
          void vscode.window.showErrorMessage(
            `FlagLens failed to update value: ${err instanceof Error ? err.message : String(err)}`
          );
        }
      }
    ),

    vscode.commands.registerCommand(
      'flaglens.promoteToProd',
      async (arg?: string | FlagRootTreeItem) => {
        const client = store.apiClient;
        const snap = store.currentSnapshot;
        if (!client || !snap) return;

        const flagName = arg instanceof FlagRootTreeItem ? arg.entry.feature.name : arg;
        if (!flagName) return;

        const entry = store.getFlag(flagName);
        if (!entry) return;

        const sourceName = store.currentConfig.defaultEnvironment || 'Development';
        const src = entry.environments[sourceName] || Object.values(entry.environments)[0];
        const prod = entry.environments.Production;
        if (!src || !prod) {
          void vscode.window.showWarningMessage('Need both source and Production environments to promote.');
          return;
        }

        const confirm = await vscode.window.showWarningMessage(
          `Promote "${flagName}" from ${src.environment.name} → Production?\n\n` +
            `• Current Production: ${prod.enabled ? 'ON' : 'OFF'} (value: "${prod.value ?? ''}")\n` +
            `• Incoming ${src.environment.name}: ${src.enabled ? 'ON' : 'OFF'} (value: "${src.value ?? ''}")`,
          { modal: true },
          'Promote to Production'
        );
        if (confirm !== 'Promote to Production') return;

        try {
          await client.updateFeatureState({
            environment: prod.environment,
            featureId: entry.feature.id,
            featureStateId: prod.featureStateId,
            enabled: src.enabled,
            value: src.value,
          });
          await store.refresh(true);
          void vscode.window.showInformationMessage(
            `FlagLens promoted "${flagName}" from ${src.environment.name} to Production!`
          );
        } catch (err) {
          void vscode.window.showErrorMessage(
            `Promotion failed: ${err instanceof Error ? err.message : String(err)}`
          );
        }
      }
    ),

    vscode.commands.registerCommand('flaglens.createFlag', async (prefillName?: string) => {
      const client = store.apiClient;
      const snap = store.currentSnapshot;
      if (!client || !snap) {
        void vscode.window.showWarningMessage('Connect FlagLens to self-hosted Flagsmith first.');
        return;
      }

      const name =
        typeof prefillName === 'string' && prefillName.trim()
          ? prefillName.trim()
          : await vscode.window.showInputBox({
              title: 'FlagLens: Create Feature Flag',
              prompt: 'Enter snake_case flag key (e.g. new_onboarding_wizard)',
              validateInput: (val) =>
                /^[a-zA-Z0-9_.-]+$/.test(val.trim()) ? null : 'Use letters, numbers, _, -, or . only',
            });
      if (!name) return;

      const description = await vscode.window.showInputBox({
        title: `Description for "${name}" (optional)`,
        value: 'Created from VS Code via FlagLens',
      });

      try {
        await client.createFeature(snap.project.id, {
          name,
          description: description || 'Created from VS Code via FlagLens',
          defaultEnabled: true,
        });
        await store.refresh(true);
        void vscode.window.showInformationMessage(
          `FlagLens created flag "${name}" in self-hosted Flagsmith project "${snap.project.name}"!`
        );
      } catch (err) {
        void vscode.window.showErrorMessage(
          `Failed to create flag "${name}": ${err instanceof Error ? err.message : String(err)}`
        );
      }
    }),

    vscode.commands.registerCommand(
      'flaglens.simulateTraffic',
      async (arg?: number | ExperimentTreeItem) => {
        const client = store.apiClient;
        const snap = store.currentSnapshot;
        if (!client || !snap) {
          void vscode.window.showWarningMessage('Connect FlagLens to self-hosted Flagsmith first.');
          return;
        }

        const devEnv = snap.environments.find((e) => e.name.toLowerCase().includes('dev')) || snap.environments[0];
        const targetId = arg instanceof ExperimentTreeItem ? arg.experiment.id : arg;
        const exp =
          (targetId ? snap.experiments.find((e) => e.id === targetId) : undefined) || snap.experiments[0];

        const featureEntry = exp
          ? snap.flags.find((f) => f.feature.id === exp.feature)
          : snap.flags.find((f) => f.feature.name === 'pricing_hero_cta');

        const featureName = featureEntry?.feature.name || 'pricing_hero_cta';

        await vscode.window.withProgress(
          {
            location: vscode.ProgressLocation.Notification,
            title: `FlagLens: Streaming A/B experiment traffic for "${featureName}"…`,
            cancellable: false,
          },
          async () => {
            const result = await client.simulateExperimentTraffic({
              environmentApiKey: devEnv.api_key,
              featureName,
              controlValue: 'control_monthly_first',
              variantValue: 'variant_annual_savings',
              conversionEvent: 'checkout_completed',
              users: 120,
              experimentId: exp?.id,
            });
            await store.refresh(true);
            const ctrlPct = ((result.controlConverted / result.controlExposed) * 100).toFixed(1);
            const varPct = ((result.variantConverted / result.variantExposed) * 100).toFixed(1);
            void vscode.window.showInformationMessage(
              `FlagLens streamed ${result.eventsSent} events → Control ${ctrlPct}% vs Variant ${varPct}%! Bayesian refresh triggered.`
            );
          }
        );
      }
    ),

    vscode.commands.registerCommand(
      'flaglens.viewExperimentResults',
      async (arg?: number | ExperimentTreeItem) => {
        const client = store.apiClient;
        const snap = store.currentSnapshot;
        if (!client || !snap) return;

        const targetId = arg instanceof ExperimentTreeItem ? arg.experiment.id : arg;
        const exp =
          (targetId ? snap.experiments.find((e) => e.id === targetId) : undefined) || snap.experiments[0];
        if (!exp) {
          void vscode.window.showInformationMessage('No active experiment found to inspect.');
          return;
        }

        const devEnv = snap.environments.find((e) => e.name.toLowerCase().includes('dev')) || snap.environments[0];
        await client.refreshExperimentStats(devEnv.api_key, exp.id);
        const results = await client.getExperimentResults(devEnv.api_key, exp.id);

        const content = [
          `# FlagLens Experiment Report: ${exp.name}`,
          '',
          `- **Status:** \`${exp.status}\``,
          `- **Self-Hosted Instance:** ${snap.apiUrl}`,
          `- **Environment:** ${devEnv.name}`,
          `- **Hypothesis:** ${exp.hypothesis}`,
          '',
          '## Live Bayesian Computation Payload',
          '',
          '```json',
          JSON.stringify(results ?? { message: 'Computing in Flagsmith task processor — run Simulate Traffic & refresh in a few seconds.' }, null, 2),
          '```',
          '',
        ].join('\n');

        const doc = await vscode.workspace.openTextDocument({ language: 'markdown', content });
        await vscode.window.showTextDocument(doc, { preview: true });
      }
    ),

    vscode.commands.registerCommand('flaglens.exportMcp', async () => {
      await exportMcpConfigInteractive(store.currentConfig);
    }),

    vscode.commands.registerCommand('flaglens.openDashboard', async () => {
      await vscode.env.openExternal(vscode.Uri.parse(store.currentConfig.apiUrl));
    })
  );

  // Initial sync + polling
  updateStatusBar();
  void store.refresh(true);
  store.startPolling();
}

export function deactivate(): void {
  // All subscriptions disposed automatically by VS Code
}
