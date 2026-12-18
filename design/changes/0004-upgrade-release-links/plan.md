# Plan: Upgrade Message with Release Notes and Commit Log Links

Refs flowscripter/cli#501. Spec: [spec.md](spec.md). Nick's review of the spec PR (flowscripter/cli#543) agreed all four recommended answers.

## Findings

Checked against `dynamic-cli-framework` 12.3.5 and `dynamic-cli-framework-api` on `main`:

- **The cli doesn't offer `upgrade` yet.** `src/cli.ts` doesn't set `upgradeServiceEnabled`, so there is no `upgrade` command and no automatic upgrade. Criterion 1's "as it does today" describes the framework's message, which the cli gets once it turns the upgrade service on. That is part of this change (see Open Questions 1).
- **The cli can't replace the framework's `upgrade` command.** When `upgradeServiceEnabled` is set, `BaseCLI.run()` creates its own `UpgradeServiceProvider`, which always registers `UpgradeSubCommand`, and the command registry rejects a second sub-command named `upgrade`. Neither `UpgradeServiceProvider`, `DefaultUpgradeService` nor `UpgradeSubCommand` is exported, so the cli can't build its own provider in place of the framework's either. Spec Open Question 1 allowed for this: the framework gets the optional post-upgrade message callback, with no GitHub concept in it.
- **The same callback covers automatic upgrades, winget included.** `UpgradeServiceProvider.#checkAndUpgrade()` prints `<name> upgraded (<old> -> <new>)` in the old process before it restarts, or before the "Restart ... to use" and "restart it to use the new version" messages when it can't restart. Printing the callback's lines right after that line meets criterion 8 in every case, so the cli doesn't need a startup step keyed on `restartedFromVersion`.
- **An upgrade can be stubbed in the compiled binary on Linux.** `upgrade --install-method linux-script` reads the latest version from the upgrade service's `latest-version:linux-script` key-value cache when its `checkedAt` is less than 24 hours old, and installs by running `sh -c "curl -fsSL <scriptUrl> | sh"`. A config file seeded with that cache entry and a `curl` on `PATH` that prints nothing give a successful upgrade with no network.

## Work Packages

### WP1: Optional post-upgrade message lines (`dynamic-cli-framework`, package id `upgrade-message`)

- **What changes:**
  - `src/cli/BaseCLIFeatureOptions.ts`: new optional `upgradeMessageLines(oldVersion: string, newVersion: string): ReadonlyArray<string>`, documented as extra lines printed after a successful upgrade.
  - `src/cli/BaseCLI.ts`: pass the option to `UpgradeServiceProvider`.
  - `src/service/upgrade/UpgradeServiceProvider.ts`: take the callback and pass it to `UpgradeSubCommand`. In `#checkAndUpgrade()`, print each line after the `upgraded (<old> -> <new>)` line and before any restart, so the lines appear once whether the cli then restarts, asks to be restarted (winget) or carries on.
  - `src/service/upgrade/command/UpgradeSubCommand.ts`: print each line after the `upgraded` line.
  - Each line is printed as given followed by a newline, with no icon and no styling, through the same printer method as the `upgraded` line (`print` in the command, `info` in the automatic upgrade). Nothing is printed when the option is absent, so output is unchanged for every existing cli.
  - The callback is called only on a successful upgrade, never when the cli is up to date, the check fails, the upgrade fails or the platform is unsupported (AC 7).
  - `dynamic-cli-framework-api` doesn't change.
- **Acceptance criteria covered:** the framework side of 1, 5, 7 and 8, and the unit tests of 9 for the no-link cases of 7. Prerequisite for 2 to 4 and 6.
- **Commit type:** `feat: optional extra lines after a successful upgrade` (releases a minor version).
- **Tests to add:**
  - `tests/service/upgrade/command/UpgradeSubCommand.test.ts`: the lines follow the `upgraded` line, one per line, unstyled; the callback gets the old and new versions; it isn't called and nothing extra is printed when up to date, when the check fails, when the upgrade fails and when unsupported; output is unchanged without the option.
  - `tests/service/upgrade/UpgradeServiceProvider.test.ts`: automatic upgrade prints the lines once before a restart, once with the winget "Restart ... to use" message, and once with the restart-failed warning; not on a failed automatic upgrade.
  - `tests/cli/BaseCLI.test.ts`: the option reaches the provider.
- **Blocked by:** none.

### WP2: Upgrade with release links (`cli`, package id `upgrade-links`)

