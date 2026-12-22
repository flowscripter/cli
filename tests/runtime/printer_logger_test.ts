import { describe, expect, test } from "bun:test";
import { Level } from "@flowscripter/dynamic-cli-framework";
import PrinterLogger from "../../src/runtime/PrinterLogger.ts";
import { createFakePrinter } from "./fake_printer.ts";

function setup(level = Level.INFO) {
  const fake = createFakePrinter(level);
  const logger = new PrinterLogger();
  logger.bind(fake.printerService);
  return { fake, logger };
}

describe("PrinterLogger", () => {
  test("each level calls the matching PrinterService method", async () => {
    const { fake, logger } = setup(Level.DEBUG);

    logger.debug("d");
    logger.info("i");
    logger.warn("w");
    logger.error("e");
    await logger.flush();

    expect(fake.calls).toEqual([
      ["debug", "d\n"],
      ["info", "i\n"],
      ["warn", "w\n"],
      ["error", "e\n"],
    ]);
  });

  test("fields are appended as JSON values", async () => {
    const { fake, logger } = setup();

    logger.info("loaded", {
      handle: "x",
      count: 2,
      tags: ["a"],
      nested: { ok: true },
    });
    await logger.flush();

    expect(fake.calls).toEqual([
      ["info", 'loaded handle="x" count=2 tags=["a"] nested={"ok":true}\n'],
    ]);
  });

  test("an Error cause is printed with its name, message and stack", async () => {
    const { fake, logger } = setup();

    logger.error("failed", { handle: "x" }, new TypeError("bad value"));
    await logger.flush();

    const [method, message] = fake.calls[0]!;
    expect(method).toBe("error");
    expect(message).toStartWith('failed handle="x"\n');
    expect(message).toContain("TypeError");
    expect(message).toContain("bad value");
    expect(message).toContain("printer_logger_test.ts");
    expect(message).not.toMatch(/^\{\}$/m);
  });

  test("a circular Error cause is printed without throwing", async () => {
    const { fake, logger } = setup();
    const cause = new Error("loop") as Error & { self?: unknown };
    cause.self = cause;

    expect(() => logger.error("failed", undefined, cause)).not.toThrow();
    await logger.flush();

    expect(fake.calls[0]![1]).toContain("loop");
    expect(fake.calls[0]![1]).not.toMatch(/^\{\}$/m);
  });

  test("a non-Error cause is printed", async () => {
    const { fake, logger } = setup();

    logger.error("failed", undefined, "plain reason");
    logger.error("failed", undefined, { code: 7 });
    await logger.flush();

    expect(fake.calls[0]![1]).toContain("plain reason");
    expect(fake.calls[1]![1]).toContain("code: 7");
  });

  test("a cause the renderer can't inspect falls back to String()", async () => {
    const { fake, logger } = setup();
    const cause = new Proxy(
      {},
      {
        get: (_target, key) =>
          key === Symbol.toPrimitive ? () => "fallback" : undefined,
        getPrototypeOf: () => {
          throw new Error("no inspect");
        },
        ownKeys: () => {
          throw new Error("no inspect");
        },
      },
    );

    expect(() => logger.error("failed", undefined, cause)).not.toThrow();
    await logger.flush();

    expect(fake.calls[0]![1]).toStartWith("failed\n");
  });

  test.each([Level.INFO, Level.WARN, Level.ERROR])(
    "a lazy debug message is not resolved at level %p",
    async (level) => {
      const { fake, logger } = setup(level);
      let invoked = false;

      logger.debug(() => {
        invoked = true;
        return "lazy";
      });
      await logger.flush();

      expect(invoked).toBe(false);
      expect(fake.calls).toEqual([]);
    },
  );

  test("a lazy debug message is resolved at DEBUG", async () => {
    const { fake, logger } = setup(Level.DEBUG);

    logger.debug(() => "lazy", { n: 1 });
    await logger.flush();

    expect(fake.calls).toEqual([["debug", "lazy n=1\n"]]);
  });

  test("messages before bind are dropped", async () => {
    const fake = createFakePrinter();
    const logger = new PrinterLogger();

    logger.info("early");
    logger.bind(fake.printerService);
    logger.info("late");
    await logger.flush();

    expect(fake.calls).toEqual([["info", "late\n"]]);
  });

  test("a rejected write does not stop later writes", async () => {
    const fake = createFakePrinter();
    let first = true;
    fake.printerService.info = (message: string) => {
      if (first) {
        first = false;
        return Promise.reject(new Error("closed"));
      }
      fake.calls.push(["info", message]);
      return Promise.resolve();
    };
    const logger = new PrinterLogger();
    logger.bind(fake.printerService);

    logger.info("one");
    logger.info("two");
    await logger.flush();

    expect(fake.calls).toEqual([["info", "two\n"]]);
  });
});
