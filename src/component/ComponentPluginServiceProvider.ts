import os from "node:os";
import path from "node:path";
import {
  type CLIConfig,
  type Context,
  PLUGIN_SERVICE_PRIORITY,
  type ServiceInfo,
  type ServiceProvider,
} from "@flowscripter/dynamic-cli-framework";
import type {
  ComponentInfo,
  ComponentPluginManager,
  Runtime,
} from "@flowscripter/runtime";
import { createNpmComponentPluginManager } from "@flowscripter/runtime/npm";
import { RUNTIME_SERVICE_ID } from "../runtime/RuntimeServiceProvider.ts";

/**
 * The ID of the component plugin service. `context.getServiceById(COMPONENT_PLUGIN_SERVICE_ID)`
 * returns the {@link ComponentPluginManager} that loaded the installed component plugins.
 */
export const COMPONENT_PLUGIN_SERVICE_ID =
  "@flowscripter/cli/component-plugin-service";

/**
 * Below the framework's plugin service (50), so the origin snapshot at 51 sees only core
 * components, and below the runtime service (60), which must be initialised first.
 */
export const COMPONENT_PLUGIN_SERVICE_PRIORITY = PLUGIN_SERVICE_PRIORITY - 1;

/**
 * The folder plugins are installed into.
 */
export function defaultPluginNodeModulesPath(): string {
  return path.join(os.homedir(), ".flowscripter", "plugins", "node_modules");
}

/**
 * Loads the component plugins installed in `nodeModulesPath` into the runtime from the runtime
 * service, using the runtime's npm component plugin manager. The service is that manager; before
 * `initService` has run, `list()` returns nothing.
 */
export default class ComponentPluginServiceProvider implements ServiceProvider {
  readonly serviceId = COMPONENT_PLUGIN_SERVICE_ID;
  #manager: ComponentPluginManager | undefined;
  readonly #service: ComponentPluginManager = {
    load: () => {
      if (this.#manager === undefined) {
        return Promise.reject(
          new Error("The component plugin service is not initialised"),
        );
      }
      return this.#manager.load();
    },
    list: (): ReadonlyArray<ComponentInfo> => this.#manager?.list() ?? [],
  };

  /**
   * @param servicePriority must be lower than the runtime service's priority.
   * @param nodeModulesPath the folder component plugins are installed into.
   */
  public constructor(
    readonly servicePriority: number,
    readonly nodeModulesPath: string,
  ) {}

  public getServiceInfo(_cliConfig: CLIConfig): Promise<ServiceInfo> {
    return Promise.resolve({ service: this.#service, commands: [] });
  }

  public async initService(context: Context): Promise<void> {
    const runtime = context.getServiceById(RUNTIME_SERVICE_ID) as Runtime;
    this.#manager = createNpmComponentPluginManager({
      runtime,
      nodeModulesPath: this.nodeModulesPath,
    });
    await this.#manager.load();
  }
}
