import { launchMultiCommandCLI } from "@flowscripter/dynamic-cli-framework";
import { yamlFormat } from "@flowscripter/dynamic-cli-framework/yaml";
import packageJson from "../package.json";
import hello from "./hello.ts";

/**
 * Runs the Flowscripter CLI.
 */
export async function cli(): Promise<void> {
  await launchMultiCommandCLI(
    [hello],
    packageJson.description,
    "flowscripter",
    packageJson.version,
    [],
    {
      configFileSupportEnabled: true,
      configFormat: yamlFormat,
    },
  );
}
