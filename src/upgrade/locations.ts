import type { BaseCLIFeatureOptions } from "@flowscripter/dynamic-cli-framework";
import {
  SupportedArch,
  SupportedOs,
} from "@flowscripter/dynamic-cli-framework-api";
import { repositoryUrl } from "./links.ts";

/**
 * Builds the upgrade locations for the cli hosted at the given GitHub repository URL.
 */
export function upgradeLocations(
  url: string,
): NonNullable<BaseCLIFeatureOptions["upgradeLocationsConfig"]> {
  const [owner, repo] = new URL(url).pathname.split("/").filter(Boolean) as [
    string,
    string,
  ];
  return {
    supportedPlatforms: [
      { os: SupportedOs.LINUX, arch: SupportedArch.X64 },
      { os: SupportedOs.LINUX, arch: SupportedArch.ARM64 },
      { os: SupportedOs.MACOS, arch: SupportedArch.ARM64 },
      { os: SupportedOs.WINDOWS, arch: SupportedArch.X64 },
      { os: SupportedOs.WINDOWS, arch: SupportedArch.ARM64 },
    ],
    githubRelease: { owner, repo, assetPattern: "fs-cli_{os}_{arch}.zip" },
    linuxScript: {
      scriptUrl: `https://raw.githubusercontent.com/${owner}/${repo}/main/script/install.sh`,
    },
    homebrew: { tap: "flowscripter/tap", formula: "fs-cli" },
    winget: { packageId: "Flowscripter.fs-cli" },
  };
}

/**
 * The cli's upgrade locations, built from its repository URL.
 */
export const upgradeLocationsConfig = upgradeLocations(repositoryUrl);
