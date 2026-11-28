import * as fs from 'node:fs';
import * as path from 'node:path';
import * as vscode from 'vscode';
import type { ResolvedFlagLensConfig } from './config.js';

export type AgentTarget = 'cline' | 'opencode' | 'claude-code' | 'goose';

export function buildMcpSnippet(target: AgentTarget, cfg: ResolvedFlagLensConfig): { filename: string; content: string } {
  const mcpUrl = `${cfg.apiUrl.replace(/\/+$/, '')}/mcp/`;
  const authHeader = `${cfg.authScheme} ${cfg.apiToken || '<YOUR_FLAGSMITH_TOKEN>'}`;

  if (target === 'opencode') {
    return {
      filename: 'opencode.local.json',
      content: JSON.stringify(
        {
          $schema: 'https://opencode.ai/config.json',
          mcp: {
            'flagsmith-selfhosted': {
              type: 'remote',
              url: mcpUrl,
              headers: { Authorization: authHeader },
              enabled: true,
            },
          },
        },
        null,
        2
      ),
    };
  }

  if (target === 'goose') {
    return {
      filename: 'goose-profile.local.yaml',
      content: [
        'extensions:',
        '  flagsmith-selfhosted:',
        '    name: Flagsmith Self-Hosted',
        '    type: streamable_http',
        `    uri: ${mcpUrl}`,
        '    headers:',
        `      Authorization: "${authHeader}"`,
        '    enabled: true',
        '',
      ].join('\n'),
    };
  }

  const filename = target === 'cline' ? 'cline.local.json' : 'claude-code.local.json';
  return {
    filename,
    content: JSON.stringify(
      {
        mcpServers: {
          'flagsmith-selfhosted': {
            url: mcpUrl,
            transport: 'streamable-http',
            headers: { Authorization: authHeader },
          },
        },
      },
      null,
      2
    ),
  };
}

export async function exportMcpConfigInteractive(cfg: ResolvedFlagLensConfig): Promise<void> {
  const choice = await vscode.window.showQuickPick(
    [
      { label: '$(sparkle) Cline / Roo Code', description: 'VS Code open-source coding agent (mcpServers JSON)', target: 'cline' as AgentTarget },
      { label: '$(terminal) OpenCode', description: 'Terminal AI coding agent (opencode.json)', target: 'opencode' as AgentTarget },
      { label: '$(hubot) Claude Code / Cursor', description: 'Streamable HTTP MCP server config (.mcp.json)', target: 'claude-code' as AgentTarget },
      { label: '$(tools) Goose (Linux Foundation AAIF)', description: 'Goose YAML profile with Flagsmith MCP', target: 'goose' as AgentTarget },
    ],
    { placeHolder: 'Select the open-source AI agent to generate a self-hosted Flagsmith MCP config for' }
  );

  if (!choice) return;

  const { filename, content } = buildMcpSnippet(choice.target, cfg);
  await vscode.env.clipboard.writeText(content);

  let savedNote = '';
  if (cfg.workspaceRoot) {
    const outDir = path.join(cfg.workspaceRoot, 'agent-configs');
    fs.mkdirSync(outDir, { recursive: true });
    const outPath = path.join(outDir, filename);
    fs.writeFileSync(outPath, `${content}\n`, 'utf8');
    savedNote = ` and saved to agent-configs/${filename}`;

    const doc = await vscode.workspace.openTextDocument(outPath);
    await vscode.window.showTextDocument(doc, { preview: true });
  }

  void vscode.window.showInformationMessage(
    `FlagLens: Copied self-hosted Flagsmith MCP config for ${choice.label.replace(/\$\([^)]+\)\s*/, '')} to clipboard${savedNote}!`
  );
}
