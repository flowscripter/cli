import { describe, expect, mock, test } from "bun:test";
import type { Context } from "@flowscripter/dynamic-cli-framework";
import hello from "../src/hello.ts";

describe("Hello Tests", () => {
  test("Prints a greeting", async () => {
    const print = mock(async () => {});
    const context = { getServiceById: () => ({ print }) } as unknown as Context;

    await hello.execute(context, {});

    expect(print).toHaveBeenCalledWith("Hello\n");
  });
});
