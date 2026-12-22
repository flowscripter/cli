import json
import os
import stat
import time

from behave import given, then

UPGRADE_SERVICE_ID = '@flowscripter/dynamic-cli-framework/upgrade-service'


def package_version():
    package_json = os.path.join(os.path.dirname(__file__), '..', '..', '..', 'package.json')
    with open(package_json, encoding='utf-8') as file:
        return json.load(file)['version']


def next_minor(version):
    major, minor, _ = version.split('.')
    return '{}.{}.0'.format(major, int(minor) + 1)


def substitute(context, text):
    return text.replace('<old>', context.old_version).replace('<new>', context.new_version)


@given('a stub "{name}" on PATH')
def step_impl(context, name):
    context.stub_dir = os.path.join(context.home, 'stub-bin')
    os.makedirs(context.stub_dir, exist_ok=True)
    path = os.path.join(context.stub_dir, name)
    with open(path, 'w', encoding='utf-8') as file:
        file.write('#!/bin/sh\nexit 0\n')
    os.chmod(path, os.stat(path).st_mode | stat.S_IXUSR | stat.S_IXGRP | stat.S_IXOTH)


def seed_latest_version(context, version):
    context.old_version = package_version()
    context.new_version = version
    # The upgrade service trusts a cached latest version for 24 hours, so checkedAt must be current.
    cached = {'version': version, 'checkedAt': int(time.time() * 1000)}
    config = {'key-values': {'services': {UPGRADE_SERVICE_ID: {'latest-version:linux-script': cached}}}}
    with open(os.path.join(context.home, '.flowscripter.yaml'), 'w', encoding='utf-8') as file:
        # JSON is valid YAML
        json.dump(config, file)


@given('the latest linux-script version is cached as the next minor version')
def step_impl(context):
    seed_latest_version(context, next_minor(package_version()))


@given('the latest linux-script version is cached as the current version')
def step_impl(context):
    seed_latest_version(context, package_version())


@then('stdout should contain the line "{line}"')
def step_impl(context, line):
    expected = substitute(context, line)
    lines = context.result.stdout.splitlines()
    assert expected in lines, 'expected line {} in stdout:\n{}'.format(expected, context.result.stdout)


@given('the environment variable "{name}" is "{value}"')
def step_impl(context, name, value):
    context.extra_env = {**getattr(context, 'extra_env', {}), name: value}


@then('stdout should contain a "{label}" line hyperlinked to "{url}"')
def step_impl(context, label, url):
    url = substitute(context, url)
    expected = '{}\x1b]8;;{}\x07{}\x1b]8;;\x07'.format(label, url, url)
    lines = context.result.stdout.splitlines()
    assert expected in lines, 'expected line {!r} in stdout:\n{!r}'.format(expected, context.result.stdout)


@then('each link line follows a blank line')
def step_impl(context):
    lines = context.result.stdout.splitlines()
    for prefix in ("What's new: ", 'Commit log: ', 'Report a bug: '):
        index = next(i for i, line in enumerate(lines) if line.startswith(prefix))
        assert index > 0 and lines[index - 1] == '', \
            'expected a blank line before {!r} in stdout:\n{}'.format(prefix, context.result.stdout)


@then('stdout should contain the upgraded line')
def step_impl(context):
    expected = substitute(context, 'flowscripter upgraded (<old> -> <new>)')
    assert expected in context.result.stdout, \
        'expected {} in stdout:\n{}'.format(expected, context.result.stdout)
