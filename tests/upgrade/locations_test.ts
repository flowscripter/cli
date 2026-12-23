import { describe, expect, test } from "bun:test";
import {
  upgradeLocations,
  upgradeLocationsConfig,
} from "../../src/upgrade/locations.ts";

describe("upgrade locations", () => {
  test("release owner, repo and script URL come from the repository URL", () => {
    const config = upgradeLocations("https://github.com/someone/fork");

    expect(config.githubRelease).toEqual({
      owner: "someone",
      repo: "fork",
      assetPattern: "fs-cli_{os}_{arch}.zip",
    });
    expect(config.linuxScript?.scriptUrl).toBe(
      "https://raw.githubusercontent.com/someone/fork/main/script/install.sh",
    );
  });

  test("the cli's locations use its own repository", () => {
    expect(upgradeLocationsConfig.githubRelease?.owner).toBe("flowscripter");
    expect(upgradeLocationsConfig.githubRelease?.repo).toBe("cli");
    expect(upgradeLocationsConfig.linuxScript?.scriptUrl).toBe(
      "https://raw.githubusercontent.com/flowscripter/cli/main/script/install.sh",
    );
  });
});
