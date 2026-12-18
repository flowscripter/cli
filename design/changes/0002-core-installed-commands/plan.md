# Plan: Core vs Installed Commands and Components

Refs flowscripter/cli#498. Spec: [spec.md](spec.md). Nick's review of the spec PR (flowscripter/cli#541) agreed all four recommended answers, and added that "compiled into the cli binary" includes what the runtime library provides. So the runtime's built-in `memory` datastore is a core component, and help shows a core components section from the start.

## Findings

Checked against `dynamic-cli-framework` 12.3.4 and `runtime` 1.3.9, and tried in a throwaway prototype:

- **The cli can't replace `help` without a framework change.** `BaseCLI.run()` always registers its own `help` commands, and the registry rejects a second one ("Command name: help duplicates the name of an existing command"). The help section helpers aren't exported either. Exporting them, the change the spec expected, isn't enough on its own.
- **A smaller change than exporting the helpers works.** `MultiCommandCliHelpSubCommand` and `MultiCommandCliHelpGlobalCommand` are already exported, and their `printGenericHelp` and `printUsageHelp` are already `protected`. If the section builder is `protected` too, and the cli can supply the help command instances, the cli calls the framework's own section builder once per origin. Ordering and grouping are then kept without copying any code.
- **Load order gives the origin.** Compiled-in commands are all registered before the framework's `PluginServiceProvider` (priority 50) loads installed plugins in its `initService()`. Service providers run in descending priority, so a provider at priority 51 sees exactly the core commands.

## Work Packages

### WP1: Let a CLI supply its own help commands (`dynamic-cli-framework`, package id `help-factory`)

- **What changes:**
  - `src/cli/BaseCLIFeatureOptions.ts`: new optional `helpCommandsFactory(commandRegistry, includeEnvVars)` returning `{ subCommand: SubCommand, globalCommand: GlobalCommand }`.
  - `src/cli/BaseCLI.ts`: the multi-command branch of `run()` gets its help commands from the factory. The default factory returns today's two classes. Single-command CLIs don't use it.
  - `src/command/MultiCommandCliHelpCommand.ts`: the private `#getGenericHelpSections` becomes `protected getGenericHelpSections`. Output is unchanged.
  - `index.ts`: export the `HelpSection` and `HelpEntry` types.
  - Nothing here knows about core or installed, and `dynamic-cli-framework-api` doesn't change.
- **Acceptance criteria covered:** none directly. It is the prerequisite for 3 to 7.
- **Commit type:** `feat: let a cli supply its own help commands` (releases a minor version).
- **Tests to add:** in `tests/cli/BaseCLI.test.ts`, supplied help commands are used for `help`, `--help`, `-h` and the help printed after a parse error, and the defaults are used when the option is absent. In `tests/command/MultiCommandCliHelpCommand.test.ts`, a subclass can override the section builder.
- **Blocked by:** none.

### WP2: Origin service and split help (`cli`, package id `origin-help`)

- **What changes:**
  - `package.json`: `@flowscripter/dynamic-cli-framework` at the version WP1 releases.
  - `src/origin/OriginServiceProvider.ts`: service ID `@flowscripter/cli/origin-service`, priority `PLUGIN_SERVICE_PRIORITY + 1`, which is below the runtime service.
    - `initService()` records the command objects in the command registry and the component objects in the runtime's `context.registry` at that moment. These are the core set, including `help`, `--version`, the framework's own commands and the `memory` datastore.
    - `getCommandOrigin(command)` and `getComponentOrigin(handle, component)` return `core` for a recorded object and `installed` for anything else. They compare object identity, never a name or anything the plugin declares (AC 2, 7). Commands and components added later, for example by a refresh in the REPL, are therefore installed. A member of a group command has its group's origin.
    - flowscripter/cli#499 uses this service for the origin column of `components`.
  - `src/help/`: subclasses of the two framework help commands that share one implementation, supplied through `helpCommandsFactory`. Both must be replaced: `help` on the command line resolves to the global command, and the sub-command prints help after a parse error. The factory also hands the command registry to the origin service.
    - Section builder: split each command list by origin, call the framework's builder for core and then for installed, and prefix each title with `Core: ` or `Installed: ` (AC 3, 5). An installed help topic called "core" shows as `Installed: Core Commands` (AC 7). Control characters in installed titles and entries are replaced with spaces, so a plugin can't print a line that looks like a core heading.
    - Components: after the commands, `Core: Components` and `Installed: Components`, one line per component with its handle and kind (`datastore` or `dataModel`). An empty section is left out (AC 4).
    - `help <command>`: the framework's output followed by one line, `Origin: core` or `Origin: installed` (AC 6). Nothing is added for an unknown command.
  - `src/cli.ts`: register the provider and pass the factory.
  - `README.md`: a "Core and Installed" section defining both terms in the spec's words, adding that components built into the runtime library are core (AC 1), with a sample of the help output.
