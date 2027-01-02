import { readinessScore } from '../src/views.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, writeFile, mkdir, rm, symlink, readdir, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { inspectProject, hasFailures, formatReport, formatMarkdown } from '../src/index.js';

const cli = fileURLToPath(new URL('../bin/devstarter-check.js', import.meta.url));

const goodManifest = {
  name: 'example',
  scripts: { test: 'node --test' },
  engines: { node: '>=20' },
  license: 'MIT'
};

async function fixture(t, manifest = goodManifest, files = []) {
  const dir = await mkdtemp(join(tmpdir(), 'devstarter-test-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  if (manifest !== null) {
    await writeFile(join(dir, 'package.json'), typeof manifest === 'string' ? manifest : JSON.stringify(manifest));
  }
  for (const file of files) await writeFile(join(dir, file), 'example contents');
  return dir;
}

const goodFiles = ['README.md', 'LICENSE', '.gitignore', 'package-lock.json'];
const get = (report, id) => report.checks.find(check => check.id === id);
const run = (...args) => spawnSync(process.execPath, [cli, ...args], { encoding: 'utf8' });

test('a complete project passes all checks', async t => {
  const report = await inspectProject(await fixture(t, goodManifest, goodFiles));
  assert.equal(report.formatVersion, 1);
  assert.equal(report.summary.pass, 9);
  assert.equal(report.summary.warn, 0);
  assert.equal(report.summary.error, 0);
  assert.equal(hasFailures(report, { strict: true }), false);
});

test('adding tsconfig.json leaves JavaScript project checks unchanged', async t => {
  const dir = await fixture(t, goodManifest, [...goodFiles, 'index.js']);
  const before = await inspectProject(dir);
  assert.equal(hasFailures(before, { strict: true }), false);

  await writeFile(join(dir, 'tsconfig.json'), '{}');
  const after = await inspectProject(dir);
  assert.deepEqual(after.checks, before.checks);
});

test('missing manifest is an error', async t => {
  const report = await inspectProject(await fixture(t, null));
  assert.equal(get(report, 'manifest').status, 'error');
  assert.equal(hasFailures(report), true);
  assert.equal(get(report, 'scripts'), undefined);
});

test('invalid JSON is reported without throwing', async t => {
  const report = await inspectProject(await fixture(t, '{"name":'));
  assert.equal(get(report, 'manifest').status, 'error');
});

test('an array is not a valid manifest object', async t => {
  const report = await inspectProject(await fixture(t, '[]'));
  assert.equal(get(report, 'manifest').status, 'error');
});

test('a manifest with a UTF-8 BOM is accepted', async t => {
  const report = await inspectProject(await fixture(t, '\uFEFF' + JSON.stringify(goodManifest)));
  assert.equal(get(report, 'manifest').status, 'pass');
});

test('a directory named package.json is rejected', async t => {
  const dir = await fixture(t, null);
  await mkdir(join(dir, 'package.json'));
  assert.equal(get(await inspectProject(dir), 'manifest').status, 'error');
});

test('a symbolic link manifest is rejected rather than read', async t => {
  const dir = await fixture(t, null);
  await writeFile(join(dir, 'other.json'), '{}');
  await symlink(join(dir, 'other.json'), join(dir, 'package.json'));
  assert.equal(get(await inspectProject(dir), 'manifest').status, 'error');
});

test('oversized manifest is rejected', async t => {
  const dir = await fixture(t, ' '.repeat(1024 * 1024 + 1));
  assert.equal(get(await inspectProject(dir), 'manifest').status, 'error');
});

test('minimal manifest produces warnings with actionable suggestions', async t => {
  const report = await inspectProject(await fixture(t, {}));
  assert.equal(report.summary.error, 0);
  assert.equal(report.summary.warn, 8);
  assert.ok(report.checks.filter(c => c.status === 'warn').every(c => c.suggestion));
  assert.equal(hasFailures(report), false);
  assert.equal(hasFailures(report, { strict: true }), true);
});

test('default npm test placeholder is flagged', async t => {
  const report = await inspectProject(await fixture(t, { ...goodManifest, scripts: { test: 'echo "Error: no test specified" && exit 1' } }));
  assert.equal(get(report, 'test-script').status, 'warn');
});

test('test-script pass clarifies that tests were not run', async t => {
  for (const script of ["echo 'no tests'", 'node --test']) {
    const dir = await fixture(t, { ...goodManifest, scripts: { test: script } }, goodFiles);
    const report = await inspectProject(dir);
    const finding = get(report, 'test-script');
    assert.equal(finding.status, 'pass');
    assert.equal(finding.message, 'Test script present. Test execution was not checked.');
    assert.equal(hasFailures(report, { strict: true }), false);
    const output = run('--strict', dir);
    assert.equal(output.status, 0);
    assert.match(output.stdout, /Test script present\. Test execution was not checked\./);
    assert.match(formatMarkdown(report), /Test script present\. Test execution was not checked\./);
  }
});

test('invalid scripts field is an error', async t => {
  const report = await inspectProject(await fixture(t, { ...goodManifest, scripts: [] }));
  assert.equal(get(report, 'scripts').status, 'error');
});

test('multiple package managers are flagged', async t => {
  const report = await inspectProject(await fixture(t, goodManifest, ['package-lock.json', 'pnpm-lock.yaml']));
  assert.equal(get(report, 'lockfile').status, 'warn');
});

test('npm lock and shrinkwrap count as one package manager', async t => {
  const report = await inspectProject(await fixture(t, goodManifest, ['package-lock.json', 'npm-shrinkwrap.json']));
  assert.equal(get(report, 'lockfile').status, 'pass');
});

test('bun lockfile formats count as one package manager', async t => {
  const report = await inspectProject(await fixture(t, goodManifest, ['bun.lock', 'bun.lockb']));
  assert.equal(get(report, 'lockfile').status, 'pass');
});

test('private project does not warn about a missing license file', async t => {
  const report = await inspectProject(await fixture(t, { ...goodManifest, private: true, license: 'UNLICENSED' }));
  assert.equal(get(report, 'license-file').status, 'info');
});

test('environment files produce only a note; templates do not', async t => {
  const dir = await fixture(t, goodManifest, ['.env.example']);
  assert.equal(get(await inspectProject(dir), 'local-env'), undefined);
  await writeFile(join(dir, '.env.local'), 'SECRET=abc');
  const report = await inspectProject(dir);
  assert.equal(get(report, 'local-env').status, 'info');
  assert.ok(!JSON.stringify(report).includes('SECRET=abc'));
});

test('readme and license names are case-insensitive', async t => {
  const report = await inspectProject(await fixture(t, goodManifest, ['ReadMe.txt', 'licence.md']));
  assert.equal(get(report, 'readme').status, 'pass');
  assert.equal(get(report, 'license-file').status, 'pass');
});

test('readme directories and symlink lockfiles are not treated as files', async t => {
  const dir = await fixture(t);
  await mkdir(join(dir, 'README.md'));
  await symlink(join(dir, 'package.json'), join(dir, 'package-lock.json'));
  const report = await inspectProject(dir);
  assert.equal(get(report, 'readme').status, 'warn');
  assert.equal(get(report, 'lockfile').status, 'warn');
});

test('inspection does not run scripts or modify the project', async t => {
  const dir = await fixture(t, { ...goodManifest, scripts: { test: 'touch ran-test' } });
  const original = await readFile(join(dir, 'package.json'), 'utf8');
  await inspectProject(dir);
  assert.deepEqual(await readdir(dir), ['package.json']);
  assert.equal(await readFile(join(dir, 'package.json'), 'utf8'), original);
});

test('plain text report includes status and summary', async t => {
  const report = await inspectProject(await fixture(t, goodManifest, goodFiles));
  assert.match(formatReport(report), /^DevStarter project check\n\nPassed checks \(9\)\n\[PASS\]/);
  assert.match(formatReport(report), /9 passed · 0 warnings · 0 errors/);
});

test('Markdown lists findings and totals without the local directory', async t => {
  const report = await inspectProject(await fixture(t, null));
  const output = formatMarkdown(report);
  assert.ok(output.includes('| manifest | ERROR | No package.json found. | Run npm init'));
  assert.match(output, /0 passed · 3 warnings · 1 errors · 0 notes/);
  assert.ok(!output.includes(report.directory));
});

test('Markdown keeps special characters and line breaks inside their cells', () => {
  const output = formatMarkdown({
    checks: [{ id: 'a|b', status: 'info', message: '<b> & `code`\r\n[next](url)', suggestion: '*fix* \\ | ~now~' }],
    summary: { pass: 0, warn: 0, error: 0, info: 1 }
  });
  assert.ok(output.includes('| a\\|b | INFO | &lt;b&gt; &amp; \\`code\\`<br>\\[next\\](url) | \\*fix\\* \\\\ \\| \\~now\\~ |'));
});

test('Markdown handles an empty report', () => {
  const output = formatMarkdown({ checks: [], summary: { pass: 0, warn: 0, error: 0, info: 0 } });
  assert.match(output, /0 passed · 0 warnings · 0 errors · 0 notes/);
  assert.doesNotMatch(output, /undefined/);
});

test('CLI Markdown keeps exit codes and cannot be combined with JSON', async t => {
  const dir = await fixture(t, goodManifest, goodFiles);
  const out = run('--markdown', '--strict', '--', dir);
  assert.equal(out.status, 0);
  assert.equal(out.stdout, formatMarkdown(await inspectProject(dir)) + '\n');
  assert.match(out.stdout, /\| name \| PASS \| Project has a package name\. \|  \|/);
  assert.equal(run('--markdown', await fixture(t, null)).status, 1);
  assert.equal(run('--strict', '--markdown', await fixture(t, {})).status, 1);
  assert.equal(run('--markdown', '--json').status, 2);
  assert.equal(run('--json', '--markdown').status, 2);
});

test('CLI emits valid JSON and proper status', async t => {
  const dir = await fixture(t, goodManifest, goodFiles);
  const out = run(dir, '--json', '--strict');
  assert.equal(out.status, 0);
  assert.equal(JSON.parse(out.stdout).summary.pass, 9);
});

test('CLI warning exit code changes with strict mode', async t => {
  const dir = await fixture(t, {});
  assert.equal(run(dir).status, 0);
  assert.equal(run(dir, '--strict').status, 1);
});

test('CLI exits 1 on a missing manifest', async t => {
  const dir = await fixture(t, null);
  assert.equal(run(dir).status, 1);
});

test('CLI exits 2 on invalid directory', async t => {
  const dir = await fixture(t);
  assert.equal(run(join(dir, 'missing')).status, 2);
});

test('CLI exits 2 on unexpected arguments', () => {
  assert.equal(run('--not-an-option').status, 2);
  assert.equal(run('.', '.').status, 2);
});

test('CLI help and version are accessible', async () => {
  assert.match(run('--help').stdout, /Usage: devstarter-check/);
  const pkg = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'));
  assert.equal(run('--version').stdout.trim(), pkg.version);
});

test('invalid library argument rejects clearly', async () => {
  await assert.rejects(inspectProject(''), TypeError);
});

test('declared npm package manager is matched to its lockfile', async t => {
  const dir = await fixture(t, { ...goodManifest, packageManager: 'npm@10.9.4' }, goodFiles);
  assert.equal(get(await inspectProject(dir), 'package-manager').status, 'pass');
});

test('declared pnpm manager is matched to its lockfile', async t => {
  const dir = await fixture(t, { ...goodManifest, packageManager: 'pnpm@10.0.0' }, ['pnpm-lock.yaml']);
  assert.equal(get(await inspectProject(dir), 'package-manager').status, 'pass');
});

test('package manager declaration conflicts with existing lockfile', async t => {
  const dir = await fixture(t, { ...goodManifest, packageManager: 'yarn@4.0.0' }, ['package-lock.json']);
  assert.equal(get(await inspectProject(dir), 'package-manager').status, 'warn');
});

test('malformed package manager is warned about', async t => {
  const dir = await fixture(t, { ...goodManifest, packageManager: ['npm'] }, goodFiles);
  assert.equal(get(await inspectProject(dir), 'package-manager').status, 'warn');
});

test('package manager without lockfile stays informational', async t => {
  const dir = await fixture(t, { ...goodManifest, packageManager: 'bun@1.3.0' }, []);
  const report = await inspectProject(dir);
  assert.equal(get(report, 'package-manager').status, 'info');
  assert.equal(get(report, 'lockfile').status, 'warn');
});

test('conflicting lockfile families still produce a warning', async t => {
  const dir = await fixture(t, { ...goodManifest, packageManager: 'npm@10.9.4' }, ['package-lock.json', 'yarn.lock']);
  const report = await inspectProject(dir);
  assert.equal(get(report, 'package-manager').status, 'info');
  assert.equal(get(report, 'lockfile').status, 'warn');
});

test('a configured warning remains visible as a note and passes strict mode', async t => {
  const dir = await fixture(t, { ...goodManifest, devstarterCheck: { ignoreWarnings: ['readme'] } }, ['LICENSE', '.gitignore', 'package-lock.json']);
  const report = await inspectProject(dir);
  assert.equal(get(report, 'readme').status, 'info');
  assert.match(get(report, 'readme').message, /^Ignored warning:/);
  assert.equal(hasFailures(report, { strict: true }), false);
  assert.equal(report.summary.info, 1);
});

test('ignoring a passing check does not change it', async t => {
  const dir = await fixture(t, { ...goodManifest, devstarterCheck: { ignoreWarnings: ['readme'] } }, goodFiles);
  assert.equal(get(await inspectProject(dir), 'readme').status, 'pass');
});

test('invalid warning IDs cannot silence errors', async t => {
  const dir = await fixture(t, { ...goodManifest, scripts: [], devstarterCheck: { ignoreWarnings: ['scripts'] } }, goodFiles);
  const report = await inspectProject(dir);
  assert.equal(get(report, 'scripts').status, 'error');
  assert.equal(get(report, 'configuration').status, 'error');
  assert.equal(hasFailures(report), true);
});

test('unknown configuration keys are rejected', async t => {
  const dir = await fixture(t, { ...goodManifest, devstarterCheck: { ignoreWarning: ['readme'] } }, goodFiles);
  assert.equal(get(await inspectProject(dir), 'configuration').status, 'error');
});

test('non-array ignored warning configuration is rejected', async t => {
  const dir = await fixture(t, { ...goodManifest, devstarterCheck: { ignoreWarnings: 'readme' } }, goodFiles);
  assert.equal(get(await inspectProject(dir), 'configuration').status, 'error');
});

test('configuration is optional and empty configuration is accepted', async t => {
  const dir = await fixture(t, { ...goodManifest, devstarterCheck: {} }, goodFiles);
  const report = await inspectProject(dir);
  assert.equal(get(report, 'configuration'), undefined);
  assert.equal(hasFailures(report, { strict: true }), false);
});

test('the bundled example project reports the documented warnings', async () => {
  const dir = fileURLToPath(new URL('../examples/incomplete-project', import.meta.url));
  const report = await inspectProject(dir);
  assert.equal(report.summary.pass, 2);
  assert.equal(report.summary.warn, 7);
  assert.equal(report.summary.error, 0);
  assert.deepEqual(
    report.checks.filter(check => check.status === 'warn').map(check => check.id),
    ['test-script', 'node-version', 'license-field', 'lockfile', 'readme', 'license-file', 'gitignore']
  );
  assert.equal(hasFailures(report), false);
  assert.equal(hasFailures(report, { strict: true }), true);
});

test('the TypeScript starter reports setup gaps without running tsc', async () => {
  const dir = fileURLToPath(new URL('../examples/typescript-project', import.meta.url));
  const config = JSON.parse(await readFile(join(dir, 'tsconfig.json'), 'utf8'));
  assert.equal(config.compilerOptions.strict, true);
  const report = await inspectProject(dir);
  assert.deepEqual(report.summary, { pass: 4, warn: 4, error: 0, info: 1 });
  assert.deepEqual(
    report.checks.filter(check => check.status === 'warn').map(check => check.id),
    ['test-script', 'lockfile', 'readme', 'gitignore']
  );
  assert.equal(get(report, 'license-file').status, 'info');
  assert.equal(hasFailures(report), false);
  assert.equal(hasFailures(report, { strict: true }), true);
});

test('configuration schema lists exactly the warnings the implementation accepts', async t => {
  const schema = JSON.parse(await readFile(new URL('../schema/devstarter-check.schema.json', import.meta.url), 'utf8'));
  assert.equal(schema.type, 'object');
  assert.equal(schema.additionalProperties, false);
  const warningIds = schema.properties.ignoreWarnings.items.enum;
  assert.deepEqual(warningIds, ['name', 'test-script', 'node-version', 'license-field', 'lockfile', 'package-manager', 'readme', 'license-file', 'gitignore']);
  for (const config of [...schema.examples, { ignoreWarnings: warningIds }, { ignoreWarnings: ['readme', 'readme'] }]) {
    const report = await inspectProject(await fixture(t, { ...goodManifest, devstarterCheck: config }));
    assert.notEqual(get(report, 'configuration')?.status, 'error');
  }
  for (const config of [{ ignoreWarnings: ['manifest'] }, { ignoreWarnings: 'readme' }, { unknown: true }, null, [], { ignoreWarnings: [1] }]) {
    const report = await inspectProject(await fixture(t, { ...goodManifest, devstarterCheck: config }));
    assert.equal(get(report, 'configuration')?.status, 'error');
  }
});

test('scores count warnings and errors equally and exclude notes', () => {
  for (const [pass, warn, error, expected] of [[0,0,0,null], [0,1,1,0], [2,0,1,67], [1,0,0,100]]) {
    assert.equal(readinessScore({ pass, warn, error, info: 3 }), expected);
  }
});

test('scoring is opt-in and strict mode changes only the exit status', async t => {
  const dir = await fixture(t, goodManifest, goodFiles.slice(1));
  assert.equal('score' in JSON.parse(run(dir, '--json').stdout), false);
  const normal = run(dir, '--json', '--score');
  const strict = run(dir, '--json', '--score', '--strict');
  assert.equal(normal.status, 0);
  assert.equal(strict.status, 1);
  assert.equal(normal.stdout, strict.stdout);
  assert.equal(JSON.parse(normal.stdout).score, 89);
  const ignored = await fixture(t, { ...goodManifest, devstarterCheck: { ignoreWarnings: ['readme'] } }, goodFiles.slice(1));
  assert.match(run(ignored, '--markdown', '--score').stdout, /100\/100/);
});

test('guide prioritizes errors and supports clean reports', async t => {
  const dir = await fixture(t, null, ['.env']);
  const mixed = run(dir, '--guide');
  assert.equal(mixed.status, 1);
  assert.match(mixed.stdout, /Fix first.*No package.json.*Review next.*Notes/s);
  assert.equal(run('--guide', '--json').status, 2);
  assert.equal(run('--guide', '--markdown').status, 2);
  const clean = await fixture(t, goodManifest, goodFiles);
  assert.match(run(clean, '--guide', '--score').stdout, /No errors or warnings.*100\/100/s);
});

test('workspace checks sort, deduplicate, exclude and skip symlinked directories', async t => {
  const dir = await fixture(t, { ...goodManifest, workspaces: { packages: ['apps/*/*', 'apps/a/web', '!apps/a/tmp'] } }, goodFiles);
  const base = join(dir, 'apps/a');
  for (const name of ['web', 'tmp', 'api']) {
    await mkdir(join(base, name), { recursive: true });
    await writeFile(join(base, name, 'package.json'), name === 'api' ? '{' : '{}');
  }
  await symlink(await fixture(t), join(base, 'outside'), 'dir');
  assert.equal(run(dir).status, 0);
  const result = run(dir, '--workspaces', '--json', '--score');
  assert.equal(result.status, 1);
  const reports = JSON.parse(result.stdout);
  assert.deepEqual(reports.map(r => r.directory), [dir, join(base, 'api'), join(base, 'web')]);
  assert.equal(reports[0].score, 100);
  assert.equal(reports[1].summary.error, 1);
});

test('empty workspaces check only the root and pnpm supports simple lists', async t => {
  const dir = await fixture(t, { ...goodManifest, workspaces: [] }, goodFiles);
  assert.equal(JSON.parse(run(dir, '--workspaces', '--json').stdout).length, 1);
  await writeFile(join(dir, 'pnpm-workspace.yaml'), "packages:\n  - 'packages/*'\n");
  await mkdir(join(dir, 'packages/core'), { recursive: true });
  await writeFile(join(dir, 'packages/core/package.json'), '{}');
  assert.equal(run(dir, '--workspaces').status, 0);
  const result = run(dir, '--workspaces', '--strict', '--guide');
  assert.equal(result.status, 1);
  assert.match(result.stdout, /Project: packages\/core/);
});

test('unsafe, unbounded and unsupported declarations fail explicitly', async t => {
  for (const workspaces of [['../outside'], ['packages/**'], Array(65).fill('a'), null]) {
    const dir = await fixture(t, { workspaces });
    assert.equal(run(dir, '--workspaces').status, 2);
  }
});

test('plain text with no findings has no empty sections', () => {
  assert.equal(formatReport({
    checks: [], summary: { pass: 0, warn: 0, error: 0, info: 0 }
  }), 'DevStarter project check\n\n0 passed · 0 warnings · 0 errors · 0 notes');
});

test('plain text keeps each warning and its suggestion together', () => {
  const report = {
    checks: [
      { status: 'warn', message: 'No README.', suggestion: 'Document setup.' },
      { status: 'warn', message: 'No license.' }
    ],
    summary: { pass: 0, warn: 2, error: 0, info: 0 }
  };
  assert.equal(formatReport(report), [
    'DevStarter project check', '',
    'Warnings (2)',
    '[WARN] No README.',
    '  Suggestion: Document setup.',
    '[WARN] No license.', '',
    '0 passed · 2 warnings · 0 errors · 0 notes'
  ].join('\n'));
});

test('plain text puts errors first without reordering the underlying report', () => {
  const report = {
    checks: [
      { status: 'pass', message: 'Found README.' },
      { status: 'info', message: 'Optional.' },
      { status: 'warn', message: 'No license.' },
      { status: 'error', message: 'Missing manifest.', suggestion: 'Run npm init.' }
    ],
    summary: { pass: 1, warn: 1, error: 1, info: 1 }
  };
  const original = structuredClone(report);
  assert.equal(formatReport(report), [
    'DevStarter project check', '',
    'Errors (1)', '[ERROR] Missing manifest.', '  Suggestion: Run npm init.', '',
    'Warnings (1)', '[WARN] No license.', '',
    'Notes (1)', '[INFO] Optional.', '',
    'Passed checks (1)', '[PASS] Found README.', '',
    '1 passed · 1 warning · 1 error · 1 note'
  ].join('\n'));
  assert.deepEqual(report, original);
});
