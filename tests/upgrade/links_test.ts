import { describe, expect, test } from "bun:test";
import { repositoryUrl, toRepositoryUrl, upgradeMessageLines } from "../../src/upgrade/links.ts";

describe("upgrade links", () => {
  test("repositoryUrl comes from the package.json repository URL", () => {
    expect(toRepositoryUrl("git+https://github.com/flowscripter/cli.git")).toBe(
      "https://github.com/flowscripter/cli",
    );
    expect(repositoryUrl).toBe("https://github.com/flowscripter/cli");
  });

  test("one-version upgrade", () => {
    expect(upgradeMessageLines("1.3.0", "1.4.0")).toEqual([
      "What's new: https://github.com/flowscripter/cli/releases/tag/v1.4.0",
      "Commit log: https://github.com/flowscripter/cli/compare/v1.3.0...v1.4.0",
      "Report a bug: https://github.com/flowscripter/cli/issues/new?template=bug.yml",
    ]);
  });

  test("upgrade that skips versions has one compare link covering them", () => {
    expect(upgradeMessageLines("1.3.0", "1.6.2")).toEqual([
      "What's new: https://github.com/flowscripter/cli/releases/tag/v1.6.2",
      "Commit log: https://github.com/flowscripter/cli/compare/v1.3.0...v1.6.2",
      "Report a bug: https://github.com/flowscripter/cli/issues/new?template=bug.yml",
    ]);
  });

  test("versions with a leading v are not prefixed again", () => {
    expect(upgradeMessageLines("v1.3.0", "v1.4.0")).toEqual(upgradeMessageLines("1.3.0", "1.4.0"));
  });

  test("each line holds one full URL and no escape codes", () => {
    for (const line of upgradeMessageLines("1.3.0", "1.4.0")) {
      expect(line).not.toContain("\u001b");
      expect(line.match(/https:\/\/\S+/g)).toHaveLength(1);
      expect(line.endsWith(line.match(/https:\/\/\S+/)![0])).toBe(true);
    }
  });
});
