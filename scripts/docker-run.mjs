#!/usr/bin/env node
/**
 * Cross-platform Docker Compose launcher for FlagLens.
 * Automatically discovers Docker Desktop on Windows even if an IDE terminal
 * was opened before Docker Desktop updated the system PATH.
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

function findDockerExecutable() {
  const candidates = [];

  if (process.platform === 'win32') {
    const localAppData = process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local');
    const programFiles = process.env.ProgramFiles || 'C:\\Program Files';
    candidates.push(
      path.join(localAppData, 'Programs', 'DockerDesktop', 'resources', 'bin', 'docker.exe'),
      path.join(programFiles, 'Docker', 'Docker', 'resources', 'bin', 'docker.exe')
    );
  }

  // Try PATH first
  const probe = spawnSync('docker', ['--version'], { stdio: 'ignore' });
  if (probe.status === 0) return 'docker';

  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      return candidate;
    }
  }

  console.error('\x1b[31mError:\x1b[0m Could not find Docker CLI on PATH or standard Docker Desktop locations.');
  console.error('Install Docker Desktop or open this repo in GitHub Codespaces.');
  process.exit(1);
}

const dockerBin = findDockerExecutable();
const dockerDir = dockerBin !== 'docker' ? path.dirname(dockerBin) : null;
const env = { ...process.env };
if (dockerDir) {
  const pathKey = Object.keys(env).find((k) => k.toLowerCase() === 'path') || 'PATH';
  env[pathKey] = `${dockerDir}${path.delimiter}${env[pathKey] || ''}`;
}

const args = process.argv.slice(2);
const result = spawnSync(dockerBin, args, {
  stdio: 'inherit',
  env,
  cwd: path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '..'),
});

if (result.error) {
  console.error(result.error.message);
  process.exit(1);
}
process.exit(result.status ?? 0);
