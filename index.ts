import { cli } from "./src/cli.ts";

export { COMPONENT_PLUGIN_SERVICE_ID } from "./src/component/ComponentPluginServiceProvider.ts";
export { RUNTIME_SERVICE_ID } from "./src/runtime/RuntimeServiceProvider.ts";

await cli();
