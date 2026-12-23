import { describe, expect, test } from "bun:test";
import {
  type Context,
  PRINTER_SERVICE_ID,
} from "@flowscripter/dynamic-cli-framework";
import UpgradeLinksServiceProvider from "../../src/upgrade/UpgradeLinksServiceProvider.ts";
import { upgradeMessageLines } from "../../src/upgrade/links.ts";

function contextWithPrinter(hyperlinksEnabled: boolean): Context {
  const printerService = {
    hyperlinksEnabled,
    hyperlink: (text: string, url: string) =>
      printerService.hyperlinksEnabled
        ? `\u001b]8;;${url}\u0007${text}\u001b]8;;\u0007`
        : `${text}: ${url}`,
  };
  return {
    getServiceById: (id: string) =>
      id === PRINTER_SERVICE_ID ? printerService : undefined,
  } as unknown as Context;
}

describe("UpgradeLinksServiceProvider", () => {
  test("provides no service object or commands", async () => {
    const provider = new UpgradeLinksServiceProvider(70);
    expect(await provider.getServiceInfo({} as never)).toEqual({
      commands: [],
    });
  });

  test("lines are plain before the service is initialised", () => {
    const provider = new UpgradeLinksServiceProvider(70);
    expect(provider.upgradeMessageLines("1.3.0", "1.4.0")).toEqual(
      upgradeMessageLines("1.3.0", "1.4.0"),
    );
  });

  test("URLs are hyperlinked through the printer service", async () => {
    const provider = new UpgradeLinksServiceProvider(70);
    await provider.initService(contextWithPrinter(true));
    const url = "https://github.com/flowscripter/cli/releases/tag/v1.4.0";
    expect(provider.upgradeMessageLines("1.3.0", "1.4.0")[1]).toBe(
      `What's new: \u001b]8;;${url}\u0007${url}\u001b]8;;\u0007`,
    );
  });

  test("URLs stay plain when the printer service has hyperlinks disabled", async () => {
    const provider = new UpgradeLinksServiceProvider(70);
    await provider.initService(contextWithPrinter(false));
    expect(provider.upgradeMessageLines("1.3.0", "1.4.0")).toEqual(
      upgradeMessageLines("1.3.0", "1.4.0"),
    );
  });
});
