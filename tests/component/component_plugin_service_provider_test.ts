import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import type { CLIConfig, Context } from "@flowscripter/dynamic-cli-framework";
import { PLUGIN_SERVICE_PRIORITY } from "@flowscripter/dynamic-cli-framework";
import {
  createRuntime,
  type ComponentPluginManager,
  type Runtime,
} from "@flowscripter/runtime";
import ComponentPluginServiceProvider, {
  COMPONENT_PLUGIN_SERVICE_ID,
  COMPONENT_PLUGIN_SERVICE_PRIORITY,
  defaultPluginNodeModulesPath,
} from "../../src/component/ComponentPluginServiceProvider.ts";
import { RUNTIME_SERVICE_ID } from "../../src/runtime/RuntimeServiceProvider.ts";

const cliConfig: CLIConfig = { name: "test", version: "1.0.0" };

let nodeModulesPath: string;
let errors: string[];
let runtime: Runtime;

async function writePlugin(
  name: string,
  extensionPoints: string[],
  descriptors: string,
): Promise<void> {
  const dir = path.join(nodeModulesPath, name);
  await mkdir(dir, { recursive: true });
  await writeFile(
    path.join(dir, "package.json"),
    JSON.stringify({
      name,
      version: "1.0.0",
      type: "module",
      main: "index.js",
      "flowscripter-plugin": { extensionPoints },
    }),
  );
  await writeFile(
    path.join(dir, "index.js"),
    `export default { extensionDescriptors: [${descriptors}] };\n`,
  );
}

function datastore(
  name: string,
  create = "async (context, config) => ({ config })",
): string {
  return `{
    extensionPoint: "FLOWSCRIPTER_DATASTORE",
    extensionData: new Map([["componentName", "${name}"], ["componentVersion", "1.0.0"]]),
    factory: { create: async () => ({ defaultConfig: {}, create: ${create} }) },
  }`;
}

async function init(): Promise<ComponentPluginManager> {
  const context = {
    getServiceById: (id: string) =>
      id === RUNTIME_SERVICE_ID ? runtime : undefined,
    doesServiceExist: (id: string) => id === RUNTIME_SERVICE_ID,
  } as unknown as Context;
  const provider = new ComponentPluginServiceProvider(
    COMPONENT_PLUGIN_SERVICE_PRIORITY,
    nodeModulesPath,
  );
  const service = (await provider.getServiceInfo(cliConfig))
    .service as ComponentPluginManager;
  await provider.initService(context);
  return service;
}

function datastoreHandles(): string[] {
  return Array.from(
    runtime.context.registry.getAllDatastores(),
    ([handle]) => handle,
  );
}

beforeEach(async () => {
  nodeModulesPath = await mkdtemp(
    path.join(os.tmpdir(), "cli-component-plugins-"),
  );
  errors = [];
  runtime = createRuntime({
    logger: {
      debug: () => {},
      info: () => {},
      warn: () => {},
      error: (message: string) => {
        errors.push(message);
      },
    },
  });
});

afterEach(async () => {
  await rm(nodeModulesPath, { recursive: true, force: true });
});

describe("ComponentPluginServiceProvider", () => {
  test("has the documented service ID and a priority below the plugin service", () => {
    const provider = new ComponentPluginServiceProvider(
      COMPONENT_PLUGIN_SERVICE_PRIORITY,
      nodeModulesPath,
    );

    expect(provider.serviceId).toBe(
      "@flowscripter/cli/component-plugin-service",
    );
    expect(COMPONENT_PLUGIN_SERVICE_ID).toBe(provider.serviceId);
    expect(provider.servicePriority).toBe(49);
    expect(COMPONENT_PLUGIN_SERVICE_PRIORITY).toBe(PLUGIN_SERVICE_PRIORITY - 1);
  });

  test("the default install folder is under ~/.flowscripter", () => {
    expect(defaultPluginNodeModulesPath()).toBe(
      path.join(os.homedir(), ".flowscripter", "plugins", "node_modules"),
    );
  });

  test("a component plugin in the install folder is registered with the runtime", async () => {
    await writePlugin(
      "@test/store",
      ["FLOWSCRIPTER_DATASTORE"],
      datastore("Test Store"),
    );

    const service = await init();

    expect(datastoreHandles()).toContain("@test/store");
    expect(service.list()).toMatchObject([
      {
        handle: "@test/store",
        kind: "datastore",
        componentName: "Test Store",
        status: "registered",
      },
    ]);
  });

  test("an empty folder registers nothing", async () => {
    const service = await init();

    expect(service.list()).toEqual([]);
    expect(datastoreHandles()).toEqual(["memory"]);
  });

  test("a missing folder registers nothing", async () => {
    nodeModulesPath = path.join(nodeModulesPath, "missing", "node_modules");

    const service = await init();

    expect(service.list()).toEqual([]);
  });

  test("a component that fails to create is skipped and the others load", async () => {
    await writePlugin(
      "@test/broken",
      ["FLOWSCRIPTER_DATASTORE"],
      datastore("Broken", 'async () => { throw new Error("boom"); }'),
    );
    await writePlugin(
      "@test/good",
      ["FLOWSCRIPTER_DATASTORE"],
      datastore("Good"),
    );

    const service = await init();

    expect(datastoreHandles()).toContain("@test/good");
    expect(datastoreHandles()).not.toContain("@test/broken");
    expect(
      service.list().find((info) => info.handle === "@test/broken"),
    ).toMatchObject({
      status: "skipped",
      reason: "boom",
    });
    expect(errors).toEqual(["Component failed to load, skipping"]);
  });

  test("only the component extension of a package with a command extension is loaded here", async () => {
    await writePlugin(
      "@test/mixed",
      ["FLOWSCRIPTER_DATASTORE", "DYNAMIC_CLI_FRAMEWORK_COMMAND"],
      `${datastore("Mixed")}, {
        extensionPoint: "DYNAMIC_CLI_FRAMEWORK_COMMAND",
        factory: { create: async () => { throw new Error("command factory must not run here"); } },
      }`,
    );

    const service = await init();

    expect(service.list()).toMatchObject([
      { handle: "@test/mixed", kind: "datastore", status: "registered" },
    ]);
    expect(errors).toEqual([]);
  });

  test("before initService the service lists nothing and load rejects", async () => {
    const provider = new ComponentPluginServiceProvider(
      COMPONENT_PLUGIN_SERVICE_PRIORITY,
      nodeModulesPath,
    );
    const service = (await provider.getServiceInfo(cliConfig))
      .service as ComponentPluginManager;

    expect(service.list()).toEqual([]);
    await expect(service.load()).rejects.toThrow("not initialised");
  });
});
