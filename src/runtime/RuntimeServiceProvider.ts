import {
  type CLIConfig,
  type Context,
  type KeyValueService,
  KEY_VALUE_SERVICE_ID,
  Level,
  PRINTER_SERVICE_ID,
  type PrinterService,
  type ServiceInfo,
  type ServiceProvider,
  SHUTDOWN_SERVICE_ID,
  type ShutdownService,
} from "@flowscripter/dynamic-cli-framework";
import type { LogLevel } from "@flowscripter/plugin-api";
import {
  createRuntime,
  type Runtime,
  type RuntimeConfig,
} from "@flowscripter/runtime";
import PrinterLogger from "./PrinterLogger.ts";
import PrinterOutput from "./PrinterOutput.ts";

/**
 * The ID of the runtime service. `context.getServiceById(RUNTIME_SERVICE_ID)` returns the one
 * `Runtime` from `@flowscripter/runtime` for the process.
 */
export const RUNTIME_SERVICE_ID = "@flowscripter/cli/runtime-service";

/**
 * The scoped key-value key holding the stored runtime config.
 */
export const RUNTIME_CONFIG_KEY = "config";

/**
 * Runs before the key-value flush (-100) and the framework's cleanup tasks (0), so components
 * can still log while they are disposed.
 */
export const RUNTIME_DISPOSE_SHUTDOWN_TASK_PRIORITY = 10;

const LOG_LEVELS: Record<Level, LogLevel> = {
  [Level.DEBUG]: "debug",
  [Level.INFO]: "info",
  [Level.WARN]: "warn",
  [Level.ERROR]: "error",
};

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * Provides the runtime as a service. Runtime log messages and output go through the
 * {@link PrinterService}, the runtime log level follows the cli log level, and the runtime config
 * is read from the service's scoped {@link KeyValueService} key {@link RUNTIME_CONFIG_KEY}.
 */
export default class RuntimeServiceProvider implements ServiceProvider {
  readonly serviceId = RUNTIME_SERVICE_ID;
  readonly #logger = new PrinterLogger();
  readonly #output = new PrinterOutput();
  readonly #runtime: Runtime;

  /**
   * @param servicePriority must be lower than the printer and key-value services' priorities.
   */
  public constructor(readonly servicePriority: number) {
    this.#runtime = createRuntime({
      logger: this.#logger,
      output: this.#output,
    });
  }

  public getServiceInfo(_cliConfig: CLIConfig): Promise<ServiceInfo> {
    return Promise.resolve({ service: this.#runtime, commands: [] });
  }

  public async initService(context: Context): Promise<void> {
    const printerService = context.getServiceById(
      PRINTER_SERVICE_ID,
    ) as PrinterService;
    this.#logger.bind(printerService);
    this.#output.bind(printerService);

    let stored: unknown = {};
    if (context.doesServiceExist(KEY_VALUE_SERVICE_ID)) {
      const keyValueService = context.getServiceById(
        KEY_VALUE_SERVICE_ID,
      ) as KeyValueService;
      if (await keyValueService.has(RUNTIME_CONFIG_KEY)) {
        stored = await keyValueService.get(RUNTIME_CONFIG_KEY);
      }
    }
    if (isPlainObject(stored) && "logLevel" in stored) {
      const { logLevel: _ignored, ...rest } = stored;
      stored = rest;
      await printerService.warn(
        "Ignoring logLevel in the runtime config: the runtime uses the cli log level (--log-level)\n",
      );
    }
    const config = isPlainObject(stored)
      ? { ...stored, logLevel: LOG_LEVELS[printerService.getLevel()] }
      : stored;
    try {
      this.#runtime.updateConfig(config as RuntimeConfig);
    } catch (error) {
      if (error instanceof TypeError) {
        throw new Error(`Invalid runtime config: ${error.message}`, {
          cause: error,
        });
      }
      throw error;
    }

    if (context.doesServiceExist(SHUTDOWN_SERVICE_ID)) {
      (
        context.getServiceById(SHUTDOWN_SERVICE_ID) as ShutdownService
      ).registerTask({
        id: "runtime-dispose",
        priority: RUNTIME_DISPOSE_SHUTDOWN_TASK_PRIORITY,
        run: async () => {
          await this.#runtime.dispose();
          await Promise.all([this.#logger.flush(), this.#output.flush()]);
        },
      });
    }
  }
}
