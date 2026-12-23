import type { PrinterService } from "@flowscripter/dynamic-cli-framework";
import type { Output, StructuredValue } from "@flowscripter/plugin-api";

/**
 * A runtime {@link Output} which prints to stdout through a {@link PrinterService}. A string is
 * printed as is, any other value as JSON indented by two spaces.
 *
 * Values are dropped until {@link bind} is called. Writes are queued in call order, and
 * {@link flush} resolves once all queued writes have finished.
 */
export default class PrinterOutput implements Output {
  #printerService: PrinterService | undefined;
  #pending: Promise<void> = Promise.resolve();

  bind(printerService: PrinterService): void {
    this.#printerService = printerService;
  }

  flush(): Promise<void> {
    return this.#pending;
  }

  write(value: string | StructuredValue): void {
    const printerService = this.#printerService;
    if (printerService === undefined) {
      return;
    }
    const text =
      typeof value === "string" ? value : `${JSON.stringify(value, null, 2)}\n`;
    this.#pending = this.#pending
      .then(() => printerService.print(text))
      .catch(() => undefined);
  }
}
