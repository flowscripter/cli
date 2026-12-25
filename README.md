# cli

[![version](https://raw.githubusercontent.com/flowscripter/cli/badges/version.svg)](https://github.com/flowscripter/cli/releases)
[![build](https://github.com/flowscripter/cli/actions/workflows/release-bun-executable.yml/badge.svg?branch=main)](https://github.com/flowscripter/cli/actions/workflows/release-bun-executable.yml?query=branch%3Amain+is%3Asuccess)
[![coverage](https://raw.githubusercontent.com/flowscripter/cli/badges/coverage.svg)](https://github.com/flowscripter/cli/blob/badges/coverage.md)
[![license](https://raw.githubusercontent.com/flowscripter/cli/badges/license.svg)](https://github.com/flowscripter/cli/blob/main/LICENSE)

> Flowscripter command line interface

Work in progress.

## Binary Executable Usage

**NOTE**: The binaries are 10's of megabytes in size as the entire Bun runtime
is included.

#### MacOS

Via [Homebrew](https://brew.sh/):

`brew install flowscripter/tap/fs-cli`

#### Linux

In a terminal:

`curl -fsSL https://raw.githubusercontent.com/flowscripter/cli/main/script/install.sh | sh`

#### Windows

Via [Winget](https://github.com/microsoft/winget-cli):

`winget install Flowscripter.fs-cli`

Windows arm64 and x64 builds are supported.

#### Manual Install

You can download and extract the binary zip files from the
[releases](https://github.com/flowscripter/cli/releases)
page.

## Upgrading

Run `fs-cli upgrade` to install the latest version with the method the
cli was installed with (Homebrew, the Linux install script, winget or a release
download). Use `--install-method` to choose the method.

When run in a terminal, the cli also offers to turn on automatic upgrades on
startup. With them on, it installs a newer version when one is available and
then restarts into it. Under winget, which can't replace the running
executable, it asks you to restart instead.

After an upgrade the cli prints the old and new versions, followed by links to
the new version's release notes, the commit log between the two versions and
the bug report form, each after a blank line:

```
flowscripter upgraded (1.3.0 -> 1.4.0)

What's new: https://github.com/flowscripter/cli/releases/tag/v1.4.0

Commit log: https://github.com/flowscripter/cli/compare/v1.3.0...v1.4.0

Report a bug: https://github.com/flowscripter/cli/issues/new?template=bug.yml
```

In a terminal that supports hyperlinks the URLs are clickable. `--no-hyperlinks`
prints them as plain text, as does output that isn't a terminal unless
`FORCE_HYPERLINK=1` is set.

When an upgrade skips versions, the commit log link covers all of them. Nothing
extra is printed when the cli is already up to date or the upgrade fails.

## Configuration

The configuration file is YAML and is named `.flowscripter.yaml` in your home
directory (`$HOME`, or `%USERPROFILE%` on Windows if `HOME` isn't set). Use
`--config <path>` to read a different file.

Only YAML is read. A `.flowscripter.json` or `.flowscripter.toml` file is
ignored.

Default values for options are set under `defaults`:

```yaml
# Only show errors
defaults:
  log-level: ERROR
```

The `config:get`, `config:set` and `config:unset` commands list and change these
defaults. Comments in the file are kept when a command changes it.

Commands also store their own values in the file, under `key-values`. Leave
this section to the commands that write it. `config:dump` prints the whole
configuration, including these values.

## Runtime Service

The cli provides one [runtime](https://github.com/flowscripter/runtime) for the
process as a service with the ID `@flowscripter/cli/runtime-service`
(`RUNTIME_SERVICE_ID`). A command gets it from its context:

```typescript
import type { Context, SubCommand } from "@flowscripter/dynamic-cli-framework";
import type { Runtime } from "@flowscripter/runtime";

const RUNTIME_SERVICE_ID = "@flowscripter/cli/runtime-service";

const command: SubCommand = {
  name: "example",
  description: "Use the runtime",
  options: [],
  positionals: [],
  execute: async (context: Context) => {
    const runtime = context.getServiceById(RUNTIME_SERVICE_ID) as Runtime;
    runtime.output.write({ result: 42 });
  },
};
```

Commands must use this runtime and not call `createRuntime` themselves.

Runtime log messages are printed to stderr with the cli's own messages, and
runtime output is printed to stdout: a string as is, any other value as JSON
indented by two spaces. The cli log level (`--log-level`, or `log-level` under
`defaults`) is also the runtime log level.

The runtime config is stored in the configuration file under
`key-values.services."@flowscripter/cli/runtime-service".config`. Per-component
config goes under `components`, keyed by component handle:

```yaml
key-values:
  services:
    "@flowscripter/cli/runtime-service":
      config:
        components:
          my-datastore:
            path: /data
```

A `logLevel` in this config is ignored with a warning: use `--log-level`
instead. Unknown keys get a warning. If the config is invalid, the cli prints
`Invalid runtime config:` with the invalid value and exits with a non-zero
code. When the cli exits, the runtime disposes its registered components.

## Component Plugins

At startup the cli loads the component plugins installed in
`~/.flowscripter/plugins/node_modules`: npm packages whose `package.json` has a
`flowscripter-plugin` section declaring `FLOWSCRIPTER_DATASTORE` or
`FLOWSCRIPTER_DATA_MODEL` extensions. Each component is registered with the
runtime under its plugin's package name, or `<package>#datastore` and
`<package>#dataModel` when the plugin provides both, and gets its config from
`components` above. A component that fails to load is skipped with an error
message, and the others still load.

Commands reach the component plugin manager with the service ID
`@flowscripter/cli/component-plugin-service` (`COMPONENT_PLUGIN_SERVICE_ID`).
Its `list()` returns each discovered component with its handle, kind and
status.

## Development

Install dependencies:

`bun install`

Test:

`bun test`

Run:

`bun run index.ts`

Compile binary:

`bun build index.ts --compile --outfile /tmp/fs-cli`

Format:

`bun fmt`

Format check:

`bun fmt --check`

Lint (warnings fail the check):

`bun lint --max-warnings=0 index.ts src/ tests/`

Formatting and linting use Bun's built-in `bun fmt` and `bun lint` with their default style and rules. Lint warnings fail the check, as they do in CI.

Run the functional tests against a compiled binary: see
[functional_tests](functional_tests/README.md).

## Documentation

### Overview

Sample mermaid diagram to test rendering in markdown:

```mermaid
classDiagram
    Foo <|-- Bar
```

## Design Records

- [Architecture decision records](design/adr/) for decisions specific to this repo
- [Change specs and plans](design/changes/) from the agentic development workflow

## License

MIT © Flowscripter
