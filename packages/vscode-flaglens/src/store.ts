import * as vscode from 'vscode';
import {
  FlagsmithManagementClient,
  type FlagMatrixEntry,
  type WorkspaceSnapshot,
} from '@flaglens/flagsmith-client';
import { resolveConfig, type ResolvedFlagLensConfig } from './config.js';

export class FlagLensStore implements vscode.Disposable {
  private readonly _onDidUpdate = new vscode.EventEmitter<void>();
  readonly onDidUpdate = this._onDidUpdate.event;

  private config: ResolvedFlagLensConfig;
  private client: FlagsmithManagementClient | null = null;
  private snapshot: WorkspaceSnapshot | null = null;
  private lastError: string | null = null;
  private flagByName = new Map<string, FlagMatrixEntry>();
  private pollHandle: NodeJS.Timeout | null = null;
  private refreshing = false;

  constructor() {
    this.config = resolveConfig();
    this.rebuildClient();
  }

  get currentConfig(): ResolvedFlagLensConfig {
    return this.config;
  }

  get currentSnapshot(): WorkspaceSnapshot | null {
    return this.snapshot;
  }

  get error(): string | null {
    return this.lastError;
  }

  get apiClient(): FlagsmithManagementClient | null {
    return this.client;
  }

  getFlag(name: string): FlagMatrixEntry | undefined {
    return this.flagByName.get(name);
  }

  reloadConfig(): void {
    this.config = resolveConfig();
    this.rebuildClient();
    this.restartPolling();
  }

  private rebuildClient(): void {
    if (this.config.apiToken) {
      this.client = new FlagsmithManagementClient({
        apiUrl: this.config.apiUrl,
        apiToken: this.config.apiToken,
        authScheme: this.config.authScheme,
        projectId: this.config.projectId,
      });
    } else {
      this.client = null;
    }
  }

  startPolling(): void {
    this.restartPolling();
  }

  private restartPolling(): void {
    if (this.pollHandle) {
      clearInterval(this.pollHandle);
      this.pollHandle = null;
    }
    const seconds = this.config.pollIntervalSeconds;
    if (seconds > 0) {
      this.pollHandle = setInterval(() => {
        void this.refresh(true);
      }, seconds * 1000);
    }
  }

  async refresh(silent = false): Promise<WorkspaceSnapshot | null> {
    if (this.refreshing) return this.snapshot;
    this.config = resolveConfig();
    this.rebuildClient();

    if (!this.client) {
      this.snapshot = null;
      this.flagByName.clear();
      this.lastError = 'Not configured — run `npm run setup` or "FlagLens: Configure Connection".';
      this._onDidUpdate.fire();
      return null;
    }

    this.refreshing = true;
    try {
      const snap = await this.client.fetchWorkspaceSnapshot(this.config.projectId);
      this.snapshot = snap;
      this.lastError = null;
      this.flagByName = new Map(snap.flags.map((f) => [f.feature.name, f]));
      this._onDidUpdate.fire();
      return snap;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      this.lastError = msg;
      this._onDidUpdate.fire();
      if (!silent) {
        void vscode.window.showWarningMessage(`FlagLens could not reach ${this.config.apiUrl}: ${msg}`);
      }
      return null;
    } finally {
      this.refreshing = false;
    }
  }

  dispose(): void {
    if (this.pollHandle) {
      clearInterval(this.pollHandle);
      this.pollHandle = null;
    }
    this._onDidUpdate.dispose();
  }
}
