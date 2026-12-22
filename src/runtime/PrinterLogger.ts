import {
  Level,
  type PrinterService,
} from "@flowscripter/dynamic-cli-framework";
import type { LogFields, Logger } from "@flowscripter/plugin-api";

function formatFields(fields: LogFields | undefined): string {
  if (fields === undefined) {
    return "";
  }
  return Object.entries(fields)
    .map(([key, value]) => ` ${key}=${JSON.stringify(value)}`)
    .join("");
}

function formatCause(cause: unknown): string {
  try {
    return Bun.inspect(cause);
  } catch {
    return String(cause);
  }
}

/**
 * A runtime {@link Logger} which writes through a {@link PrinterService}.
 *
 * Messages are dropped until {@link bind} is called. Writes are queued in call order, and
 * {@link flush} resolves once all queued writes have finished.
 */
export default class PrinterLogger implements Logger {
  #printerService: PrinterService | undefined;
  #pending: Promise<void> = Promise.resolve();

  bind(printerService: PrinterService): void {
    this.#printerService = printerService;
  }

  flush(): Promise<void> {
    return this.#pending;
  }

  #enqueue(write: (printerService: PrinterService) => Promise<void>): void {
    const printerService = this.#printerService;
    if (printerService === undefined) {
      return;
    }
    this.#pending = this.#pending
      .then(() => write(printerService))
      .catch(() => undefined);
  }

  debug(message: string | (() => string), fields?: LogFields): void {
    if (this.#printerService?.getLevel() !== Level.DEBUG) {
      return;
    }
    const text = typeof message === "function" ? message() : message;
    this.#enqueue((printerService) =>
      printerService.debug(`${text}${formatFields(fields)}\n`),
    );
  }

  info(message: string, fields?: LogFields): void {
    this.#enqueue((printerService) =>
      printerService.info(`${message}${formatFields(fields)}\n`),
    );
  }

  warn(message: string, fields?: LogFields): void {
    this.#enqueue((printerService) =>
      printerService.warn(`${message}${formatFields(fields)}\n`),
    );
  }

  error(message: string, fields?: LogFields, cause?: unknown): void {
    const text = `${message}${formatFields(fields)}${cause === undefined ? "" : `\n${formatCause(cause)}`}`;
    this.#enqueue((printerService) => printerService.error(`${text}\n`));
  }
}
