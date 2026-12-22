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
 * Wraps `text` in a hyperlink to `url`, such as the printer service's `hyperlink`.
 */
export type Hyperlink = (text: string, url: string) => string;

/**
 * The lines printed after a successful upgrade: links to the new version's release notes, the
 * commit log between the old and new versions, and the bug report form, each after a blank line.
 * Each URL is shown as itself and passed through `hyperlink`, which by default leaves it as plain
 * text.
 */
export function upgradeMessageLines(
  oldVersion: string,
  newVersion: string,
  hyperlink: Hyperlink = (text) => text,
): ReadonlyArray<string> {
  const link = (url: string): string => hyperlink(url, url);
  return [
    "",
    `What's new: ${link(`${repositoryUrl}/releases/tag/${tag(newVersion)}`)}`,
    "",
    `Commit log: ${link(`${repositoryUrl}/compare/${tag(oldVersion)}...${tag(newVersion)}`)}`,
    "",
    `Report a bug: ${link(`${repositoryUrl}/issues/new?template=bug.yml`)}`,
  ];
}
