Feature: Runtime service

  Scenario: An unknown runtime config key is warned about on stderr
    Given a home directory file ".flowscripter.yaml" containing
      """
      key-values:
        services:
          "@flowscripter/cli/runtime-service":
            config:
              unknownKey: 1
      """
    When the executable is run
    Then the run should exit with status 0
    And stderr should contain "Ignoring unknown runtime config keys keys=["unknownKey"]"
    And stdout should not contain "Ignoring unknown runtime config keys"

  Scenario: The cli log level filters runtime warnings
    Given a home directory file ".flowscripter.yaml" containing
      """
      key-values:
        services:
          "@flowscripter/cli/runtime-service":
            config:
              unknownKey: 1
      """
    When the executable is run with "--log-level=ERROR"
    Then the run should exit with status 0
    And stderr should not contain "Ignoring unknown runtime config keys"

  Scenario: A stored logLevel is ignored with a warning
    Given a home directory file ".flowscripter.yaml" containing
      """
      key-values:
        services:
          "@flowscripter/cli/runtime-service":
            config:
              logLevel: debug
      """
    When the executable is run
    Then the run should exit with status 0
    And stderr should contain "Ignoring logLevel in the runtime config"

  Scenario: An invalid runtime config stops the cli
    Given a home directory file ".flowscripter.yaml" containing
      """
      key-values:
        services:
          "@flowscripter/cli/runtime-service":
            config:
              components:
                store:
                  size: .inf
      """
    When the executable is run
    Then the run should exit with a non-zero status
    And the run output should contain "Invalid runtime config: Config value at components.store.size must be a finite number"
