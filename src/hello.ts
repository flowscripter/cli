import {
  PRINTER_SERVICE_ID,
  type Context,
  type PrinterService,
  type SubCommand,
} from "@flowscripter/dynamic-cli-framework";

/**
 * Prints a greeting.
 */
const hello: SubCommand = {
  name: "hello",
  description: "Print a greeting",
  options: [],
  positionals: [],
  execute: async (context: Context): Promise<void> => {
    const printerService = context.getServiceById(
      PRINTER_SERVICE_ID,
    ) as PrinterService;
    await printerService.print("Hello\n");
  },
};

export default hello;
