import os

from pexpect.popen_spawn import PopenSpawn
from pexpect import EOF
import logging
log = logging.getLogger("pexpect_wrapper")


class PExpectWrapper:

    def __init__(self, executable, home):
        self.executable = executable
        self.home = home
        self.child = None
        self.output = None

    def start(self, args=()):
        assert self.child is None

        self.child = PopenSpawn([self.executable, *args], encoding='utf-8',
                                env={**os.environ, 'HOME': self.home, 'USERPROFILE': self.home})

    def expect(self, message):
        assert self.child is not None

        found = ''
        while len(self.output) > 0:
            next_line = self.output.pop(0)
            log.debug('looking for "{}" in "{}"'.format(message, next_line))
            if message in next_line:
                found = next_line
                break

        assert found != '', 'expected {} in output'.format(message)

    def expect_absent(self, message):
        assert self.output is not None

        assert not any(message in line for line in self.output), \
            'unexpected {} in output'.format(message)

    def expect_eof(self):
        assert self.child is not None

        self.child.expect(EOF)

    def complete(self):
        assert self.child is not None

        exit_status = self.child.wait()

        self.output = self.child.before.split('\n')

        return exit_status
