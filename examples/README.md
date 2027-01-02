# Example walkthrough: fixing every warning

[`incomplete-project/`](./incomplete-project/) is a tiny, original Node.js
project with an intentionally incomplete setup: it has a `package.json` and
one source file, and nothing else. It is a safe place to see what
DevStarter Check reports and how to fix each warning. Nothing in it is
personal, and the checker never modifies files or runs project scripts.

## 1. Run the checker on the example

From the root of this repository (Node.js 20 or newer):

```sh
node bin/devstarter-check.js examples/incomplete-project
```

Or with the published package, from a checkout of this repository. The npm
package does not include the `examples/` directory, so
`examples/incomplete-project` has to exist locally for this command to find
it; it will not work from an arbitrary directory:

```sh
npx devstarter-check@0.2.0 examples/incomplete-project
```

The repository CLI produces the following report. Older published versions such as `0.2.0` use a different layout.

```text
DevStarter project check

Warnings (7)
[WARN] A meaningful test script is missing.
  Suggestion: Add tests and a test script so contributors can verify changes.
[WARN] No Node.js version requirement declared.
  Suggestion: Document a supported runtime in engines.node.
[WARN] No package license declared.
  Suggestion: Choose a license if you plan to distribute the project, or mark it UNLICENSED.
[WARN] No dependency lockfile found.
  Suggestion: Install dependencies with your chosen package manager and commit the lockfile when appropriate.
[WARN] No README found.
  Suggestion: Add setup, usage, and contribution instructions.
[WARN] No license file found.
  Suggestion: Include the full license text if releasing this project as open source.
[WARN] No .gitignore found.
  Suggestion: Ignore generated files and local secrets before committing.

Passed checks (2)
[PASS] package.json contains a valid JSON object.
[PASS] Project has a package name.

2 passed · 7 warnings · 0 errors · 0 notes
```

Warnings do not fail the check by themselves, so the exit code is `0`.
Add `--strict` to treat warnings as failures (exit code `1`), which is how
you would use it in CI:

```sh
node bin/devstarter-check.js examples/incomplete-project --strict
```

## 2. Fix each warning

Work on a copy so the example stays incomplete for the next reader:

```sh
cp -r examples/incomplete-project /tmp/my-project
```

| Warning | Fix |
| --- | --- |
| A meaningful test script is missing | Add a `test` script (below) and at least one test file. |
| No Node.js version requirement declared | Add `engines.node` so contributors know which runtime to use. |
| No package license declared | Add a `license` field, or `"UNLICENSED"` for a private project. |
| No dependency lockfile found | Run `npm install --package-lock-only` in the project and commit `package-lock.json`. |
| No README found | Add `README.md` with setup and usage instructions. |
| No license file found | Add a `LICENSE` file with the full text of the license you declared. |
| No .gitignore found | Add `.gitignore` covering `node_modules/` and local files such as `.env`. |

The three `package.json` fixes together look like this:

```json
{
  "name": "incomplete-project",
  "version": "0.1.0",
  "description": "A tiny example project with an intentionally incomplete setup.",
  "type": "module",
  "main": "index.js",
  "scripts": { "test": "node --test" },
  "engines": { "node": ">=20" },
  "license": "MIT"
}
```

## 3. Re-run until it passes

```sh
node bin/devstarter-check.js /tmp/my-project --strict
```

With all seven fixes applied, every check passes and strict mode exits `0`:

```text
9 passed · 0 warnings · 0 errors · 0 notes
```

That is the whole loop: run the checker, read the plain-language warning,
apply the suggested fix, and re-run. The same loop works on your own
project — just point the checker at its directory.

## Checking a TypeScript starter

From the repository root, inspect [typescript-project/](./typescript-project/)
with Node.js 20 or newer. No install step is needed.

```sh
node bin/devstarter-check.js examples/typescript-project
node bin/devstarter-check.js examples/typescript-project --strict
```

Both runs report 4 passes, 4 warnings, 0 errors and 1 note. The first
exits with `0`. Strict mode exits with `1` because of the warnings.

The manifest, package name, Node.js requirement and license field pass.
The starter defines `build` and `typecheck`, but neither counts as a
`test` script. The other warnings flag the missing lockfile, README and
`.gitignore`. The missing license file is informational because this
package is private and marked `UNLICENSED`.

To check your own project, replace `examples/typescript-project` with
the folder containing your `package.json`. The checker reads project
metadata without running `tsc` or validating `tsconfig.json`. JavaScript
projects can leave that file out. To try fixes, work on a copy of the
starter so its expected warnings stay reproducible.
