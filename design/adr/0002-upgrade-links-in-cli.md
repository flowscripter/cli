# 0002: Upgrade Links Belong to the CLI

- **Status:** Accepted
- **Date:** 2026-12-22

## Context

After an upgrade the cli should print links to the new version's release notes, the commit log between the old and new versions, and the bug report form (flowscripter/cli#501, spec and plan in `design/changes/0004-upgrade-release-links/`). The `upgrade` command and the automatic upgrade on startup belong to `dynamic-cli-framework`, and the cli can't replace them.

## Decision

- The framework only offers a generic `upgradeMessageLines(oldVersion, newVersion)` option whose lines it prints after a successful upgrade, by the command or the automatic upgrade. It has no notion of GitHub releases, compare views or issue forms.
- The cli builds the release, compare and bug report links in `src/upgrade/links.ts`, from its `package.json` `repository.url`. The upgrade locations (GitHub release owner and repo, install script URL) come from the same URL, so a fork or rename changes them in one place.

## Consequences

- Other CLIs on the framework get no links unless they supply their own lines.
- The links assume a GitHub repository with `v`-prefixed tags and a `bug.yml` issue form.
