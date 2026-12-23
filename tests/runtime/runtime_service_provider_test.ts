import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import process from "node:process";
import { afterEach, beforeEach, describe, expect, spyOn, test } from "bun:test";
import {
  type CLIConfig,
  type Context,
  KEY_VALUE_SERVICE_ID,
  launchMultiCommandCLI,
  Level,
  PRINTER_SERVICE_ID,
  SHUTDOWN_SERVICE_ID,
  type ShutdownTask,
  type SubCommand,
} from "@flowscripter/dynamic-cli-framework";
import { yamlFormat } from "@flowscripter/dynamic-cli-framework/yaml";
import type { Runtime } from "@flowscripter/runtime";
import RuntimeServiceProvider, {
  RUNTIME_CONFIG_KEY,
  RUNTIME_SERVICE_ID,
} from "../../src/runtime/RuntimeServiceProvider.ts";
import { createFakePrinter, type FakePrinter } from "./fake_printer.ts";

const cliConfig: CLIConfig = { name: "test", version: "1.0.0" };

async function init(
  stored: unknown,
  level = Level.INFO,
): Promise<{
  runtime: Runtime;
  fake: FakePrinter;
  tasks: ShutdownTask[];
  error?: Error;
}> {
  const fake = createFakePrinter(level);
  const tasks: ShutdownTask[] = [];
  const services: Record<string, unknown> = {
    [PRINTER_SERVICE_ID]: fake.printerService,
    [KEY_VALUE_SERVICE_ID]: {
      has: (key: string) =>
        Promise.resolve(key === RUNTIME_CONFIG_KEY && stored !== undefined),
      get: () => Promise.resolve(stored),
    },
    [SHUTDOWN_SERVICE_ID]: {
      registerTask: (task: ShutdownTask) => tasks.push(task),
    },
  };
  const context = {
    getServiceById: (id: string) => services[id],
    doesServiceExist: (id: string) => id in services,
  } as unknown as Context;
  const provider = new RuntimeServiceProvider(60);
  const runtime = (await provider.getServiceInfo(cliConfig)).service as Runtime;
  try {
    await provider.initService(context);
    return { runtime, fake, tasks };
  } catch (error) {
    return { runtime, fake, tasks, error: error as Error };
  }
}

describe("RuntimeServiceProvider", () => {
  test("provides the runtime under the documented service ID", async () => {
    const provider = new RuntimeServiceProvider(60);

    expect(provider.serviceId).toBe("@flowscripter/cli/runtime-service");
    expect(provider.servicePriority).toBe(60);
    expect((await provider.getServiceInfo(cliConfig)).service).toBe(
      (await provider.getServiceInfo(cliConfig)).service,
    );
  });

  test("the stored config reaches getComponentConfig for a registered component", async () => {
    const { runtime, error } = await init({
      components: { store: { path: "/data", size: 3 } },
    });

    runtime.registerComponent("store", { config: {} }, "datastore");

    expect(error).toBeUndefined();
    expect(runtime.getComponentConfig("store")).toEqual({
      path: "/data",
      size: 3,
    });
  });

  test("starts with no components when nothing is stored", async () => {
    const { runtime, fake, error } = await init(undefined);

    expect(error).toBeUndefined();
    expect(runtime.getConfig()).toEqual({ logLevel: "info" });
    expect(fake.calls).toEqual([]);
  });

  test("a stored logLevel is ignored with one warning", async () => {
    const { runtime, fake } = await init({ logLevel: "debug" }, Level.WARN);

    expect(runtime.getConfig().logLevel).toBe("warn");
    expect(fake.calls.filter(([method]) => method === "warn")).toEqual([
      [
        "warn",
        "Ignoring logLevel in the runtime config: the runtime uses the cli log level (--log-level)\n",
      ],
    ]);
  });

  test.each([
    [Level.DEBUG, "debug"],
    [Level.INFO, "info"],
    [Level.WARN, "warn"],
    [Level.ERROR, "error"],
  ])(
    "printer level %p sets the runtime log level %p",
    async (level, logLevel) => {
      const { runtime } = await init({}, level);

      expect(runtime.getConfig().logLevel).toBe(logLevel as "debug");
    },
  );

  test("runtime log messages below the cli level are not printed", async () => {
    const { runtime, fake } = await init({}, Level.WARN);
    let invoked = false;

    runtime.logger.debug(() => {
      invoked = true;
      return "lazy";
    });
    runtime.logger.info("info");
    runtime.logger.warn("warn");
    await runtime.dispose();
    await fake.printerService.print("");

    expect(invoked).toBe(false);
    expect(fake.calls.map(([method]) => method)).toEqual(["warn", "print"]);
  });

  test.each([
    [{ components: "not an object" }, "'components' must be a plain object"],
    [
      { components: { store: { size: Number.POSITIVE_INFINITY } } },
      "components.store.size",
    ],
    ["not an object", "must be a plain object"],
  ])("an invalid config %p throws naming the value", async (stored, named) => {
    const { runtime, tasks, error } = await init(stored);

    expect(error?.message).toStartWith("Invalid runtime config: ");
    expect(error?.message).toContain(named);
    expect(error?.cause).toBeInstanceOf(TypeError);
    expect(runtime.getConfig()).toEqual({});
    expect(tasks).toEqual([]);
  });

  test("the shutdown task disposes registered components and flushes pending writes", async () => {
    const disposed: string[] = [];
    const { runtime, fake, tasks } = await init({});
    runtime.registerComponent(
      "a",
      { config: {}, dispose: () => void disposed.push("a") },
      "datastore",
    );
    runtime.registerComponent(
      "b",
      {
        config: {},
        dispose: () => Promise.resolve().then(() => void disposed.push("b")),
      },
      "dataModel",
    );
    runtime.output.write("result");

    expect(tasks.map(({ id, priority }) => [id, priority])).toEqual([
      ["runtime-dispose", 10],
    ]);
    await tasks[0]!.run();

    expect(disposed).toEqual(["b", "a"]);
    expect(fake.calls).toEqual([["print", "result"]]);
  });
});

