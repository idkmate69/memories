#!/usr/bin/env node
// Builds the web app and publishes dist/ to the gh-pages branch (GitHub Pages source).
// Usage: npm run pages:publish
// Authentication: uses GH_TOKEN / GITHUB_TOKEN if set, otherwise the local
// secrets/github-idkmate69.token file when present, otherwise the system git credentials.
import { execFileSync, execSync } from 'node:child_process';
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const tokenFile = join(root, 'secrets', 'github-idkmate69.token');
const token =
  process.env.GH_TOKEN ||
  process.env.GITHUB_TOKEN ||
  (existsSync(tokenFile) ? readFileSync(tokenFile, 'utf8').trim() : '');

const run = (cmd, args, cwd = root, env = process.env) =>
  execFileSync(cmd, args, { cwd, stdio: 'inherit', env });

// Through the shell so it works with npm.cmd on Windows as well.
execSync('npm run build', { cwd: root, stdio: 'inherit', env: process.env });
const remote = execFileSync('git', ['remote', 'get-url', 'origin'], { cwd: root, encoding: 'utf8' }).trim();

const stage = mkdtempSync(join(tmpdir(), 'memories-pages-'));
try {
  cpSync(join(root, 'dist'), stage, { recursive: true });
  writeFileSync(join(stage, '.nojekyll'), '');
  const git = (args) => run('git', args, stage);
  git(['init', '-b', 'gh-pages']);
  git(['config', 'user.name', 'Memories Deploy']);
  git(['config', 'user.email', 'memories-deploy@users.noreply.github.com']);
  git(['add', '-A']);
  git(['commit', '-m', `Deploy web build ${new Date().toISOString()}`]);
  if (token) {
    const helper = '!f() { echo username=idkmate69; echo "password=$GH_PUSH_TOKEN"; }; f';
    run(
      'git',
      ['-c', 'credential.helper=', '-c', `credential.helper=${helper}`, 'push', '--force', remote, 'gh-pages'],
      stage,
      { ...process.env, GH_PUSH_TOKEN: token },
    );
  } else {
    git(['push', '--force', remote, 'gh-pages']);
  }
  console.log(`Published web build to gh-pages on ${remote}`);
} finally {
  rmSync(stage, { recursive: true, force: true });
}
