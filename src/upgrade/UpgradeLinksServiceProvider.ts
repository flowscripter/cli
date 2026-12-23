import {
  type CLIConfig,
  type Context,
  PRINTER_SERVICE_ID,
  type PrinterService,
  type ServiceInfo,
  type ServiceProvider,
} from "@flowscripter/dynamic-cli-framework";
import { upgradeMessageLines } from "./links.ts";

/**
 * The ID of the upgrade links service provider. It provides no service object.
 */
export const UPGRADE_LINKS_SERVICE_ID =
  "@flowscripter/cli/upgrade-links-service";

/**
 * Holds the {@link PrinterService} so the upgrade links can be printed as hyperlinks. Pass its
 * {@link upgradeMessageLines} as the framework's `upgradeMessageLines` option; the framework calls it
 * only after every service is initialised.
 */
export default class UpgradeLinksServiceProvider implements ServiceProvider {
  readonly serviceId = UPGRADE_LINKS_SERVICE_ID;
  #printerService: PrinterService | undefined;

  /**
   * @param servicePriority must be lower than the printer service's priority.
   */
  public constructor(readonly servicePriority: number) {}

  public getServiceInfo(_cliConfig: CLIConfig): Promise<ServiceInfo> {
    return Promise.resolve({ commands: [] });
  }

  public initService(context: Context): Promise<void> {
    this.#printerService = context.getServiceById(
      PRINTER_SERVICE_ID,
    ) as PrinterService;
    return Promise.resolve();
  }

  /**
   * The upgrade message lines, with each URL wrapped by {@link PrinterService.hyperlink} when the
   * printer service has hyperlinks enabled. Otherwise, and before {@link initService}, the URLs are
   * plain text.
   */
  public readonly upgradeMessageLines = (
    oldVersion: string,
    newVersion: string,
  ): ReadonlyArray<string> =>
    upgradeMessageLines(oldVersion, newVersion, (text, url) =>
      // With hyperlinks disabled the printer service's hyperlink returns `text: url`, so keep the
      // plain text instead.
      this.#printerService?.hyperlinksEnabled
        ? this.#printerService.hyperlink(text, url)
        : text,
    );
}
