# cli

- CI (`validate-bun-executable-pr` in flowscripter/.github) runs `bun ci`, `bunx oxlint index.ts src/ tests/`, `bunx oxfmt --check`, `bunx typedoc index.ts` and `bun test`, then the behave tests against the compiled binary. Also run `bunx tsc --noEmit` locally.
- Functional tests: `bun build index.ts --compile --outfile functional_tests/executable`, then in `functional_tests/` run `EXECUTABLE=$PWD/executable behave`. Each scenario runs with a temporary `HOME`. Delete the binary before committing.
- `src/cli.ts` launches the cli with `launchMultiCommandCLI` from `@flowscripter/dynamic-cli-framework`, CLI name `flowscripter`.
- The config file is YAML (`configFormat: yamlFormat`), at `~/.flowscripter.yaml`. `yaml` is a direct dependency because it is an optional peer dependency of the framework. The file name comes from the CLI name and the format's extension.
- The framework throws at startup if no non-modifier command is added with `addCommand`. `hello` is the only one, so the framework runs as a single-command CLI and `hello` is the default command. Adding a second command switches it to multi-command mode, where no arguments prints usage.
- `config:dump` needs a `SyntaxHighlighterServiceProvider`, which the cli doesn't register, so it fails with a missing service error.
