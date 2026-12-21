# 0001: The Runtime Is a Service of the CLI

- **Status:** Accepted
- **Date:** 2026-12-21

## Context

The runtime (`@flowscripter/runtime`) is host-agnostic: it takes a `Logger`, an `Output` and an already parsed config, and does no I/O. The cli has to connect it to its own printing, log level and configuration, and commands, including those from command plugins, need to reach it (flowscripter/cli#497, spec and plan in `design/changes/0001-runtime-cli-service/`).

## Decision

- The link between the runtime and the cli lives in the cli (`src/runtime/`), not in `dynamic-cli-framework`. The framework stays unaware of the runtime.
- The cli creates one `Runtime` per process in `RuntimeServiceProvider`. Commands reach it with `context.getServiceById("@flowscripter/cli/runtime-service")` and never call `createRuntime` themselves.
- The cli log level (`--log-level` or its configured default) is the only log level setting. The runtime's `logLevel` is set from the `PrinterService` level when the service starts. A `logLevel` in the stored runtime config is ignored with a warning.
- The runtime config is stored in the service's scoped key-value store under the key `config`, so it uses whatever format the cli config file has.
- The `Logger` and `Output` adapters queue their writes on one promise each, because the runtime's sinks are synchronous and `PrinterService` methods are asynchronous. The `runtime-dispose` shutdown task (priority 10) disposes the runtime and waits for the queues before the framework's cleanup (0) and key-value flush (-100) tasks.

## Consequences

- Command plugins can't import `RUNTIME_SERVICE_ID` from the cli executable package, so they use the documented string. Moving the constant into `@flowscripter/plugin-api` would be a later change.
- Changing the runtime log level for one run means changing the cli log level, which also affects the cli's own messages.
- An invalid stored runtime config stops the cli at startup with "Invalid runtime config: ..." and a non-zero exit, before any command runs.
