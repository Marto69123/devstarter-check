import { lstat, opendir, readFile } from 'node:fs/promises';
import { join } from 'node:path';

async function stat(path) {
  try {
    return await lstat(path);
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
}

async function config(path) {
  const info = await stat(path);
  if (!info) return;
  if (!info.isFile() || info.size > 1024 * 1024) throw new Error('Invalid workspace file');
  return (await readFile(path, 'utf8')).replace(/^\uFEFF/, '');
}

// Accept only a simple block list. Never interpret arbitrary YAML or glob syntax.
async function declarations(root) {
  const yaml = await config(join(root, 'pnpm-workspace.yaml'));
  if (yaml === undefined) {
    const { workspaces } = JSON.parse(await config(join(root, 'package.json')));
    return Array.isArray(workspaces) ? workspaces : workspaces?.packages;
  }
  const lines = yaml.split(/\r?\n/).map(line => line.trim()).filter(line => line && !line.startsWith('#'));
  if (lines.shift() !== 'packages:') throw new Error('Expected packages');
  return lines.map(line => {
    const match = /^-\s+(['"]?)([^'"\s]+)\1$/.exec(line);
    if (!match) throw new Error('Unsupported declaration');
    return match[2];
  });
}

export async function members(root) {
  const patterns = await declarations(root);
  if (!Array.isArray(patterns) || patterns.length > 64) throw new Error('Invalid workspace list');
  const includes = [];
  const excludes = [];
  for (const pattern of patterns) {
    const parts = pattern.replace(/^!/, '').split('/');
    if (parts.length > 6 || parts.some(p => p !== '*' && !/^[a-zA-Z0-9_@-][a-zA-Z0-9_@.-]*$/.test(p))) {
      throw new Error('Unsupported workspace pattern');
    }
    (pattern.startsWith('!') ? excludes : includes).push(parts);
  }

  let remaining = 4096;
  const found = new Set();
  async function visit(parts, path = []) {
    const dir = join(root, ...path);
    if (!parts.length) {
      if (await stat(join(dir, 'package.json'))) found.add(path.join('/'));
      if (found.size > 128) throw new Error('Too many packages');
      return;
    }
    const [part, ...rest] = parts;
    const entries = part === '*' ? await opendir(dir) : [{ name: part }];
    for await (const { name } of entries) {
      if (--remaining < 0) throw new Error('Workspace search limit');
      if (name.startsWith('.') || name.toLowerCase() === 'node_modules') continue;
      const next = [...path, name];
      if (excludes.some(rule => rule.length === next.length &&
        rule.every((item, i) => item === '*' || item.toLowerCase() === next[i].toLowerCase()))) continue;
      if ((await stat(join(dir, name)))?.isDirectory()) await visit(rest, next);
    }
  }
  for (const parts of includes) await visit(parts);
  return [...found].sort();
}
