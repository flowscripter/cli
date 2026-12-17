# Plan: Runtime as a CLI Service and Runtime Config

Refs flowscripter/cli#497. Spec: [spec.md](spec.md). Nick's review of the spec PR (flowscripter/cli#540) agreed all four recommended answers: the framework bootstrap is the first step of this change, the cli log level wins, the config format hold doesn't affect this change, and the runtime config is stored under the runtime service's own scope.

## Work Packages

Every change is in `cli`. All upstream packages it needs are already released: `@flowscripter/dynamic-cli-framework` 12.3.3, `@flowscripter/dynamic-cli-framework-api` 5.2.2, `@flowscripter/runtime` 1.3.9 and `@flowscripter/plugin-api` 2.2.0. Checked against their code, none of them needs a change:

- `createRuntime({ config, logger, output })` validates config atomically: `updateConfig` throws a `TypeError` naming the bad value before it changes anything, and warns once about unknown keys. Its level filter skips the host logger, and so the lazy `debug` callback, below the configured `logLevel`.
- The framework runs each `ServiceProvider.initService()` as a startup task in priority order. `--log-level` (and its configured `LOG_LEVEL`) is a modifier of the printer service (priority 80), so `PrinterService.getLevel()` is final before any lower priority service starts. Each service gets a `KeyValueService` scoped to its service ID, stored in the config file under `key-values.services.<service id>`. An error thrown from `initService()` is printed by the framework and the cli exits with `RunState.RUNTIME_ERROR`. Shutdown tasks run on normal exit (the `run()` `finally`), on SIGINT and on SIGTERM.

The work is split into two packages in `cli` so the bootstrap can be reviewed and released on its own; flowscripter/cli#498, #536 and #537 build on it too.

### WP1: Build the cli on dynamic-cli-framework (`cli`, package id `bootstrap`)

