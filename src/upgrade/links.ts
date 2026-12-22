import packageJson from "../../package.json";

/**
 * Converts a `package.json` `repository.url` such as `git+https://github.com/owner/repo.git`
 * to the repository's web URL, `https://github.com/owner/repo`.
 */
export function toRepositoryUrl(url: string): string {
  return url.replace(/^git\+/, "").replace(/\.git$/, "");
}

/**
 * The cli's repository web URL, from `package.json` `repository.url`. The upgrade links and upgrade
 * locations are all built from it.
 */
export const repositoryUrl = toRepositoryUrl(packageJson.repository.url);

function tag(version: string): string {
  return version.startsWith("v") ? version : `v${version}`;
}

/**
 * The lines printed after a successful upgrade: links to the new version's release notes, the
 * commit log between the old and new versions, and the bug report form.
 */
export function upgradeMessageLines(oldVersion: string, newVersion: string): ReadonlyArray<string> {
  return [
    `What's new: ${repositoryUrl}/releases/tag/${tag(newVersion)}`,
    `Commit log: ${repositoryUrl}/compare/${tag(oldVersion)}...${tag(newVersion)}`,
    `Report a bug: ${repositoryUrl}/issues/new?template=bug.yml`,
  ];
}
