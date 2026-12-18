# Plan: Unified Plugin Install, List and Components Command

Refs flowscripter/cli#499. Spec: [spec.md](spec.md).

Nick's review of the spec PR (flowscripter/cli#542) changed three things, and this plan follows the review where it differs from the merged spec text:

- **Open Questions 1 and 3:** agreed as recommended.
- **Open Question 4:** the command is `component:list`, a `component` group with a `list` member, to match `plugin:list`. Where the spec says `components`, read `component:list`.
- **Mixed packages:** not excluded. Nick may revert decision 3 on flowscripter/dynamic-plugin-framework#133, so kind detection and refresh handle a package that declares both command and component extension points.
- **Open Question 2 (`memory`):** Nick asked why the runtime always registers it (see Findings). The flowscripter/cli#498 plan settled that what the runtime library provides is core, so `memory` is listed as core.

## Findings

Checked against `dynamic-cli-framework` 12.3.5, `dynamic-cli-framework-api` 5.2.x, `dynamic-plugin-framework` 2.4.0, `runtime` 1.3.9 and `plugin-api` 2.2.1:

- **The cli can't replace the framework's `plugin` group today.** With `pluginServiceEnabled`, `BaseCLI.run()` builds its own `PluginServiceProvider`, whose `getServiceInfo()` always returns `[new PluginGroupCommand()]`. The command registry rejects a second `plugin` command. The cli can't build the provider itself either: its constructor takes the framework's internal `DefaultCommandRegistry` and `DefaultServiceProviderRegistry`. So the framework needs a change, as in the #498 (`help-factory`) and #501 (`upgrade-message`) plans: an optional factory for the plugin commands.
- **The framework can't refresh command plugins after start.** `PluginServiceProvider.initService()` registers the two command extension points, then instantiates every extension once. `dynamic-plugin-framework` 2.4.0 has `PluginManager.refresh()` (add-only: a handle seen before is skipped), and `dynamic-cli-framework` already depends on `^2.4.0`, but nothing calls it, and the `PluginService` interface in `dynamic-cli-framework-api` has no refresh method. Only the provider holds the command registry, so the refresh that registers new commands has to live in the framework and be reachable through `PluginService`.
- **Kind detection needs no new data.** `listInstalled()` and `search()` both return `VersionedPluginDescriptor.extensionPoints`, read from the `flowscripter-plugin` field (`PACKAGE_JSON_NAMESPACE`) for installed plugins and from the registry metadata for search. Command plugins declare the framework's command or service provider factory extension points; component plugins declare `FLOWSCRIPTER_DATASTORE` or `FLOWSCRIPTER_DATA_MODEL` from `plugin-api`.
- **Listing components.** `runtime.context.registry.getAllDatastores()` and `getAllDataModels()` return every registered handle with its component, including `memory`, so handle and kind come from the runtime as it is. `componentName` and `componentVersion` are extension data, which only the component plugin manager sees: the `list()` proposed on flowscripter/runtime#11 returns them per handle.
- **Why `memory` is always there.** `createRuntime()` registers it (flowscripter/runtime#21) as one of the runtime's in-memory defaults, so a runtime has a datastore and the session has somewhere to go with no plugin installed. There is no option to leave it out. Making it optional is a runtime change, outside this ticket (see Open Questions 2).
- **No REPL exists yet.** The cli REPL is flowscripter/cli#536, which waits on flowscripter/dynamic-cli-framework#244. Criterion 3 and the REPL half of criterion 4 can only be built and tested once it exists, so they are a separate package at the end.

## Work Packages

### WP1: `refresh()` on the plugin service interface (`dynamic-cli-framework-api`, package id `plugin-service-refresh-api`)

- **What changes:** `src/service/core/PluginService.ts`: new method `refresh(): Promise<void>`, documented as: rescan the install folder (add-only), register the command and service provider extensions of newly installed plugins, and leave already registered ones alone; it throws one error naming each plugin whose new extensions failed to import or register, after registering the others. Nothing about components.
- **Acceptance criteria covered:** none directly. Prerequisite for 2 and 11.
- **Commit type:** `feat: add refresh to the plugin service` (releases a minor version). Only the framework implements `PluginService`.
- **Tests to add:** none beyond the typecheck (an interface only).
- **Blocked by:** none.

### WP2: Plugin refresh and replaceable plugin commands (`dynamic-cli-framework`, package id `plugin-refresh`)

- **What changes:**
  - `package.json`: `@flowscripter/dynamic-cli-framework-api` at the version WP1 releases.
  - `src/service/plugin/PluginServiceProvider.ts`: move the instantiate loop in `initService()` into a private method that instantiates only extension handles it hasn't seen, keeping a set of handles done. `initService()` calls it once. `refresh()` calls `pluginManager.refresh()` and then the same method, so a second refresh adds nothing and gives no duplicate error (AC 2). A failure to instantiate one extension is collected, the rest still register, and one error naming the failed plugins is thrown at the end (AC 11).
  - `src/service/plugin/DefaultPluginService.ts`: `refresh()` delegates to the provider's method (passed in as a callback when the provider builds the service).
  - `src/cli/BaseCLIFeatureOptions.ts`: new optional `pluginCommandsFactory(): ReadonlyArray<Command>`. `BaseCLI.run()` passes it to `PluginServiceProvider`, and `getServiceInfo()` returns its commands in place of `[new PluginGroupCommand()]`. The default is today's group, so output is unchanged for every existing cli.
  - `index.ts`: export `PluginGroupCommand`, `PluginAddSubCommand`, `PluginListSubCommand`, `PluginSearchSubCommand`, `PluginUpgradeSubCommand` and `PluginRemoveSubCommand`, so a cli can reuse or extend them.
  - The framework's own `plugin add` doesn't call `refresh()` in this package. Whether it does in the framework's REPL is flowscripter/dynamic-cli-framework#303 (see Open Questions 1).
- **Acceptance criteria covered:** the framework side of 2 and 11; unit tests of 12 for the refresh.
- **Commit type:** `feat: plugin refresh and replaceable plugin commands` (releases a minor version).
- **Tests to add:**
  - `tests/service/plugin/PluginServiceProvider.test.ts`: a plugin added to the folder after `initService()` gets its commands registered by `refresh()`; a second `refresh()` registers nothing and throws nothing; a service provider extension added later is registered; a plugin that fails to import is named in the thrown error and the other new plugin is still registered.
  - `tests/cli/BaseCLI.test.ts`: `pluginCommandsFactory` commands replace the default group; the default group is used without the option.
- **Blocked by:** WP1 (`plugin-service-refresh-api`).

### WP3: Load installed component plugins (`cli`, package id `component-plugins`)

- **What changes:**
  - `package.json`: `@flowscripter/runtime` at the version that releases flowscripter/runtime#11.
  - `src/component/ComponentPluginServiceProvider.ts`: service ID `@flowscripter/cli/component-plugin-service`, priority `PLUGIN_SERVICE_PRIORITY - 1` (49). It runs after the runtime service (60) and after the origin snapshot of flowscripter/cli#498 (51), so installed components are labelled installed.
    - `initService()` gets the runtime from `RUNTIME_SERVICE_ID` and creates the runtime's component plugin manager from flowscripter/runtime#11 (`createNpmComponentPluginManager`, Bun-only subpath) over the cli's plugin install folder, the same `nodeModulesPath` the framework's plugin service uses, then calls `load()`.
    - The service is the manager, so `plugin add` (WP4) and `component:list` (WP5) reach it by service ID.
  - `src/cli.ts`: register the provider.
- **Acceptance criteria covered:** the loading half of 2 and 8: a component plugin in the install folder is registered with the runtime at startup.
- **Commit type:** `feat: load installed component plugins` (releases a minor version).
- **Tests to add:** `tests/component/component_plugin_service_provider_test.ts`: a component plugin in a temporary install folder is registered with the runtime under its handle and kind; an empty folder registers nothing; a component that fails to create is skipped and the others load; a package with both a command and a component extension has its component registered here and its command by the framework.
- **Blocked by:** flowscripter/runtime#11 (component plugin manager) and flowscripter/cli#547 (runtime service).

### WP4: Unified `plugin` group (`cli`, package id `plugin-commands`)

- **What changes:**
  - `package.json`: `@flowscripter/dynamic-cli-framework` at the version WP2 releases; `@flowscripter/runtime` at the version that releases flowscripter/runtime#47. Turn on `pluginServiceEnabled` in `src/cli.ts` (with the folder and namespace set by flowscripter/cli#539) and pass `pluginCommandsFactory`.
  - `src/plugin/kind.ts`: `pluginKinds(extensionPoints)` returns the set of kinds, `command` for the framework's command or service provider factory points and `component` for `FLOWSCRIPTER_DATASTORE` or `FLOWSCRIPTER_DATA_MODEL`. A package declaring both gets both, shown as `command, component`. A package declaring neither shows `unknown`.
  - `src/plugin/`: the cli's `plugin` group, built from the framework's exported sub-commands:
    - `add`: the framework's add (search, availability check, install into the shared folder, AC 1), then `pluginService.refresh()` for command plugins and the component plugin manager's `refresh()` for component plugins, for both kinds every time (AC 2). If either refresh reports the new plugin, the command throws an error naming it, so the framework prints it and exits non-zero; the plugin stays installed and everything already registered keeps working (AC 11). A one-shot run refreshes too (Open Question 3).
    - `upgrade` and `remove`: the framework's commands unchanged, no refresh (AC 4). The REPL warning is WP6.
    - `list`: one line per installed plugin, `<pluginId>  <version>  <kind>`, plus ` (incompatible)` when the flowscripter/cli#539 compatibility check fails for it (AC 5, 6). Nothing installed prints `No plugins installed.`
    - `search <query>`: the framework's search output with the kind added in the same form as `list` (AC 7).
  - `README.md`: a "Plugins" section: `plugin add|list|search|upgrade|remove` for both kinds, the kind column, the incompatible mark, and that upgrade and remove take effect on the next run (AC 13).
- **Acceptance criteria covered:** 1, 2, 4 (one-shot), 5, 6, 7, 11, the unit tests and functional test of 12 for these, and 13 for `plugin`.
- **Commit type:** `feat: one plugin command for command and component plugins` (releases a minor version).
- **Tests to add:**
  - `tests/plugin/kind_test.ts`: command, component, both, neither.
  - `tests/plugin/plugin_commands_test.ts`, with a stub plugin service and component manager: add refreshes both managers once; a second add of another plugin registers no duplicate; a failed refresh throws naming the plugin and exits non-zero; list output with no plugins, both kinds, a mixed package and an incompatible plugin; search shows the kind; upgrade and remove don't refresh.
  - Functional (`functional_tests/features/plugins.feature`): a stub npm registry started by the behave steps (Python `http.server` serving the search endpoint, the packument and a tarball of the fixture), set as the plugin registry through the `remotes-config` key in the config file under a temporary `HOME`. `plugin add` of the fixture component plugin exits 0; the next run's `plugin list` shows it with kind `component`. The fixture plugins are shared with flowscripter/cli#498 WP3 in `functional_tests/fixtures/`.
- **Blocked by:** WP2 (`plugin-refresh`), WP3 (`component-plugins`), flowscripter/cli#539 (shared folder, namespace and compatibility check) and flowscripter/runtime#47 (refresh on the component plugin manager).

### WP5: `component:list` (`cli`, package id `component-list`)

- **What changes:**
  - `src/component/`: a `component` group command with a `list` member. One line per registered component, from `runtime.context.registry` (datastores, then data models, each in registration order): `<handle>  <kind>  <componentName> <componentVersion>  <origin>`. Name and version come from the component plugin manager's `list()` where the plugin sets them, `-` otherwise (AC 8). The origin is `core` or `installed` from the origin service of flowscripter/cli#498 (`getComponentOrigin`), so `memory` is `core` (AC 9). With no components it prints `No components registered.` Incompatible plugins' components are not listed because flowscripter/runtime#47 leaves their handles out and they are never registered (AC 10).
  - `src/cli.ts`: add the command.
  - `README.md`: the `component:list` command and a sample of its output (AC 13).
- **Acceptance criteria covered:** 8, 9, 10, the unit tests and functional test of 12 for `component:list`, and 13 for `component:list`.
- **Commit type:** `feat: component:list command` (releases a minor version).
- **Tests to add:**
  - `tests/component/component_list_test.ts`: `memory` alone as core; an installed datastore and data model with name and version; one without extension data shows `-`; a component from an incompatible plugin isn't listed; the empty output with a runtime that has none.
  - Functional (in `plugins.feature`): after the WP4 `plugin add`, the next run's `component:list` shows `memory` as core and the fixture component as installed.
- **Blocked by:** WP3 (`component-plugins`), WP4 (`plugin-commands`, for the functional test fixtures and registry stub) and flowscripter/cli#498 package `origin-help` (origin service).

### WP6: Plugins in the REPL (`cli`, package id `repl-plugins`)

- **What changes:** in `src/plugin/`, `upgrade` and `remove` print a warning after a successful change, `Restart the REPL to apply this change.`, when they run inside the REPL, using the session signal the REPL service of flowscripter/cli#536 provides (AC 4). `add` needs no change: its refresh registers the new commands and components in the same process, so they can be used straight away (AC 3). `README.md`: when a restart is needed in the REPL (AC 13).
- **Acceptance criteria covered:** 3, 4 (REPL), the REPL unit tests of 12, and 13 for the REPL.
- **Commit type:** `feat: plugins in the REPL` (releases a minor version).
- **Tests to add:** `tests/plugin/repl_plugins_test.ts`: in a REPL session, a command and a component from a plugin added in the same session are usable; upgrade and remove print the restart warning; outside the REPL they don't.
- **Blocked by:** WP4 (`plugin-commands`), WP5 (`component-list`) and flowscripter/cli#536 (REPL service).

## Ordering with Other Changes

- flowscripter/cli#498: its `origin-help` package goes before this change and its `installed-functional-test` package after it. That package waits on plugin loading here, which is WP3 (`component-plugins`) for components and WP4 (`plugin-commands`, which turns the plugin service on) for commands, so the split links it to WP4.
- Every package here loads installed plugins at priority 50 or lower (the framework's plugin service at 50, WP3 at 49), as the #498 plan requires, so the origin snapshot at 51 sees only core commands and components.
- flowscripter/cli#539 points "both plugin managers" at one folder. The cli's component plugin manager is created by WP3, so the split adds a blocked-by link from flowscripter/cli#539 to WP3 (see Open Questions 3).
- flowscripter/cli#501 (upgrade links) changes `src/cli.ts` and adds another framework option. The framework packages of all three plans are independent and release in any order; each cli package takes the framework version current when it opens and rebases on the others.

## Cross-Repo Testing

`dynamic-cli-framework-api` and `dynamic-cli-framework` publish no `next` channel (as in the #498 and #501 plans). While WP1 is in review, WP2 is developed in the agent worktree against a local `bun link` of the WP1 branch, and WP4 the same way against WP2. The link is never committed, and each downstream PR opens once its upstream is released, so CI runs against published versions. WP3 and WP4 wait for the runtime releases of flowscripter/runtime#11 and #47 the same way: develop against a local link if needed, open the PR after the release.

## Cascade

1. WP1 merged: `dynamic-cli-framework-api` releases a minor version. Bump PRs follow in its dependents `dynamic-cli-framework` (taken by WP2), `example-cli`, `example-cli-plugin`, `flowscripter-io-cli` and `plugin-api`, with no code change, since only the framework implements `PluginService`.
2. WP2 merged: `dynamic-cli-framework` releases a minor version. Bump PRs follow in `example-cli`, `example-cli-plugin` and `flowscripter-io-cli`, with no code change because the option is optional. The framework change is resolved when `example-cli` is released with it. `cli` takes it in WP4.
3. WP3, WP4, WP5 and WP6 each release `cli` with the Homebrew and winget updates. `cli` has no dependents.

## Distillation

- WP1: API docs of `PluginService.refresh()`.
- WP2: `README/core-service-providers.md` (plugin section: `refresh()`, `pluginCommandsFactory` and the exported plugin sub-commands) and the API docs.
- WP3: `.claude/CLAUDE.md` (component plugins load at priority 49 through the runtime's manager over the shared folder; installed plugins must load at 50 or lower).
- WP4: `README.md` "Plugins" section (AC 13); `.claude/CLAUDE.md` (the cli owns the `plugin` group, `add` refreshes both managers, how the functional test stubs the registry); a new ADR in `design/adr/`, at the next free number, recording that one cli `plugin` group serves both managers, that refresh is add-only after `add` in every mode, and that kind comes from declared extension points.
- WP5: `README.md` (`component:list`).
- WP6: `README.md` (restart in the REPL).

## Open Questions

Not blocking. Merging this plan accepts the recommended answers.

1. **Overlap with flowscripter/dynamic-cli-framework#303.** WP2 gives the framework the refresh that #303's option B describes, without the REPL session flag. Recommended: WP2 goes ahead as planned, and #303 shrinks to the framework REPL calling `refresh()` after `plugin add` once #244 settles the REPL. Its open question to Nick stays as it is.
2. **Make `memory` optional?** Recommended: no change here. If Nick wants it optional, that is a runtime ticket for an option on `createRuntime()`; `component:list` lists whatever the runtime registers, so nothing in this plan changes.
3. **Blocked-by link from flowscripter/cli#539 to WP3.** #539 needs the cli's component plugin manager to exist before it can point it at the shared folder. Recommended: the split adds the link. The alternative is folding WP3 into #539, which mixes loading with the compatibility check.
4. **WP1 and WP2 framework changes.** The spec allowed a framework change only if the cli couldn't hook a step after `plugin add`, which turned out to be the case. Recommended: accept them. They add no component concept to the framework, and the factory option matches the #498 `help-factory` and #501 `upgrade-message` patterns.

## Risks

- **Upstream gates.** WP3 to WP6 wait on flowscripter/runtime#11 (its design question to Nick is open), runtime#47, cli#539, cli#547 and, for WP6, cli#536 and dynamic-cli-framework#244. Only WP1 and WP2 can start now.
- **The stub registry in the functional test** depends on what `bun add` and the npmjs search request from a registry. A Bun change there breaks the test, not the cli. The WP4 `.claude/CLAUDE.md` note says where to look.
- **`src/cli.ts` is changed by several open changes** (flowscripter/cli#539, #546, #547, #498, #501). Each cli package rebases on whatever has merged.
