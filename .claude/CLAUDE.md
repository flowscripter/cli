# cli

- CI (`validate-bun-executable-pr` in flowscripter/.github) runs `bun ci`, `bunx oxlint index.ts src/ tests/`, `bunx oxfmt --check`, `bunx typedoc index.ts` and `bun test`, then the behave tests against the compiled binary. Also run `bunx tsc --noEmit` locally.
- Functional tests: `bun build index.ts --compile --outfile functional_tests/executable`, then in `functional_tests/` run `EXECUTABLE=$PWD/executable behave`. Each scenario runs with a temporary `HOME`. Delete the binary before committing.
- `src/cli.ts` launches the cli with `launchMultiCommandCLI` from `@flowscripter/dynamic-cli-framework`, CLI name `flowscripter`.
- The config file is YAML (`configFormat: yamlFormat`), at `~/.flowscripter.yaml`. `yaml` is a direct dependency because it is an optional peer dependency of the framework. The file name comes from the CLI name and the format's extension.
- The framework throws at startup if no non-modifier command is added with `addCommand`. `hello` is the only one, so the framework runs as a single-command CLI and `hello` is the default command. Adding a second command switches it to multi-command mode, where no arguments prints usage.
- Framework options are kept minimal: config file support and the key-value service (`keyValueServiceEnabled: true`), plus a `SyntaxHighlighterServiceProvider` so `config:dump` works. Plugin, upgrade, completion, spawn, fetch and prompter features are added by later issues.
- With the key-value service enabled, every config file write includes a `key-values` section (`commands: {}` and `services: {}` when empty). Tests that compare the written file must expect it.
- Unit tests in `tests/cli_test.ts` run `cli()` with a temporary `HOME`, a mocked `process.exit` and, where output matters, a spy on `process.stdout.write`.
