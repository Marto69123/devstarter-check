# DevStarter Check

[![CI](https://github.com/Marto69123/devstarter-check/actions/workflows/ci.yml/badge.svg)](https://github.com/Marto69123/devstarter-check/actions/workflows/ci.yml)
[![npm version](https://img.shields.io/npm/v/devstarter-check)](https://www.npmjs.com/package/devstarter-check)

A small, offline readiness checker for Node.js projects. It explains common project setup problems in plain language and suggests what to do next.

New contributors often have to guess which Node.js version to use, how to run tests, or which package manager is expected. DevStarter Check puts those conventions into a single, actionable checklist. It is designed for students, teachers, maintainers of small libraries, and teams that want an easy onboarding check.

[Try the interactive demo](https://devstarter-check.cabledzinnia257.chatgpt.site) · [View a static terminal example](https://raw.githubusercontent.com/Marto69123/devstarter-check/main/docs/terminal.png)

![A sample project rises from 67 to 100 as its maintainer adds a README, declares a Node.js version and adds a test script.](https://raw.githubusercontent.com/Marto69123/devstarter-check/main/docs/terminal.gif)

## Quick start

With Node.js 20 or newer, run this command from the project you want to check.

```sh
npx devstarter-check .
```

For a project that runs the check regularly, install it as a development dependency. Use strict mode to make warnings fail the check.

```sh
npm install --save-dev devstarter-check
npx devstarter-check . --strict
```

Find the package on [npm](https://www.npmjs.com/package/devstarter-check), the action on [GitHub Marketplace](https://github.com/marketplace/actions/devstarter-check), and the source archives on [GitHub Releases](https://github.com/Marto69123/devstarter-check/releases).

## Example

The default text report groups checks by severity. Errors come first, followed by warnings, notes and passed checks. Each suggestion sits directly below its finding. Empty groups are omitted.

A project missing only its README might produce this excerpt.

```text
DevStarter project check

Warnings (1)
[WARN] No README found.
  Suggestion: Add setup, usage, and contribution instructions.

Passed checks (8)
[PASS] package.json contains a valid JSON object.
[PASS] Project has a package name.
...
```

New to the checker? Work through the [example walkthrough](https://github.com/Marto69123/devstarter-check/blob/main/examples/README.md): it runs the checker on a small project with an intentionally incomplete setup, explains each warning, and shows how to fix them all.

For a project with `build` and `typecheck` scripts, see [Checking a TypeScript starter](https://github.com/Marto69123/devstarter-check/blob/main/examples/README.md#checking-a-typescript-starter).

## What it checks

- Valid JSON object in package.json
- Package name, test script, and Node.js runtime declaration
- Package license declaration and license file
- Dependency lockfiles, conflicting package managers, and mismatches with a declared packageManager
- README and .gitignore
- Presence of local environment files, without reading their contents

By default, checks only the selected directory. This is a lightweight convention checker, not a vulnerability scanner, secret detector, exhaustive JSON schema validator, or guarantee that a project can build. It never installs dependencies, executes project scripts, or modifies files. It has no runtime dependencies or telemetry.

## CLI options

| Option | Description |
| --- | --- |
| `[directory]` | Project directory; default is the current directory |
| `--json` | Output a JSON report for integration |
| `--markdown` | Print a Markdown table without the project directory; cannot be combined with `--json` |
| `--score` | Include a setup readiness score in each report |
| `--guide` | Group suggestions by priority in plain text. Choose only one of guide, JSON or Markdown |
| `--workspaces` | Inspect the root and declared packages |
| `--strict` | Treat warnings as failing checks |
| `--help` | Print help |
| `--version` | Print package version |

Exit code 0 means no errors (and no warnings in strict mode). Exit code 1 means checks failed. Exit code 2 means invalid arguments or an unreadable directory.

## Decide what to fix first

For a project missing only a README, the guided view looks like this.

```text
$ npx devstarter-check . --guide --score
DevStarter next steps

Review next
- No README found.
  Add setup, usage, and contribution instructions.

Setup readiness: 89/100
```

The guide lists errors first, followed by warnings and notes. It never prompts or runs a suggested command. A score measures setup conventions only. It cannot certify security, code quality or passing tests.

The score is the rounded percentage of passes among passes, warnings and errors. Notes and ignored warnings are excluded. With no eligible checks the score is N/A (JSON `null`). The optional JSON field is `score`. Strict mode changes the exit status only.

## Check a workspace

```sh
npx devstarter-check . --workspaces --json --score
```

Declare packages in npm or Yarn's `package.json`, for example `"workspaces": ["apps/*", "packages/*", "!packages/scratch"]`. The object form with a `packages` array works too. A simple `pnpm-workspace.yaml` takes precedence when present.

```yaml
packages:
  - 'packages/*'
  - '!packages/scratch'
```

Use literal directory names or a whole-segment `*`. Exclusions apply to matching subtrees regardless of order. Recursive globs, parent paths and additional YAML settings are unsupported. Use simple ASCII names starting with a letter, digit, underscore, hyphen or @, with dots also allowed after the first character.

Reports start with the root, followed by matching folders containing a package.json in sorted path order. JSON returns an array. An empty list or no matches gives just the root. Each package is inspected independently, so a shared root lockfile can still produce a warning in a member. Any failing report yields exit 1. Missing or unsupported declarations, unreadable directories and search limit violations yield exit 2.

Discovery skips hidden directories, node_modules and directory symlinks. Limits are 64 patterns, six path segments per pattern, 4,096 discovery steps, 128 members and 1 MiB per declaration file. Only opt in for a stable directory tree.

## Use it in GitHub Actions

Add this workflow to a Node.js project as `.github/workflows/project-readiness.yml`. It checks the repository on every pull request. No registry installation or additional secrets are required.

```yaml
name: Project readiness
on: [pull_request]

permissions:
  contents: read

jobs:
  readiness:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v6
      - uses: actions/setup-node@v6
        with:
          node-version: 24
      - uses: Marto69123/devstarter-check@v0.5.0
        with:
          strict: 'true'
```

The action requires Node.js 20+ on PATH. It accepts `directory` (default `.`), `strict` (`true` or `false`, default `false`), and `format` (`text` or `json`). It exits with the same status as the CLI. For production workflows, pin third-party actions to the reviewed commit SHA.

### Write a step summary

If you have installed the CLI as a development dependency, add this step after `npm ci`:

```yaml
- name: Summarize project readiness
  run: npx --no-install devstarter-check . --markdown --strict >> "$GITHUB_STEP_SUMMARY"
```

The CLI writes the counts and a row per check, including suggestions, even when the check fails.
Redirecting the output keeps the exit code. The library exports `formatMarkdown(report)` for the same
output without writing a file.

## Configure intentional exceptions

A project may intentionally omit some conventions. In its own `package.json`, add:

```json
{
  "devstarterCheck": {
    "ignoreWarnings": ["license-file", "lockfile"]
  }
}
```

Only listed warning IDs are downgraded to informational notes; they stay visible in the report. Errors can never be ignored. Passing checks keep their status. Invalid configuration is an error.

Supported IDs: `name`, `test-script`, `node-version`, `license-field`, `lockfile`, `package-manager`, `readme`, `license-file`, `gitignore`. For example, an intentionally unpublished project might ignore a license warning, while an educational repository might allow a missing lockfile.

The [standalone JSON Schema](schema/devstarter-check.schema.json) describes just the
`devstarterCheck` object, not the entire package manifest. Editors or tooling
can apply it to that nested object for autocomplete and validation. For a local
copy, use `node_modules/devstarter-check/schema/devstarter-check.schema.json`;
or reference the schema from a larger package.json schema under
`properties.devstarterCheck`. Do not replace the schema for the entire
package.json with this schema.

Valid configuration: `{"ignoreWarnings":["readme"]}` or `{}`.
Invalid configuration: `{"ignoreWarnings":["manifest"]}` (unsupported ID),
`{"ignoreWarnings":"readme"}` (not an array), or `{"unknown":true}`.

The checker reminds you about local `.env` files by name and never opens them. See [Using .env and .env.example](https://github.com/Marto69123/devstarter-check/blob/v0.5.0/docs/env-files.md) for a safe setup.

If `packageManager` is declared, the checker verifies consistency with recognized lockfile families (npm, pnpm, Yarn, Bun). It does not validate every version constraint or modify lockfiles.

## Library API

Run `npm install devstarter-check` in your project. The package is ESM and includes TypeScript declarations.

```js
import { inspectProject, formatReport, hasFailures } from 'devstarter-check';

const report = await inspectProject('.');
console.log(formatReport(report));

if (hasFailures(report, { strict: true })) {
  process.exitCode = 1;
}
```

The report exposes a stable format version, an array of identified checks with status and optional suggestions, and status totals. Read-only inspection resolves the directory to an absolute path, which is included in JSON output; be mindful when sharing those reports publicly.

## Development

```sh
npm ci
npm test
npm run check
npm pack --dry-run
```

The tests cover the library, error handling, safe inspection, and CLI exit codes. CI is configured to run tests and check the package on Node.js 20, 22, and 24.

See [CONTRIBUTING.md](CONTRIBUTING.md) to get involved, [ROADMAP.md](ROADMAP.md) for proposed improvements and [SECURITY.md](SECURITY.md) for security reporting.

## First contributions

Try the checker on a Node.js project and [report a confusing warning](https://github.com/Marto69123/devstarter-check/issues). Include the Node.js version, the relevant check ID and what you expected. Remove personal paths and private configuration before sharing.

Interested in a first pull request? Browse the [open issues](https://github.com/Marto69123/devstarter-check/issues) and comment before starting work.

## License

MIT. See [LICENSE](LICENSE).
