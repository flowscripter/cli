# Upgrade Message with Release Notes and Commit Log Links

Refs flowscripter/cli#501

## Problem

After a successful upgrade the cli prints only `cli upgraded (<old> -> <new>)`, the message from the `dynamic-cli-framework` upgrade service. The user isn't told what changed or where to report a problem with the new version. The upgrade message should give the new version, a link to its release notes (what's new), a link to the commit log between the old and new versions, and a link for reporting a bug.

The issue also asks whether this belongs in a custom upgrade wrapper in the cli or in the framework. The gap analysis already leans towards the cli for changes like this one, as it did for the help split (flowscripter/cli#498) and the plugin commands (flowscripter/cli#499). This spec takes the cli side and lists the one framework change that may be needed under Open Questions.

## Acceptance Criteria

1. After `upgrade` installs a newer version, the cli prints the old and new versions, as it does today.
2. The same message prints a "what's new" link to the GitHub release of the new version: `https://github.com/flowscripter/cli/releases/tag/v<new>`.
3. The same message prints a commit log link comparing the old and new versions: `https://github.com/flowscripter/cli/compare/v<old>...v<new>`. When the upgrade skips versions, this one link covers every commit in between.
4. The same message prints a link for reporting a bug in the new version, pointing at the cli's bug issue form: `https://github.com/flowscripter/cli/issues/new?template=bug.yml`. (proposed)
5. Each link is printed as a full URL on its own line, so it can be clicked or copied in any terminal, with colour off (`--no-color`) and when output isn't a TTY. (proposed)
6. The links are built from the cli's repository URL in its own configuration, not hard-coded in more than one place, so a fork or rename changes them in one place. (proposed)
7. `upgrade` output is unchanged when the cli is already up to date, when the check fails, when the upgrade fails, and when no upgrade location is configured for the platform. No links are printed in those cases.
8. An automatic upgrade on startup prints the same links once, either before the cli restarts into the new version or, for winget where it can't restart, with the existing "restart it to use the new version" warning. (proposed; see Open Questions 2)
9. Unit tests cover the message for a one-version upgrade, an upgrade that skips versions, and each of the no-link cases in criterion 7. A functional test checks the exact link lines for a stubbed upgrade from one version to the next. (proposed)
10. The README shows a sample of the upgrade message. (proposed)

## Non-Goals

- Fetching and printing the release notes text in the terminal. The message links to them.
- Changing how the framework checks for, downloads or installs an upgrade, or the install methods it supports.
- Changing the banner's "<version> available, run 'cli upgrade'" notice.
- Changing the release notes themselves, which `semantic-release` writes.
- Plugin upgrades (`plugin upgrade`), which are flowscripter/cli#499.

## Affected Repos

- `cli` (home): the upgrade message with the links, built from the cli's repository URL. All the expected changes are here. The current repo graph shows `cli` with no dependencies and no dependents yet, so nothing downstream needs a bump. Like flowscripter/cli#497, #498 and #499, this builds on the cli moving onto `dynamic-cli-framework`, which `main` hasn't done yet (it is still the template's `hello`).
- `dynamic-cli-framework`: consumed, for the `upgrade` command, `UpgradeServiceProvider` and its automatic-upgrade startup task. It changes only if the cli can't replace those messages from outside (see Open Questions 1 and 2). Any framework change would be released and bumped into its dependents in the graph (`example-cli`, `example-cli-plugin`, `flowscripter-io-cli`) as an ordinary dependency update; none of them needs a code change.
- `dynamic-cli-framework-api`: consumed only, for `UpgradeService` and `UpgradeResult`, which already carry the old and new versions.

## Open Questions

1. **Cli wrapper or framework change?** The framework's `upgrade` command prints a fixed message and has no hook for extra lines. Recommended: the cli registers its own `upgrade` command in place of the framework's, calling the framework's `UpgradeService` (`checkForUpgrade` and `upgrade`) and printing the extended message. This keeps release-page and issue-form links, which are specific to how the cli is hosted, out of the framework. The alternative is an optional post-upgrade message callback in the framework's `UpgradeServiceProvider`. It is the smaller change only if the plan finds that the cli can't replace the framework's `upgrade` command, and it would add no GitHub concept to the framework.
2. **Should automatic upgrades show the links too?** The automatic upgrade runs in the framework's startup task, which the cli doesn't own, and a restarted process already knows the version it came from (`restartedFromVersion`). Recommended: yes (criterion 8). The cli prints the links from its own startup step in the restarted process when `restartedFromVersion` is set, so no framework change is needed for the restart case. For winget, which doesn't restart, the plan decides between the same callback as in question 1 and leaving winget without links.
3. **Should the cli also show the links on the first run after an upgrade made outside it, for example `brew upgrade` or `winget upgrade`?** That would need the cli to remember the last version it ran as. Recommended: no, not in this change. The issue asks for the upgrade message, and the banner already shows the version. A separate ticket can add it.
4. **The release notes of a `docs` or `chore` release are often empty,** because `semantic-release` lists only features and fixes. Recommended: link to them anyway (criterion 2). The page still exists, and the commit log link (criterion 3) shows every change.
