import json
import os
import subprocess

from behave import given, when, then


@given('a home directory file "{name}" containing')
def step_impl(context, name):
    path = os.path.join(context.home, name)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, 'w', encoding='utf-8') as file:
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


def run_executable(context, args):
    env = {**os.environ, 'HOME': context.home, 'USERPROFILE': context.home}
    stub_dir = getattr(context, 'stub_dir', None)
    if stub_dir:
        env['PATH'] = stub_dir + os.pathsep + env['PATH']
    env.update(getattr(context, 'extra_env', {}))
    context.result = subprocess.run([os.environ.get('EXECUTABLE'), *args],
                                    capture_output=True, encoding='utf-8', env=env)


@when('the executable is run')
def step_impl(context):
    run_executable(context, [])


@when('the executable is run with "{args}"')
def step_impl(context, args):
    run_executable(context, args.split())


@then('the run should exit with status {status:d}')
def step_impl(context, status):
    assert context.result.returncode == status, \
        'unexpected exit status: {}\n{}'.format(context.result.returncode, context.result.stderr)


@then('the run should exit with a non-zero status')
def step_impl(context):
    assert context.result.returncode != 0, 'unexpected exit status 0'


@then('stderr should contain "{message}"')
def step_impl(context, message):
    assert message in context.result.stderr, \
        'expected {} in stderr:\n{}'.format(message, context.result.stderr)


@then('stderr should not contain "{message}"')
def step_impl(context, message):
    assert message not in context.result.stderr, \
        'unexpected {} in stderr:\n{}'.format(message, context.result.stderr)


@then('stdout should not contain "{message}"')
def step_impl(context, message):
    assert message not in context.result.stdout, \
        'unexpected {} in stdout:\n{}'.format(message, context.result.stdout)


@then('the run output should contain "{message}"')
def step_impl(context, message):
    output = context.result.stdout + context.result.stderr
    assert message in output, 'expected {} in output:\n{}'.format(message, output)


@then('stdout should contain "{message}"')
def step_impl(context, message):
    assert message in context.result.stdout, \
        'expected {} in stdout:\n{}'.format(message, context.result.stdout)
