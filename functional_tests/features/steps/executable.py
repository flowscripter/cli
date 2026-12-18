import json
import os

from behave import given, when, then


@given('a home directory file "{name}" containing')
def step_impl(context, name):
    with open(os.path.join(context.home, name), 'w', encoding='utf-8') as file:
        file.write(context.text)


@when('the executable is launched')
def step_impl(context):
    context.pexpect_wrapper.start()


@when('the executable is launched with "{args}"')
def step_impl(context, args):
    context.pexpect_wrapper.start(args.split())


@then('the executable should complete successfully')
def step_impl(context):
    context.pexpect_wrapper.expect_eof()
    status = context.pexpect_wrapper.complete()
    assert status == 0, 'unexpected exit status: {}'.format(status)


@then('the executable should have output "{message}"')
def step_impl(context, message):
    context.pexpect_wrapper.expect(message)


@then('the executable should not have output "{message}"')
def step_impl(context, message):
    context.pexpect_wrapper.expect_absent(message)


@then('the executable should have output the package version')
def step_impl(context):
    package_json = os.path.join(os.path.dirname(__file__), '..', '..', '..', 'package.json')
    with open(package_json, encoding='utf-8') as file:
        version = json.load(file)['version']
    context.pexpect_wrapper.expect(version)
