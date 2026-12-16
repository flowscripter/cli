# Runtime as a CLI Service and Runtime Config

Refs flowscripter/cli#497

## Problem

The cli doesn't use the runtime yet. Commands, including those from command plugins, need one runtime instance they can reach through the cli context. They shouldn't create their own runtime. The runtime is host-agnostic: it takes a `Logger`, an `Output` and an already parsed config through `createRuntime` and `updateConfig`, and does no I/O itself. So the cli has to supply all three: its `PrinterService` adapted to `Logger` and `Output`, and the runtime config read from the cli's own configuration.

## Acceptance Criteria

1. The cli registers a runtime service through a `ServiceProvider` with a documented service ID. A command looks it up with `context.getServiceById(<id>)` and gets the one `Runtime` instance for the process. Every lookup in the same process returns the same instance.
2. Runtime log messages are written through the cli's `PrinterService` at the matching level (`debug`, `info`, `warn`, `error`), so they go where the cli's own log messages go and follow its colour and TTY handling.
3. Runtime output is written through the `PrinterService` to stdout. A string is printed as is. A structured value is printed as JSON, and a test pins the exact format.
4. Log `fields` appear in the printed message, and an `error` `cause` (including an `Error` with circular references) is printed without throwing and without printing `{}`, as the `Logger` contract in `@flowscripter/plugin-api` requires.
5. One log level setting controls both the cli and the runtime. With the cli's `--log-level` (or its configured level) set to `warn`, runtime `debug` and `info` messages are not printed, and a lazy `debug` message callback is not invoked. (proposed)
6. The runtime config (`logLevel` and per-component `components`) is read from the cli's existing configuration, stored under the runtime service's own key, and passed to the runtime through its API. A component gets its config back with `getComponentConfig(handle)`.
7. If the stored runtime config is invalid, the cli prints an error that names the invalid value and exits with a non-zero code. It doesn't start with a partial config. Unknown keys get one warning, as the runtime already does. (proposed)
8. When the cli exits, normally or after Ctrl-C, it calls `dispose()` on the runtime, so registered components are disposed before the process ends. (proposed)
9. Unit tests cover the `Logger` and `Output` adapters, the service lookup, reading the config and an invalid config. A functional test runs the compiled binary with a stored runtime config and checks that runtime log and output messages appear on the right stream at the configured level. (proposed)
10. The README describes the runtime service ID, how a command uses it, and where the runtime config is stored. (proposed)

## Non-Goals

- Choosing or changing the config file format. The runtime config is stored wherever and in whatever format the cli's configuration already uses. The format work stays on hold, as this issue says.
- Commands for editing the runtime config. Changing it means editing the cli's config file.
- Showing runtime progress events as progress bars, or recording metric events. Metrics belong to the usage data service (flowscripter/cli#503).
- Loading, registering or refreshing component plugins (flowscripter/cli#498, #499 and #539).
- Changes to the `Logger`, `Output` or `RuntimeContext` interfaces in `@flowscripter/plugin-api`, or to the runtime's API.
- The repl and script services (flowscripter/cli#536 and #537). They will use this service, but are specced separately.

## Affected Repos

- `cli` (home): the runtime service provider, the `Logger` and `Output` adapters over `PrinterService`, reading the runtime config, and disposal on exit. This is where all the changes are. The current repo graph shows `cli` with no dependencies yet. This change adds `@flowscripter/runtime` and `@flowscripter/plugin-api`, and `dynamic-cli-framework` with `dynamic-cli-framework-api` if they aren't there already (see Open Questions).
- `runtime`: consumed only. `createRuntime({ config, logger, output })`, `updateConfig` and `dispose` already do what this change needs. It changes only if the plan finds a gap.
- `plugin-api`: consumed only, for the `Logger`, `Output`, `LogLevel` and `StructuredValue` types. It is already a dependency of `runtime`.
- `dynamic-cli-framework` and `dynamic-cli-framework-api`: consumed only, for `ServiceProvider`, `PrinterService`, `KeyValueService`, `ShutdownService` and the `--log-level` modifier. No framework change is expected. Gap analysis decision: the runtime's link to the cli belongs in the cli, not in the framework.

## Open Questions

1. **The cli isn't built on `dynamic-cli-framework` yet** (`main` is still the template's `hello`). Is moving it onto the framework part of this change, or a separate ticket that comes first? Recommended: the plan for this change makes it the first step, as a minimal bootstrap with the framework's core services and nothing else. This is the first cli change that needs the framework, and flowscripter/cli#498, #536 and #537 build on it.
2. **Which setting wins when the cli log level and the runtime config's `logLevel` disagree?** Recommended: the cli's level wins (criterion 5). The cli sets the runtime's `logLevel` from the `PrinterService` level when it starts the runtime. A `logLevel` in the stored runtime config is ignored with a warning, so users have one setting to change. The alternative is to drop `logLevel` from the stored runtime config altogether.
3. **Is the config format hold still in effect?** TOML and YAML support have since landed in `dynamic-cli-framework`. Recommended: it doesn't matter for this change, because the cli reads the runtime config through `KeyValueService`, which doesn't depend on the format. Any decision on the format, and the "YAML configuration file" requirement in `flowscripter/docs` `design/requirements.md`, stays a separate ticket.
4. **Where in the config is the runtime config stored?** Recommended: under the runtime service's scope (`services.<runtime-service-id>.config`), the same way other framework services store their state. This keeps `logLevel` and `components` together and stops them clashing with the cli's own keys.
