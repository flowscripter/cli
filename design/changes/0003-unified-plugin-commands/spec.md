# Unified Plugin Install, List and Components Command

Refs flowscripter/cli#499

## Problem

The cli has two plugin managers: the `dynamic-cli-framework` plugin service for command plugins, and the runtime's component plugin manager (flowscripter/runtime#11) for component plugins. Both read the same install folder and package.json namespace (flowscripter/cli#539). A user shouldn't have to know which manager a plugin belongs to. One `plugin` command has to install either kind and make both managers pick it up, `plugin list` has to show every installed plugin, and a `components` command has to show what components the runtime has registered.

The refresh rules were decided on flowscripter/dynamic-plugin-framework#133 (2026-12-10): refresh only adds plugins, and an upgraded or removed plugin takes effect after a restart. This change applies those rules to the cli; it doesn't reopen them.

## Acceptance Criteria

1. `plugin add <pluginId>` installs a command plugin or a component plugin with the same command. The user doesn't say which kind it is. The plugin is installed once, into the shared install folder.
2. After a successful `plugin add`, the cli refreshes both plugin managers (`refresh()`, add-only). New command extensions are registered as commands and new component extensions are registered with the runtime. Plugins that were already registered are not registered a second time and give no duplicate error.
3. In the REPL, a command or component from a plugin added in the same session can be used straight away, without a restart.
4. `plugin upgrade` and `plugin remove` work for both kinds. They change the files on disk and don't refresh. In the REPL they print a warning that the REPL must be restarted to apply the change. A one-shot run picks up the change on its next run.
5. `plugin list` lists every installed plugin of both kinds, one line each, with its ID, version and kind (`command` or `component`). The kind comes from the extension points the plugin declares in the shared namespace field of its package.json. With nothing installed it prints one line saying so.
6. `plugin list` marks each installed plugin that is incompatible with the cli's plugin-api version, using the same check as the startup warning in flowscripter/cli#539. (proposed)
7. `plugin search <query>` returns plugins of both kinds, with the kind shown the same way as in `plugin list`. (proposed)
8. `components` lists every component registered with the runtime, one line each, with its handle, kind (`datastore` or `dataModel`), and the component name and version from the plugin's extension data (`componentName`, `componentVersion`) where the plugin sets them. With no components it prints one line saying so.
9. `components` shows whether each component is core or installed, using the origin defined in flowscripter/cli#498. (proposed)
10. Components from an incompatible plugin are not listed by `components`, because the runtime leaves their handles out (flowscripter/runtime#47). (proposed)
11. If a refresh after `plugin add` fails to import or register the new plugin, the command prints an error naming the plugin and exits with a non-zero code. The plugin stays installed, and plugins that were already registered keep working. (proposed)
12. Unit tests cover the kind detection, the refresh of both managers after add, no duplicates on a second refresh, the `plugin list` and `components` output, and the REPL restart warning. A functional test runs the compiled binary: `plugin add` of a local component plugin, then `plugin list` and `components` in the next run show it. (proposed)
13. The README documents `plugin add|list|search|upgrade|remove` for both kinds, the `components` command, and when a restart is needed. (proposed)

## Non-Goals

- The plugin-api compatibility check before install and at startup, the shared namespace constant, and pointing both managers at the same install folder. These are flowscripter/cli#539 (step 5 of flowscripter/dynamic-plugin-framework#133). This change uses them.
- Refresh on upgrade or remove, import cache-busting, and unregistering a removed plugin's handles in a running process. Ruled out on flowscripter/dynamic-plugin-framework#133.
- `refresh()` itself (flowscripter/dynamic-plugin-framework#161), the runtime's component plugin manager and compatibility helper (flowscripter/runtime#11, #47), and the REPL refresh for command plugins (flowscripter/dynamic-cli-framework#303).
- Packages that hold both command and component extensions. Command and component plugins ship as separate packages (decision 3 on flowscripter/dynamic-plugin-framework#133).
- The core and installed sections in `help` (flowscripter/cli#498) and the timecode demo plugins (flowscripter/cli#505).
- Per-component config commands. Component config is part of the runtime config (flowscripter/cli#497).

## Affected Repos

- `cli` (home): the unified `plugin` group, the refresh of both managers after add, registering new components with the runtime, `plugin list` and `search` across both kinds, and the `components` command. The current repo graph shows `cli` with no dependencies and no dependents yet, so nothing downstream needs a bump.
- `dynamic-cli-framework` and `dynamic-cli-framework-api`: consumed, for the `plugin` group command, `PluginService` and the REPL refresh from flowscripter/dynamic-cli-framework#303. A change is needed only if the cli can't hook a step after `plugin add` (see Open Questions 1).
- `runtime`: consumed, for the component plugin manager (flowscripter/runtime#11), its `refresh()` call and compatibility filtering (flowscripter/runtime#47), and `registerComponent`. `components` needs a way to list registered components with their kind and extension data. If #11 doesn't expose one, the plan adds it there.
- `dynamic-plugin-framework`: consumed only, for `refresh()` (flowscripter/dynamic-plugin-framework#161, merged) and `listInstalled()`.
- `plugin-api`: consumed only, for the shared namespace constant (flowscripter/plugin-api#54) and the `COMPONENT_NAME_KEY` and `COMPONENT_VERSION_KEY` extension data keys.

## Open Questions

1. **Does the cli wrap the framework's `plugin` group or replace it?** The framework's `plugin:add` installs through its own `PluginService` and tells the user to restart, with no step after install where the cli could refresh the runtime's manager. Recommended: the cli registers its own `plugin` group in place of the framework's, reusing the framework's `PluginService` for install, upgrade, remove and search (both managers share one folder and namespace, so one install serves both), and adds the refresh of both managers after add. If the framework's group can't be swapped out, the smallest framework change is an after-add hook, which adds no component concept to the framework.
2. **Does `components` list the runtime's built-in `memory` datastore?** The runtime registers it in every instance, and `flowscripter/docs` `design/requirements.md` says "No core built-in components". Recommended: list it, as core, because it is registered and usable. Updating the requirement is a separate docs ticket, as on flowscripter/cli#498.
3. **Does a one-shot `plugin add` refresh at all?** The process ends straight after, so registering the new extensions only checks that they load. Recommended: yes (criteria 2 and 11). It reports a plugin that can't be imported at install time instead of on the next run, and it keeps one code path for the cli and the REPL.
4. **`components` or `component list`?** The issue says a `components` command. Recommended: a top-level `components` command, as the issue says. A `component` group can be added later if per-component commands appear.
