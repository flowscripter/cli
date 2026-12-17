import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import process from "node:process";
import { afterEach, beforeEach, describe, expect, spyOn, test } from "bun:test";
import { cli } from "../src/cli.ts";

describe("CLI config file", () => {
  const originalArgv = process.argv;
  const originalHome = process.env["HOME"];
  let home: string;
  let yamlFile: string;

  beforeEach(() => {
    home = mkdtempSync(path.join(tmpdir(), "flowscripter-cli-"));
    yamlFile = path.join(home, ".flowscripter.yaml");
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

  async function run(...args: string[]): Promise<number | undefined> {
    let exitCode: number | undefined;
    const exit = spyOn(process, "exit").mockImplementation((code) => {
      exitCode = Number(code);
      throw new Error("exit");
    });
    process.argv = [process.execPath, "index.ts", ...args];
    try {
      await expect(cli()).rejects.toThrow("exit");
    } finally {
      exit.mockRestore();
    }
    return exitCode;
  }

  test("is written as YAML to ~/.flowscripter.yaml", async () => {
    expect(await run("config:set", "--command", "log-level", "--value", "ERROR")).toBe(0);

    expect(readFileSync(yamlFile, "utf-8")).toBe("defaults:\n  log-level: ERROR\n");
  });

  test("keeps existing YAML values and comments when updated", async () => {
    writeFileSync(yamlFile, "# my settings\ndefaults:\n  theme: dark # easier to read\n");

    expect(await run("config:set", "--command", "log-level", "--value", "ERROR")).toBe(0);

    expect(readFileSync(yamlFile, "utf-8")).toBe(
      "# my settings\ndefaults:\n  theme: dark # easier to read\n  log-level: ERROR\n",
    );
  });

  test("fails when the YAML is invalid", async () => {
    writeFileSync(yamlFile, "defaults: [\n");

    expect(await run("config:get")).not.toBe(0);
  });

  test("ignores a JSON file", async () => {
    const jsonFile = path.join(home, ".flowscripter.json");
    writeFileSync(jsonFile, "not valid");

    expect(await run("config:get")).toBe(0);

    expect(readFileSync(jsonFile, "utf-8")).toBe("not valid");
    expect(existsSync(yamlFile)).toBe(false);
  });
});