- **What changes:**
  - `package.json`: `@flowscripter/dynamic-cli-framework` at the version WP1 releases.
  - `src/upgrade/links.ts`:
    - `repositoryUrl`, derived once from `package.json` `repository.url` (`git+https://github.com/flowscripter/cli.git` becomes `https://github.com/flowscripter/cli`). This is the only place the repository is named (AC 6).
    - `upgradeMessageLines(oldVersion, newVersion)` returning three lines, each a label and a full URL (AC 2 to 5): what's new, `<repositoryUrl>/releases/tag/v<new>`; commit log, `<repositoryUrl>/compare/v<old>...v<new>`; report a bug, `<repositoryUrl>/issues/new?template=bug.yml`. A version that already starts with `v` isn't prefixed again.
  - `src/upgrade/locations.ts`: the cli's `UpgradeLocationsConfig`. `githubRelease` owner and repo, and `linuxScript.scriptUrl`, are derived from `repositoryUrl` (AC 6). Asset pattern `cli_{os}_{arch}.zip`, Homebrew `flowscripter/tap` formula `cli`, winget `Flowscripter.cli`. Supported platforms are those the release workflow builds: Linux x64 and arm64, macOS arm64, and Windows x64 and arm64.
  - `src/cli.ts`: turn on `upgradeServiceEnabled`, `spawnServiceEnabled`, `fetchServiceEnabled`, `keyValueServiceEnabled` and `restartAfterAutoUpgrade`, set `upgradeLocationsConfig`, and pass `upgradeMessageLines`.
  - `README.md`: an "Upgrading" section: `flowscripter upgrade`, the automatic upgrade offer, and a sample of the message with the links (AC 10).
- **Acceptance criteria covered:** 1 to 8 in the cli, 9 (the cli unit tests and the functional test) and 10.
- **Commit type:** `feat: upgrade with release notes, commit log and bug report links` (releases a minor version).
- **Tests to add:**
  - `tests/upgrade/links_test.ts`: the three lines for a one-version upgrade (`1.3.0` to `1.4.0`) and for an upgrade that skips versions (`1.3.0` to `1.6.2`, one compare link covering both); each line holds one full URL with no escape codes; versions with a leading `v`; `repositoryUrl` from the `package.json` URL form.
  - `tests/upgrade/locations_test.ts`: the release owner, repo and script URL come from `repositoryUrl`.
  - Functional (`functional_tests/features/upgrade.feature`, Linux only, skipped on macOS and Windows): a temporary `HOME` with `.flowscripter.yaml` seeded with a current `latest-version:linux-script` entry one minor version above the binary's, and a stub `curl` first on `PATH`. `upgrade --install-method linux-script` exits 0 and prints the `upgraded` line and the three exact link lines, also with `--no-color`. A second scenario with the cached version equal to the binary's prints `already up to date` and no links. The steps gain a "with a stub on PATH" step and write the seeded file at run time so `checkedAt` is current.
- **Blocked by:** WP1 (`upgrade-message`) and flowscripter/cli#546 (bootstrap), which settles `src/cli.ts`, its options and whether the cli runs as a multi-command CLI. `upgrade` has to be reachable as a command, which needs the multi-command mode, the same need flowscripter/cli#498 WP2 has.

## Cross-Repo Testing

`dynamic-cli-framework` publishes no `next` channel (as in the flowscripter/cli#498 plan). While WP1 is in review, WP2 can be developed in the agent worktree against a local `bun link` of the WP1 branch. The link is never committed, and the WP2 PR opens once WP1 is released, so its CI runs against the published version.

## Cascade

1. WP1 merged: `dynamic-cli-framework` releases a minor version. Bump PRs follow in its dependents `example-cli`, `example-cli-plugin` and `flowscripter-io-cli`, with no code change because the option is optional. The framework change is resolved when `example-cli` is released with it.
2. WP2 takes the new version in its own PR. Its merge releases `cli`, with the Homebrew and winget updates. `cli` has no dependents.

The flowscripter/cli#498 plan (flowscripter/cli#548) also adds an optional setting to `BaseCLIFeatureOptions` and `BaseCLI.run()` in its `help-factory` package. The two framework packages are independent and can release in either order, rebasing on each other. Each cli package takes whichever framework version is current when it opens, so neither waits for the other.

## Distillation

- WP1: `README/core-service-providers.md` (upgrade section: the new option and where its lines appear) and the API docs of the option.
- WP2: `README.md` (AC 10); `.claude/CLAUDE.md` (upgrade is on, the links and upgrade locations come from `package.json` `repository.url`, and how the functional test stubs an upgrade); a new ADR in `design/adr/`, at the next free number, recording that release, compare and bug links are the cli's concern and the framework only offers a generic message callback.

## Open Questions

Not blocking. Merging this plan accepts the recommended answers.

1. **Turning on the upgrade service is part of this change.** The spec assumed the cli already had `upgrade`. Recommended: yes, in WP2, with automatic upgrades and restart on, as `example-cli` has them. The alternative is a separate ticket for upgrade first, which only moves the same `src/cli.ts` change elsewhere.
2. **Is the WP1 framework change acceptable?** Recommended: yes. It is the callback the spec named as the fallback in Open Question 1, with no GitHub concept in the framework, and it also covers winget, which Open Question 2 left to the plan.

## Risks

- **Windows release assets.** The latest `cli` release (1.3.0) has only Linux and macOS assets while flowscripter/cli#511 (release workflow failing) is open. Upgrades on Windows fail with a version lookup or download error until it is fixed. WP2 lists Windows as supported anyway, since the README already documents winget.
- **The functional test relies on framework internals:** the `latest-version:` cache key, its value shape and the key-value layout in the config file. A framework change there breaks the test, not the cli. The `.claude/CLAUDE.md` note says where to look.
- **`src/cli.ts` is changed by several open changes** (flowscripter/cli#546, #547, #498 and #499). WP2 waits for #546 and rebases on the others.
