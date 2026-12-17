import os
import tempfile

from support.pexpect_wrapper import PExpectWrapper


def before_all(context):

    context.config.setup_logging()


def before_scenario(context, scenario):

    home = tempfile.TemporaryDirectory()
    context.add_cleanup(home.cleanup)
    context.home = home.name
    context.pexpect_wrapper = PExpectWrapper(os.environ.get('EXECUTABLE'), context.home)