- **Section order:** core commands, installed commands, core components, installed components.
- **Acceptance criteria covered:** 1 to 7, and the unit tests of 8.
- **Commit type:** `feat: separate core and installed commands and components in help` (releases a minor version).
- **Tests to add:**
  - `tests/origin/origin_service_provider_test.ts`: commands and components registered before the snapshot are core and later ones are installed; `memory` is core; group members follow their group; a different component registered under a core handle is installed.
  - `tests/help/help_test.ts`: no installed plugins (no installed sections); installed commands only; installed commands and components; ordering and grouping kept within each origin; an installed topic and an installed group named "core"; a topic containing a newline; the origin line for a core command, an installed command and a group member; `help`, `--help` and `-h` give the same output.
  - Functional (`functional_tests/features/help.feature`): the compiled binary's `help` shows the core sections, lists `memory` under `Core: Components`, and has no `Installed:` section.
- **Blocked by:** WP1 (`help-factory`) and flowscripter/cli#547 (runtime service), which itself follows flowscripter/cli#546 (bootstrap).

### WP3: Functional test with an installed plugin (`cli`, package id `installed-functional-test`)

- **What changes:** tests only. `functional_tests/fixtures/` gets a small prebuilt command plugin and component plugin. `functional_tests/features/help.feature` puts them in the plugin folder under a temporary `HOME`, so no network is used, and runs the compiled binary.
- **Acceptance criteria covered:** the functional test of 8, and 3, 4, 6 and 7 in the binary.
- **Commit type:** `test: check installed plugins in help` (no release).
- **Tests to add:** the installed command is under an `Installed:` section and no `Core:` section; the installed component is under `Installed: Components`; `help <installed command>` prints `Origin: installed`.
- **Blocked by:** WP2 (`origin-help`) and the plugin loading in flowscripter/cli#499. That change has no plan yet, so the split links flowscripter/cli#499 itself, or its plugin loading sub-issue if that exists by then.

The spec ordered the whole change after #499, but `components` in #499 needs the origin from this change. Splitting out WP3 removes that cycle: WP2 goes before #499 and only WP3 goes after it.

## Cross-Repo Testing

`dynamic-cli-framework` publishes no `next` channel. While WP1 is in review, WP2 can be developed in the agent worktree against a local `bun link` of the WP1 branch. The link is never committed, and the WP2 PR opens once WP1 is released, so its CI runs against the published version. WP3 needs no unreleased package.

## Cascade

1. WP1 merged: `dynamic-cli-framework` releases a minor version (12.4.0 if nothing else releases first). Bump PRs follow in its dependents `example-cli`, `example-cli-plugin` and `flowscripter-io-cli`, with no code change because the option is optional. The framework change is resolved when `example-cli` is released with it.
2. WP2 takes the new version in its own PR. Its merge releases `cli`, with the Homebrew and winget updates. `cli` has no dependents.
3. WP3 releases nothing.

## Distillation

- WP1: `README/core-commands.md` (supplying and extending the multi-command help) and the API docs of the new option.
- WP2: `README.md` (AC 1); `.claude/CLAUDE.md` (installed plugins must load at priority 50 or lower, compiled-in ones above 51); a new ADR in `design/adr/`, at the next free number, recording that origin comes from load order and object identity, and that the framework has no origin concept.
- WP3: `functional_tests/README.md` (the plugin fixtures).

## Open Questions

Not blocking. Merging this plan accepts the recommended answer.

1. **Is the WP1 framework change acceptable?** The spec's non-goals rule out framework changes, and its first open question allowed only exporting the help helpers, which turned out not to be enough. Recommended: yes. It is one optional setting and one method made `protected`, with no core or installed concept. The alternative without a framework change is a second command under another name, which leaves `help` itself unsplit and fails criteria 3 to 7.

## Risks

- **Load order is the contract.** A change that loads installed plugins before priority 51 would label them core. flowscripter/cli#499 must load both kinds of installed plugin at priority 50 or lower. WP3 catches a mistake.
- **The bootstrap needs commands.** The framework throws "No non-modifier commands added to the CLI" when a CLI adds none, and uses single-command help when it adds exactly one that isn't a group. flowscripter/cli#546 is planned with no commands of its own, so it has to settle this first. WP2 needs the multi-command mode.
