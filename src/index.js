import { readdir, readFile, lstat } from 'node:fs/promises';
import { resolve, join } from 'node:path';

const LOCKFILES = ['package-lock.json', 'npm-shrinkwrap.json', 'pnpm-lock.yaml', 'yarn.lock', 'bun.lock', 'bun.lockb'];
const MAX_MANIFEST_BYTES = 1024 * 1024;
const IGNORABLE_WARNINGS = new Set([
  'name', 'test-script', 'node-version', 'license-field', 'lockfile',
  'package-manager', 'readme', 'license-file', 'gitignore'
]);

function result(id, status, message, suggestion) {
  return { id, status, message, ...(suggestion ? { suggestion } : {}) };
}

function isObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function hasText(value) {
  return typeof value === 'string' && value.trim().length > 0;
}

function asset(entries, pattern) {
  return entries.some(entry => entry.isFile() && pattern.test(entry.name));
}

/**
 * Inspect a single Node.js project directory without changing files,
 * running project scripts, or traversing its dependency tree.
 */
export async function inspectProject(directory = '.') {
  if (!hasText(directory)) throw new TypeError('directory must be a non-empty string');
  const root = resolve(directory);
  const entries = await readdir(root, { withFileTypes: true });
  const checks = [];
  const manifestEntry = entries.find(entry => entry.name === 'package.json');
  let manifest = null;

  if (!manifestEntry) {
    checks.push(result('manifest', 'error', 'No package.json found.', 'Run npm init in your project folder or select the correct directory.'));
  } else if (!manifestEntry.isFile()) {
    checks.push(result('manifest', 'error', 'package.json is not a regular file.', 'Use a regular package.json file in the project directory.'));
  } else {
    const path = join(root, 'package.json');
    try {
      const info = await lstat(path);
      if (!info.isFile() || info.size > MAX_MANIFEST_BYTES) {
        checks.push(result('manifest', 'error', 'package.json is not a regular JSON file of 1 MiB or less.', 'Check the file type and reduce its size.'));
      } else {
        const parsed = JSON.parse((await readFile(path, 'utf8')).replace(/^\uFEFF/, ''));
        if (!isObject(parsed)) {
          checks.push(result('manifest', 'error', 'package.json must contain a JSON object.', 'Make sure the file starts with { and ends with }.'));
        } else {
          manifest = parsed;
          checks.push(result('manifest', 'pass', 'package.json contains a valid JSON object.'));
        }
      }
    } catch (error) {
      checks.push(result('manifest', 'error', error instanceof SyntaxError ? 'package.json contains invalid JSON.' : 'package.json could not be read.', 'Check for missing quotes, trailing commas, or file permissions.'));
    }
  }

  if (manifest) {
    checks.push(result('name', hasText(manifest.name) ? 'pass' : 'warn',
      hasText(manifest.name) ? 'Project has a package name.' : 'Package name is missing.',
      hasText(manifest.name) ? undefined : 'Add a descriptive name to package.json.'));
    const scripts = manifest.scripts;
    if (scripts !== undefined && !isObject(scripts)) {
      checks.push(result('scripts', 'error', 'The scripts field must be an object.', 'Use a mapping such as "scripts": { "test": "node --test" }.'));
    } else {
      const hasTest = hasText(scripts?.test) && !/^echo\s+["']?Error: no test specified/i.test(scripts.test.trim());
      checks.push(result('test-script', hasTest ? 'pass' : 'warn', hasTest ? 'Test script present. Test execution was not checked.' : 'A meaningful test script is missing.', hasTest ? undefined : 'Add tests and a test script so contributors can verify changes.'));
    }
    const nodeEngine = isObject(manifest.engines) && hasText(manifest.engines.node);
    checks.push(result('node-version', nodeEngine ? 'pass' : 'warn', nodeEngine ? 'A Node.js version requirement is declared.' : 'No Node.js version requirement declared.', nodeEngine ? undefined : 'Document a supported runtime in engines.node.'));
    const license = hasText(manifest.license);
    checks.push(result('license-field', license ? 'pass' : 'warn', license ? 'A package license declaration exists.' : 'No package license declared.', license ? undefined : 'Choose a license if you plan to distribute the project, or mark it UNLICENSED.'));
    const locks = LOCKFILES.filter(name => entries.some(entry => entry.isFile() && entry.name === name));
    const managers = new Set(locks.map(name => name === 'npm-shrinkwrap.json' || name === 'package-lock.json' ? 'npm' : name.startsWith('bun.') ? 'bun' : name.split(/[.-]/)[0]));
    checks.push(result('lockfile', managers.size > 1 ? 'warn' : locks.length ? 'pass' : 'warn',
      managers.size > 1 ? 'Lockfiles from multiple package managers were found.' : locks.length ? 'A dependency lockfile exists.' : 'No dependency lockfile found.',
      managers.size > 1 ? 'Choose one package manager and remove stale lockfiles after reviewing them.' : locks.length ? undefined : 'Install dependencies with your chosen package manager and commit the lockfile when appropriate.'));
    if (manifest.packageManager !== undefined) {
      const match = typeof manifest.packageManager === 'string'
        ? /^(npm|pnpm|yarn|bun)@[^\s]+$/.exec(manifest.packageManager)
        : null;
      if (!match) {
        checks.push(result('package-manager', 'warn', 'The packageManager declaration is not recognized.', 'Use a supported declaration such as npm@10.9.4 or pnpm@10.0.0.'));
      } else if (managers.size && !managers.has(match[1])) {
        checks.push(result('package-manager', 'warn', 'The declared package manager does not match the detected lockfile.', 'Review the packageManager field and lockfile before choosing a single manager.'));
      } else if (managers.size === 1) {
        checks.push(result('package-manager', 'pass', 'The declared package manager matches its lockfile.'));
      } else {
        checks.push(result('package-manager', 'info', 'The declared package manager could not be matched to exactly one lockfile family.'));
      }
    }
  }

  const readme = asset(entries, /^readme(?:\.(?:md|txt|rst))?$/i);
  checks.push(result('readme', readme ? 'pass' : 'warn', readme ? 'A README exists.' : 'No README found.', readme ? undefined : 'Add setup, usage, and contribution instructions.'));
  const licenseFile = asset(entries, /^(?:license|licence|copying)(?:\.(?:md|txt))?$/i);
  const privateProject = manifest?.private === true || manifest?.license === 'UNLICENSED';
  checks.push(result('license-file', licenseFile ? 'pass' : privateProject ? 'info' : 'warn', licenseFile ? 'A license file exists.' : privateProject ? 'No license file found; package is private or marked UNLICENSED.' : 'No license file found.', licenseFile || privateProject ? undefined : 'Include the full license text if releasing this project as open source.'));
  const gitignore = asset(entries, /^\.gitignore$/);
  checks.push(result('gitignore', gitignore ? 'pass' : 'warn', gitignore ? 'A .gitignore exists.' : 'No .gitignore found.', gitignore ? undefined : 'Ignore generated files and local secrets before committing.'));

  const envFiles = entries.filter(entry => entry.isFile() && /^\.env(?:\..+)?$/.test(entry.name) && !/\.(?:example|sample|template)$/.test(entry.name));
  if (envFiles.length) {
    checks.push(result('local-env', 'info', 'Local environment files exist (contents were not read).', 'Check that files containing secrets are ignored and never committed.'));
  }

  // Teams can document intentional exceptions without hiding malformed manifests
  // or other errors. Keep the downgraded warning visible and retain its stable ID.
  const config = manifest?.devstarterCheck;
  if (config !== undefined) {
    const isValid = isObject(config)
      && Object.keys(config).every(key => key === 'ignoreWarnings')
      && (config.ignoreWarnings === undefined || (
        Array.isArray(config.ignoreWarnings)
        && config.ignoreWarnings.every(id => typeof id === 'string' && IGNORABLE_WARNINGS.has(id))
      ));
    if (!isValid) {
      checks.push(result('configuration', 'error', 'Invalid devstarterCheck configuration.', 'Use an object with an ignoreWarnings array of supported check IDs; see the README.'));
    } else {
      const ignored = new Set(config.ignoreWarnings ?? []);
      for (const check of checks) {
        if (check.status === 'warn' && ignored.has(check.id)) {
          check.status = 'info';
          check.message = 'Ignored warning: ' + check.message;
        }
      }
    }
  }

  const summary = { pass: 0, warn: 0, error: 0, info: 0 };
  for (const check of checks) summary[check.status]++;
  return { formatVersion: 1, directory: root, checks, summary };
}

/** Return true if a report should fail a CI build or local check. */
export function hasFailures(report, { strict = false } = {}) {
  return report.summary.error > 0 || (strict && report.summary.warn > 0);
}

function formatSummary({ pass, warn, error, info }, { singular = false } = {}) {
  // Markdown uses the same plural labels for all counts.
  const count = (n, label) => `${n} ${label}${singular && n === 1 ? '' : 's'}`;
  return [`${pass} passed`, count(warn, 'warning'), count(error, 'error'), count(info, 'note')].join(' · ');
}

/** Convert a report into a plain-text checklist, with the most urgent findings first. */
export function formatReport(report) {
  const lines = ['DevStarter project check'];
  for (const [status, heading] of [
    ['error', 'Errors'], ['warn', 'Warnings'], ['info', 'Notes'], ['pass', 'Passed checks']
  ]) {
    const group = report.checks.filter(check => check.status === status);
    if (!group.length) continue;
    lines.push('', `${heading} (${group.length})`);
    for (const { message, suggestion } of group) {
      lines.push(`[${status.toUpperCase()}] ${message}`);
      if (suggestion) lines.push('  Suggestion: ' + suggestion);
    }
  }
  lines.push('', formatSummary(report.summary, { singular: true }));
  return lines.join('\n');
}

function markdownCell(text) {
  return text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
    .replace(/[\\|`*_[\]~]/g, '\\$&')
    .replace(/\r\n?|\n/g, '<br>');
}

/** Format the checks for a GitHub step summary without the local directory. */
export function formatMarkdown(report) {
  const lines = [
    '## DevStarter project check', '', formatSummary(report.summary), '',
    '| Check ID | Status | Message | Suggestion |',
    '| --- | --- | --- | --- |'
  ];
  for (const { id, status, message, suggestion } of report.checks) {
    const cells = [id, status.toUpperCase(), message, suggestion ?? ''];
    lines.push('| ' + cells.map(markdownCell).join(' | ') + ' |');
  }
  return lines.join('\n');
}
