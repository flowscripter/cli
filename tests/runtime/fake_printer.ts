import {
  Level,
  type PrinterService,
} from "@flowscripter/dynamic-cli-framework";

export interface FakePrinter {
  readonly printerService: PrinterService;
  readonly calls: Array<[string, string]>;
  level: Level;
}

export function createFakePrinter(level = Level.INFO): FakePrinter {
  const fake = { calls: [] as Array<[string, string]>, level } as FakePrinter;
  const record = (method: string) => (message: string) => {
    fake.calls.push([method, message]);
    return Promise.resolve();
  };
  (fake as { printerService: PrinterService }).printerService = {
    getLevel: () => fake.level,
    print: record("print"),
    debug: record("debug"),
    info: record("info"),
    warn: record("warn"),
    error: record("error"),
  } as unknown as PrinterService;
  return fake;
}
