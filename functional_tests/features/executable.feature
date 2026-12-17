Feature: Executable

  Scenario: Executable success
    When the executable is launched
    Then the executable should complete successfully
    And the executable should have output "Hello"

  Scenario: YAML config file is read
    Given a home directory file ".flowscripter.yaml" containing
      """
      # a comment
      defaults:
        log-level: ERROR
      """
    When the executable is launched with "config:get"
    Then the executable should complete successfully
    And the executable should have output "= "ERROR""

  Scenario: JSON config file is not read
    Given a home directory file ".flowscripter.json" containing
      """
      {"defaults": {"log-level": "ERROR"}}
      """
    When the executable is launched with "config:get"
    Then the executable should complete successfully
    And the executable should not have output "= "ERROR""