describe("Runtime service in the cli", () => {
  const originalArgv = process.argv;
  const originalHome = process.env["HOME"];
  let home: string;

  beforeEach(() => {
    home = mkdtempSync(path.join(tmpdir(), "flowscripter-runtime-"));
    process.env["HOME"] = home;
  });

  afterEach(() => {
    process.argv = originalArgv;
    if (originalHome === undefined) {
      delete process.env["HOME"];
    } else {
      process.env["HOME"] = originalHome;
    }
    rmSync(home, { recursive: true, force: true });
  });

  async function run(command: SubCommand, ...args: string[]) {
    let stdout = "";
    let stderr = "";
    let exitCode: number | undefined;
    const decode = (chunk: unknown) =>
      typeof chunk === "string"
        ? chunk
        : new TextDecoder().decode(chunk as Uint8Array);
    const out = spyOn(process.stdout, "write").mockImplementation((chunk) => {
      stdout += decode(chunk);
      return true;
    });
    const err = spyOn(process.stderr, "write").mockImplementation((chunk) => {
      stderr += decode(chunk);
      return true;
    });
    const exit = spyOn(process, "exit").mockImplementation((code) => {
      exitCode = Number(code);
      throw new Error("exit");
    });
    process.argv = [process.execPath, "index.ts", command.name, ...args];
    try {
      await expect(
        launchMultiCommandCLI(
          [command],
          "test",
          "flowscripter",
          "1.0.0",
          [new RuntimeServiceProvider(60)],
          {
            configFileSupportEnabled: true,
            configFormat: yamlFormat,
            keyValueServiceEnabled: true,
          },
        ),
      ).rejects.toThrow("exit");
    } finally {
      out.mockRestore();
      err.mockRestore();
      exit.mockRestore();
    }
    return { exitCode, stdout, stderr };
  }

  test("commands share one runtime whose output and log messages reach stdout and stderr", async () => {
    writeFileSync(
      path.join(home, ".flowscripter.yaml"),
      'key-values:\n  services:\n    "@flowscripter/cli/runtime-service":\n      config:\n' +
        "        components:\n          store:\n            path: /data\n",
    );
    const seen: unknown[] = [];
    const probe: SubCommand = {
      name: "probe",
      description: "Use the runtime",
      options: [],
      positionals: [],
      execute: (context: Context) => {
        const runtime = context.getServiceById(RUNTIME_SERVICE_ID) as Runtime;
        seen.push(runtime === context.getServiceById(RUNTIME_SERVICE_ID));
        runtime.registerComponent("store", { config: {} }, "datastore");
        seen.push(runtime.getComponentConfig("store"));
        runtime.output.write({ answer: 42 });
        runtime.logger.warn("runtime warning", { handle: "store" });
        runtime.logger.info("runtime info");
        return Promise.resolve();
      },
    };

    const { exitCode, stdout, stderr } = await run(probe, "--log-level=WARN");

    expect(exitCode).toBe(0);
    expect(seen).toEqual([true, { path: "/data" }]);
    expect(stdout).toContain('{\n  "answer": 42\n}\n');
    expect(stderr).toContain('runtime warning handle="store"');
    expect(stderr).not.toContain("runtime info");
    // Disposal on exit is not checked here: the framework runs its shutdown tasks only once per
    // process, and other test files have already done so. The unit tests above cover the task.
  });
});
