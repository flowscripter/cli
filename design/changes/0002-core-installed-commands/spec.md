# Core vs Installed Commands and Components

Refs flowscripter/cli#498

## Problem

The cli gets its commands and components from plugins. Some of those plugins are compiled into the cli binary and ship with it (core). Others are added by the user after the cli is installed (installed). Today nothing tells them apart: help lists every command by group and topic only, so a user can't see what came with the cli and what they added themselves. The cli needs to know where each command and component came from, and help needs to show it. The gap analysis decided this is handled in the cli, outside `dynamic-cli-framework`.

## Acceptance Criteria

1. A command or component is **core** when the plugin that provides it is compiled into the cli binary, and **installed** when it comes from a plugin added after the cli was installed (for example with `plugin add`). The README defines both terms in these words. (proposed)
2. Every command and component the cli registers carries its origin, core or installed, taken from where its plugin was loaded, not from anything the plugin declares about itself.
3. `help` with no command prints core commands and installed commands in separate sections, with the core sections first. A command appears in exactly one of them.
4. `help` with no command also prints the components, again split into a core section and an installed section. A section with no entries is left out, so with no installed plugins there are no installed sections. (proposed)
5. Within each section, commands keep today's ordering and grouping (global commands, group commands with their members, help topics), so the split doesn't lose any structure the framework's help already has. (proposed)
6. `help <command>` for a single command is unchanged, apart from one line saying whether the command is core or installed. (proposed)
7. An installed plugin can't make one of its commands or components appear as core, for example by declaring a help topic or group named like a core section. (proposed)
8. Unit tests cover the origin assignment and the help sections with no installed plugins, with installed commands only, and with installed commands and components. A functional test runs the compiled binary with one installed command plugin and checks that its command is listed under the installed section of `help`. (proposed)

## Non-Goals

- Changes to `dynamic-cli-framework` or `dynamic-cli-framework-api`, such as a `Command.origin` field. The gap analysis decided the split is handled in the cli.
- The unified `plugin` command, `plugin list` across both plugin managers, and the `components` command (flowscripter/cli#499). They can reuse the origin from criterion 2, but are specced there.
- Plugin compatibility checks and the shared install folder and namespace (flowscripter/cli#539).
- Choosing which plugins are compiled in as core. This change only reports the origin of whatever is.
- Removing, upgrading or disabling core plugins.

## Affected Repos

- `cli` (home): records the origin of each command and component when it loads plugins, and builds the help output with the core and installed sections. All the changes are here. The current repo graph shows `cli` with no dependencies and no dependents yet, so nothing downstream needs a bump.
- `dynamic-cli-framework` and `dynamic-cli-framework-api`: consumed only, for the command registry and the help command the cli replaces or wraps. No change expected; see Open Questions 1.
- `dynamic-plugin-framework`: consumed only, for loading the compiled-in plugins and the installed ones through separate plugin managers or repositories, which is where the origin comes from.
- `runtime`: consumed only. Components are registered with `registerComponent(handle, component, kind)` by the cli, so the cli already knows each component's origin. No runtime change is expected.

## Open Questions

1. **How does the cli change the help output without a framework change?** The framework's `MultiCommandCliHelpCommand` builds the sections from the command registry and has no hook for extra sections. Recommended: the cli registers its own `help` command in place of the framework's, reusing the framework's exported help section helpers where they are exported, and the plan checks whether they are. If they aren't, the smallest framework change is to export them, which doesn't add any core/installed concept to the framework. The alternative, putting a `Command.origin` field in the framework API, is what the gap analysis ruled out.
2. **`flowscripter/docs` `design/requirements.md` says "No core built-in components",** but this issue asks help to separate core and installed components. Recommended: build the component split anyway (criterion 4), so that a core component later needs no change to help, and show no core components section while there are none. Updating the requirement is a docs ticket, not part of this change.
3. **Does help need to list components at all, or only commands?** Legacy help had "Core components", "Installed commands" and "Installed components" sections, and the issue says help separates commands and components. Recommended: yes, list them in help (criterion 4), with one line per component (handle and kind), and leave the detailed listing to the `components` command in flowscripter/cli#499.
4. **The cli isn't built on `dynamic-cli-framework` and doesn't load any plugins yet** (`main` is still the template's `hello`). Recommended: this change builds on the framework bootstrap that flowscripter/cli#497 makes its first step, and the plan orders it after #497 and after the plugin loading in #499.
