# Roadmap

DevStarter Check makes Node.js project onboarding easier through offline, read-only readiness checks and actionable suggestions.

## Shipped

- v0.4.0 adds guided next steps, optional scoring, the TypeScript starter and initial workspace support.

- v0.2.0: configurable warning exceptions, package-manager alignment, and a reusable GitHub Action.
- v0.3.0: Markdown reports, a worked example and quick-start walkthrough, and a standalone configuration JSON Schema.

Get the latest release on [npm](https://www.npmjs.com/package/devstarter-check) or use the [GitHub Action](https://github.com/marketplace/actions/devstarter-check). See [CHANGELOG.md](CHANGELOG.md) for release history.

## Proposed next improvements

The following are open proposals, not shipped features or promised release dates. Please discuss design changes in the relevant issue before implementing them.

| Proposal | Issue |
| --- | --- |
| Readable and accessible terminal reports | [#12](https://github.com/Marto69123/devstarter-check/issues/12) |
| Shared workspace conventions and broader pattern support | [#13](https://github.com/Marto69123/devstarter-check/issues/13) |
| Safe environment-file documentation | [#14](https://github.com/Marto69123/devstarter-check/issues/14) |

Other ideas include an optional check for documented setup commands and examples of JSON reports in teaching tools. Gather feedback before making new checks default.

## Help the project

- Test the checker on real Node.js projects: [#5](https://github.com/Marto69123/devstarter-check/issues/5).
- Find [beginner-friendly issues](https://github.com/Marto69123/devstarter-check/labels/good%20first%20issue) and read [CONTRIBUTING.md](CONTRIBUTING.md).
- Keep changes offline, read-only, dependency-free where practical, and covered by tests.

## Measuring impact after release

Track actual registry downloads, GitHub dependents, external contributors and merged external contributions. Collect voluntary usage feedback; do not add tracking or telemetry by default. Report numbers with their source and measurement date.
