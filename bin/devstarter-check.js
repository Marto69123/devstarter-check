#!/usr/bin/env node
import { inspectProject, formatReport, formatMarkdown, hasFailures } from '../src/index.js';
import { readFile } from 'node:fs/promises';

import { join } from 'node:path';
import { guide, readinessScore } from '../src/views.js';
import { members } from '../src/workspaces.js';

const usage = `Usage: devstarter-check [directory] [--json | --markdown | --guide] [--strict] [--score] [--workspaces]

Inspect a Node.js project before sharing it with contributors.

Options:
  --json     Emit a machine-readable JSON report
  --markdown Emit a Markdown table for a GitHub step summary
  --guide    Group next steps by priority
  --score    Include a setup readiness score
  --workspaces  Check declared packages and the root
  --strict   Exit 1 for warnings as well as errors
  --help     Show this help
  --version  Print the package version

Exit codes: 0 = success, 1 = findings, 2 = invalid arguments or unreadable directory.`;

async function main(args) {
  let directory;
  let guided = false, score = false, workspaces = false;
  let json = false;
  let markdown = false;
  let strict = false;
  let positional = false;
  for (const arg of args) {
    if (!positional && arg === '--') positional = true;
    else if (!positional && (arg === '--help' || arg === '-h')) {
      console.log(usage);
      return 0;
    } else if (!positional && (arg === '--version' || arg === '-v')) {
      const pkg = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'));
      console.log(pkg.version);
      return 0;
    } else if (!positional && arg === '--json') json = true;
    else if (!positional && arg === '--markdown') markdown = true;
    else if (!positional && arg === '--guide') guided = true;
    else if (!positional && arg === '--score') score = true;
    else if (!positional && arg === '--workspaces') workspaces = true;
    else if (!positional && arg === '--strict') strict = true;
    else if ((!positional && arg.startsWith('-')) || directory !== undefined) {
      console.error('Unexpected argument: ' + JSON.stringify(arg) + '\nUse --help for usage.');
      return 2;
    } else directory = arg;
  }
  if ([json, markdown, guided].filter(Boolean).length > 1) {
    console.error('Choose only one of --json, --markdown and --guide.');
    return 2;
  }
  try {
    const root = await inspectProject(directory ?? '.');
    const reports = [root];
    const names = ['.'];
    if (workspaces) {
      names.push(...await members(root.directory));
      for (const name of names.slice(1)) reports.push(await inspectProject(join(root.directory, name)));
    }
    if (score) {
      for (const report of reports) report.score = readinessScore(report.summary);
    }
    if (json) {
      console.log(JSON.stringify(workspaces ? reports : root, null, 2));
    } else {
      const format = guided ? guide : markdown ? formatMarkdown : formatReport;
      console.log(reports.map((report, i) => {
        let output = format(report);
        if (workspaces) {
          const label = names[i].replace(/[^a-zA-Z0-9./-]/g, c => '%' + c.codePointAt(0).toString(16) + '%');
          output = (markdown ? '# ' : '') + 'Project: ' + label + '\n\n' + output;
        }
        if (score) output += '\n\nSetup readiness: ' + (report.score === null ? 'N/A' : report.score + '/100');
        return output;
      }).join('\n\n'));
    }
    return reports.some(report => hasFailures(report, { strict })) ? 1 : 0;
  } catch {
    // Avoid echoing an OS-specific path or untrusted terminal control characters.
    console.error(workspaces ? 'Could not inspect workspaces. Check declarations, search limits and directory access.' : 'Could not inspect the project directory. Make sure it exists and is readable.');
    return 2;
  }
}

process.exitCode = await main(process.argv.slice(2));