- **What changes:**
  - `package.json`: add `@flowscripter/dynamic-cli-framework` and `@flowscripter/dynamic-cli-framework-api` as dependencies.
  - New `src/cli.ts` exporting `cli()`, which calls `launchMultiCommandCLI` (same shape as `example-cli`'s `src/cli.ts`) with no commands of its own, CLI name `flowscripter` (see Open Questions), the `package.json` version, and the minimal options: `configFileSupportEnabled: true` and `keyValueServiceEnabled: true`. No plugin, upgrade, completion, spawn, fetch or prompter features: those belong to later issues.
  - `index.ts` calls `await cli()` and exports what the package exposes. Remove `src/hello.ts` and `tests/hello_test.ts`.
  - `functional_tests/features/executable.feature` and its steps: replace the "Hello" scenario with `--version` printing the version and exiting 0, and no arguments printing usage. Run each scenario with a temporary `HOME` so no user config file is read.
- **Acceptance criteria covered:** none directly. It is the prerequisite for all of 1 to 10 (spec Open Question 1).
- **Commit type:** `feat: build the cli on dynamic-cli-framework` (releases a minor version).
- **Tests to add:** `tests/cli_test.ts` covering `--version` and usage output through `launchMultiCommandCLI` with captured streams; the functional scenarios above.
- **Blocked by:** none.

### WP2: Runtime service, adapters, config and disposal (`cli`, package id `runtime-service`)

- **What changes:**
  - `package.json`: add `@flowscripter/runtime` and `@flowscripter/plugin-api` as dependencies.
  - `src/runtime/RuntimeServiceProvider.ts`: a `ServiceProvider` with `serviceId` `RUNTIME_SERVICE_ID = "@flowscripter/cli/runtime-service"` (exported from `index.ts`) and a priority below the printer (80) and key-value (89) services and above the plugin service (50), for example 60.
    - `getServiceInfo()` creates the one `Runtime` with `createRuntime({ logger, output })` and returns it as `service`, so every `context.getServiceById(RUNTIME_SERVICE_ID)` returns the same instance (AC 1). The adapters it passes are bound to the `PrinterService` in `initService()`. Nothing can log through them before then, because no component is registered yet.
    - `initService(context)`: binds the adapters to the `PrinterService`. Reads the scoped `KeyValueService` key `config` if it exists (file path `key-values.services."@flowscripter/cli/runtime-service".config`, AC 6). If the stored value has a `logLevel`, the provider drops it and warns once that it is ignored in favour of `--log-level`. Then it calls `runtime.updateConfig({ ...stored, logLevel })`, with `logLevel` mapped from `PrinterService.getLevel()` (`DEBUG` to `debug` and so on, AC 5). A `TypeError` from `updateConfig` is rethrown as an error whose message starts "Invalid runtime config:" and keeps the runtime's message naming the value, so the framework prints it and exits non-zero (AC 7). Finally it registers a `ShutdownTask` (id `runtime-dispose`, priority above the key-value flush) that awaits `runtime.dispose()` (AC 8).
  - `src/runtime/PrinterLogger.ts`: the `Logger` adapter. `debug`, `info`, `warn` and `error` call the matching `PrinterService` method (AC 2). A lazy `debug` message is resolved only if `PrinterService.getLevel()` is `DEBUG` (AC 5). `fields` are appended as ` key=<JSON value>` pairs. An `error` `cause` is rendered with `Bun.inspect` (circular-safe, prints an `Error`'s name, message and stack, never `{}`) and a failure of the renderer falls back to `String(cause)` (AC 4).
  - `src/runtime/PrinterOutput.ts`: the `Output` adapter. A string goes to `PrinterService.print()` as is. Any other `StructuredValue` is printed as `JSON.stringify(value, null, 2)` (AC 3). Because `Output.write` and `Logger` methods are synchronous and `PrinterService` methods return promises, each adapter chains its writes on one promise so messages keep their order, and catches rejections so none goes unhandled. The `ShutdownTask` awaits the pending chain before `dispose()` returns.
  - `src/cli.ts`: register `new RuntimeServiceProvider(...)`.
  - `README.md`: a "Runtime Service" section (AC 10): the service ID, a command example using `context.getServiceById(RUNTIME_SERVICE_ID) as Runtime`, that commands must not call `createRuntime` themselves, the config file location and the `key-values.services` path with an example, and that `--log-level` controls the runtime log level.
- **Acceptance criteria covered:** 1, 2, 3, 4, 5, 6, 7, 8, 9, 10.
- **Commit type:** `feat: provide the runtime as a cli service` (releases a minor version).
- **Tests to add (AC 9):**
  - `tests/runtime/printer_logger_test.ts`: each level maps to the matching `PrinterService` method; fields are printed; an `Error` cause, a circular `Error` cause and a non-`Error` cause print without throwing and without `{}`; a lazy debug callback is not invoked at `INFO` or `WARN` and is at `DEBUG`.
  - `tests/runtime/printer_output_test.ts`: a string printed as is; an object, array, number, boolean and `null` printed in the pinned JSON format; ordering of several writes.
  - `tests/runtime/runtime_service_provider_test.ts`: two lookups return the same instance; the stored config reaches `getComponentConfig(handle)` for a registered component; a stored `logLevel` is ignored with one warning; the printer level sets the runtime level; an invalid config (`components` not an object, or a non-finite number inside it) throws with the value named and leaves no partial config; the shutdown task disposes registered components.
  - Functional (`functional_tests/features/runtime.feature`), each run with a temporary `HOME` holding the config file: an unknown runtime config key gives the runtime's warning on stderr at the default level and none with `--log-level=error`; a stored `logLevel` gives the "ignored" warning on stderr; an invalid config prints "Invalid runtime config" naming the value and exits non-zero. Runtime output on stdout is covered by the unit tests only (see Open Questions).
- **Blocked by:** WP1 (`bootstrap`).

## Cross-Repo Testing

None needed. Every upstream package this change uses is already released at the version listed above, and the plan needs no upstream change. If WP2 finds a gap in `runtime`, `plugin-api` or the framework after all, the plan is revised (`/revise plan`) to add an upstream package first, tested from `cli` through a local `bun link` override in the agent's worktree. None of these repos publishes a `next` channel.

## Cascade

`cli` has no dependents in the repo graph, so it is the end product and no bump PRs follow.

1. WP1 merged: `release-bun-executable` releases `cli` 1.3.0 (binaries, Homebrew tap formula and the winget manifest through the existing release process).
2. WP2 merged: `cli` 1.4.0 the same way. The change is complete when that release is tagged and the Homebrew and winget updates for it are out.

## Distillation

- WP1: `README.md` Development section (functional test run with `EXECUTABLE`), and a new `.claude/CLAUDE.md` for `cli` with the CI checks, how to run the functional tests locally, and that the cli is built with `launchMultiCommandCLI` and minimal framework options.
- WP2: `README.md` "Runtime Service" section (AC 10); `.claude/CLAUDE.md` notes on the runtime service, its priority and the adapter ordering rule; a new ADR `design/adr/0001-runtime-service-in-cli.md` recording that the runtime's link to the cli lives in the cli (not in the framework), one runtime per process reached by service ID, and that the cli log level is the only log level setting.

## Open Questions

Non-blocking; each has a recommended answer that merging this plan accepts.

1. **CLI name.** The framework names the config file `~/.<name>.<ext>` and uses the name in help. With no name it falls back to the executable's basename, `cli`, giving `~/.cli.json`. Recommended: name it `flowscripter` (config file `~/.flowscripter.json` in the framework's default JSON format until the config format ticket decides otherwise), matching the `flowscripter repl` usage in flowscripter/cli#536. The release keeps the executable name `cli`.
2. **Functional test of runtime output on stdout (AC 9).** The cli has no command that writes runtime output yet, so the compiled binary can't show it without a test-only command. Recommended: cover output on stdout with unit tests over a real `PrinterService` and captured streams, and check it in the binary in the first command that writes runtime output (flowscripter/cli#536 or #537). The alternative is a hidden diagnostic command shipped in the binary.

## Risks

- **Asynchronous printing.** `PrinterService` writes asynchronously while `Logger` and `Output` are synchronous. Without the per-adapter promise chain, messages could interleave or a rejection could go unhandled, and output still pending at exit could be lost. The tests for ordering and the shutdown task awaiting the chain cover this.
- **Service ID for command plugins.** Command plugins can't import the constant from the `cli` executable package, so they use the documented string. Moving the constant into `@flowscripter/plugin-api` is out of scope here (spec non-goal), and would be a later change if plugins need it.
