import {
  launchMultiCommandCLI,
  SyntaxHighlighterServiceProvider,
} from "@flowscripter/dynamic-cli-framework";
import { yamlFormat } from "@flowscripter/dynamic-cli-framework/yaml";
import packageJson from "../package.json";
import hello from "./hello.ts";
import RuntimeServiceProvider from "./runtime/RuntimeServiceProvider.ts";

/**
 * Runs the Flowscripter CLI.
 */
export async function cli(): Promise<void> {
  await launchMultiCommandCLI(
    [hello],
    packageJson.description,
    "flowscripter",
    packageJson.version,
    [new RuntimeServiceProvider(60), new SyntaxHighlighterServiceProvider(40)],
    {
      configFileSupportEnabled: true,
      configFormat: yamlFormat,
      keyValueServiceEnabled: true,
    },
  );
}
