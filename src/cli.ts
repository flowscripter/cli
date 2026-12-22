import {
  launchMultiCommandCLI,
  SyntaxHighlighterServiceProvider,
} from "@flowscripter/dynamic-cli-framework";
import { yamlFormat } from "@flowscripter/dynamic-cli-framework/yaml";
import packageJson from "../package.json";
import ComponentPluginServiceProvider, {
  COMPONENT_PLUGIN_SERVICE_PRIORITY,
  defaultPluginNodeModulesPath,
} from "./component/ComponentPluginServiceProvider.ts";
import hello from "./hello.ts";
import RuntimeServiceProvider from "./runtime/RuntimeServiceProvider.ts";
import { upgradeLocationsConfig } from "./upgrade/locations.ts";
import UpgradeLinksServiceProvider from "./upgrade/UpgradeLinksServiceProvider.ts";

/**
 * Runs the Flowscripter CLI.
 */
export async function cli(): Promise<void> {
  const upgradeLinksServiceProvider = new UpgradeLinksServiceProvider(70);
  await launchMultiCommandCLI(
    [hello],
    packageJson.description,
    "flowscripter",
    packageJson.version,
    [
      upgradeLinksServiceProvider,
      new RuntimeServiceProvider(60),
      new ComponentPluginServiceProvider(
        COMPONENT_PLUGIN_SERVICE_PRIORITY,
        defaultPluginNodeModulesPath(),
      ),
      new SyntaxHighlighterServiceProvider(40),
    ],
    {
      configFileSupportEnabled: true,
      configFormat: yamlFormat,
      keyValueServiceEnabled: true,
      spawnServiceEnabled: true,
      fetchServiceEnabled: true,
      upgradeServiceEnabled: true,
      upgradeLocationsConfig,
      restartAfterAutoUpgrade: true,
      upgradeMessageLines: upgradeLinksServiceProvider.upgradeMessageLines,
    },
  );
}
