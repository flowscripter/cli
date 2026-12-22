@linux
Feature: Upgrade

  Scenario Outline: A successful upgrade prints the release links
    Given a stub "curl" on PATH
    And the latest linux-script version is cached as the next minor version
    When the executable is run with "<args>"
    Then the run should exit with status 0
    And stdout should contain the upgraded line
    And stdout should contain the line "What's new: https://github.com/flowscripter/cli/releases/tag/v<new>"
    And stdout should contain the line "Commit log: https://github.com/flowscripter/cli/compare/v<old>...v<new>"
    And stdout should contain the line "Report a bug: https://github.com/flowscripter/cli/issues/new?template=bug.yml"

    Examples:
      | args                                             |
      | upgrade --install-method linux-script            |
      | --no-color upgrade --install-method linux-script |

  Scenario: No links are printed when already up to date
    Given a stub "curl" on PATH
    And the latest linux-script version is cached as the current version
    When the executable is run with "upgrade --install-method linux-script"
    Then the run should exit with status 0
    And stdout should contain "already up to date"
    And stdout should not contain "What's new"
    And stdout should not contain "Commit log"
    And stdout should not contain "Report a bug"
