# Changelog

## 0.5.0

- Group plain-text findings by severity, with errors and warnings first, section counts, and explicit suggestion labels (#24). JSON, Markdown, guide output and exit-code behavior are unchanged.
- Add a beginner-friendly guide to safe environment-file practices, including `.env.example` and the limits of filename-based checks (#23).

Thanks to @MichealShang and @devkappiushon for their contributions.

## 0.4.0

- Use `--guide` for prioritized suggestions and `--score` for an optional setup readiness percentage.
- Use `--workspaces` for bounded checks of declared npm, Yarn and simple pnpm layouts. Packages are checked independently.
- Added a TypeScript starter and JavaScript compatibility coverage (#16, #20).
- Clarified that checking for a test script does not execute it (#19).

## 0.3.0

- Added Markdown readiness reports via `--markdown` and `formatMarkdown(report)`, including GitHub Actions step summary guidance (#6).
- Added a beginner-friendly example project, walkthrough and regression test (#7).
- Added a standalone JSON Schema for the `devstarterCheck` configuration, included in the npm package (#8).

Thanks to @zakehowell, @sarthakshetty94 and @askarthemasss for their contributions.

## 0.2.0

- Added package-manager declaration and lockfile consistency checks.
- Added safe, visible warning exceptions through package.json configuration.
- Added a reusable GitHub composite action and a workflow integration example.
- Updated CI action versions and added package metadata linking the source repository.
- Expanded the automated test suite from 27 to 39 cases.

## 0.1.0 (initial release)

- Added the Node.js project inspection library and TypeScript declarations.
- Added the terminal checklist, JSON reporting, strict mode and documented exit codes.
- Added automated tests and a GitHub Actions CI matrix.
- Added contributor instructions, security guidance and an initial roadmap.
