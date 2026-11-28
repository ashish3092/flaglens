import * as vscode from 'vscode';
import { findFlagOccurrences } from './flagParser.js';
import type { FlagLensStore } from './store.js';

export const DIAGNOSTIC_CODE_MISSING_FLAG = 'flaglens.missingFlag';

const SUPPORTED_LANGUAGES = new Set([
  'typescript',
  'typescriptreact',
  'javascript',
  'javascriptreact',
  'python',
  'go',
  'java',
  'dart',
]);

export class FlagLensDiagnosticsManager implements vscode.Disposable {
  private readonly collection: vscode.DiagnosticCollection;
  private readonly disposables: vscode.Disposable[] = [];

  constructor(private readonly store: FlagLensStore) {
    this.collection = vscode.languages.createDiagnosticCollection('flaglens');
    this.disposables.push(
      this.collection,
      this.store.onDidUpdate(() => this.refreshAllOpenDocuments()),
      vscode.workspace.onDidOpenTextDocument((doc) => this.validateDocument(doc)),
      vscode.workspace.onDidChangeTextDocument((e) => this.validateDocument(e.document)),
      vscode.workspace.onDidCloseTextDocument((doc) => this.collection.delete(doc.uri))
    );
  }

  refreshAllOpenDocuments(): void {
    for (const doc of vscode.workspace.textDocuments) {
      this.validateDocument(doc);
    }
  }

  validateDocument(document: vscode.TextDocument): void {
    if (!SUPPORTED_LANGUAGES.has(document.languageId)) {
      return;
    }

    const snap = this.store.currentSnapshot;
    if (!snap) {
      this.collection.delete(document.uri);
      return;
    }

    const occurrences = findFlagOccurrences(document.getText());
    const diagnostics: vscode.Diagnostic[] = [];

    for (const occ of occurrences) {
      if (!this.store.getFlag(occ.flagName)) {
        const range = new vscode.Range(occ.line, occ.startChar, occ.line, occ.endChar);
        const diag = new vscode.Diagnostic(
          range,
          `FlagLens: Feature flag "${occ.flagName}" does not exist in self-hosted Flagsmith project "${snap.project.name}".`,
          vscode.DiagnosticSeverity.Warning
        );
        diag.source = 'FlagLens';
        diag.code = DIAGNOSTIC_CODE_MISSING_FLAG;
        diagnostics.push(diag);
      }
    }

    this.collection.set(document.uri, diagnostics);
  }

  dispose(): void {
    for (const d of this.disposables) d.dispose();
  }
}

export class FlagLensQuickFixProvider implements vscode.CodeActionProvider {
  static readonly providedCodeActionKinds = [vscode.CodeActionKind.QuickFix];

  provideCodeActions(
    document: vscode.TextDocument,
    _range: vscode.Range | vscode.Selection,
    context: vscode.CodeActionContext
  ): vscode.CodeAction[] {
    const actions: vscode.CodeAction[] = [];

    for (const diag of context.diagnostics) {
      if (diag.code !== DIAGNOSTIC_CODE_MISSING_FLAG) continue;
      const flagName = document.getText(diag.range);
      if (!flagName) continue;

      const fix = new vscode.CodeAction(
        `FlagLens: Create flag "${flagName}" in self-hosted Flagsmith`,
        vscode.CodeActionKind.QuickFix
      );
      fix.diagnostics = [diag];
      fix.isPreferred = true;
      fix.command = {
        command: 'flaglens.createFlag',
        title: `Create flag "${flagName}"`,
        arguments: [flagName],
      };
      actions.push(fix);
    }

    return actions;
  }
}
