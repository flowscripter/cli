Feature: Component plugins

  Scenario: An installed component plugin that fails to create is skipped with an error
    Given a home directory file ".flowscripter/plugins/node_modules/@test/broken/package.json" containing
      """
      {
        "name": "@test/broken",
        "version": "1.0.0",
        "type": "module",
        "main": "index.js",
        "flowscripter-plugin": { "extensionPoints": ["FLOWSCRIPTER_DATASTORE"] }
      }
      """
    And a home directory file ".flowscripter/plugins/node_modules/@test/broken/index.js" containing
      """
      export default {
        extensionDescriptors: [{
          extensionPoint: "FLOWSCRIPTER_DATASTORE",
          factory: { create: async () => ({ create: async () => { throw new Error("boom"); } }) },
        }],
      };
      """
    When the executable is run
    Then the run should exit with status 0
    And stderr should contain "Component failed to load, skipping"
    And stderr should contain "@test/broken"

  Scenario: No installed plugins starts without component messages
    When the executable is run
    Then the run should exit with status 0
    And stderr should not contain "Component failed to load"
