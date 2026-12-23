import { describe, expect, test } from "bun:test";
import type { PrinterService } from "@flowscripter/dynamic-cli-framework";
import PrinterOutput from "../../src/runtime/PrinterOutput.ts";
import { createFakePrinter } from "./fake_printer.ts";

function setup() {
  const fake = createFakePrinter();
  const output = new PrinterOutput();
  output.bind(fake.printerService);
  return { fake, output };
}

describe("PrinterOutput", () => {
  test("a string is printed as is", async () => {
    const { fake, output } = setup();

    output.write("plain text");
    await output.flush();

    expect(fake.calls).toEqual([["print", "plain text"]]);
  });

  test("structured values are printed as JSON indented by two spaces", async () => {
    const { fake, output } = setup();

    output.write({
      name: "x",
      items: [1, "a"],
      nested: { ok: true, none: null },
    });
    output.write([1, 2]);
    output.write(42);
    output.write(false);
    output.write(null);
    await output.flush();

    expect(fake.calls.map(([, message]) => message)).toEqual([
      '{\n  "name": "x",\n  "items": [\n    1,\n    "a"\n  ],\n  "nested": {\n    "ok": true,\n    "none": null\n  }\n}\n',
      "[\n  1,\n  2\n]\n",
      "42\n",
      "false\n",
      "null\n",
    ]);
  });

  test("writes are printed in order even when earlier prints are slower", async () => {
    const printed: string[] = [];
    const printerService = {
      print: (message: string) =>
        new Promise<void>((resolve) => {
          setTimeout(
            () => {
              printed.push(message);
              resolve();
            },
            message === "first" ? 20 : 0,
          );
        }),
    } as unknown as PrinterService;
    const output = new PrinterOutput();
    output.bind(printerService);

    output.write("first");
    output.write("second");
    output.write("third");
    await output.flush();

    expect(printed).toEqual(["first", "second", "third"]);
  });

  test("a rejected print does not stop later writes", async () => {
    const printed: string[] = [];
    const printerService = {
      print: (message: string) => {
        if (message === "bad") {
          return Promise.reject(new Error("closed"));
        }
        printed.push(message);
        return Promise.resolve();
      },
    } as unknown as PrinterService;
    const output = new PrinterOutput();
    output.bind(printerService);

    output.write("bad");
    output.write("good");
    await output.flush();

    expect(printed).toEqual(["good"]);
  });
});
