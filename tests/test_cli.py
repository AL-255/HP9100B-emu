import unittest
from contextlib import redirect_stdout, redirect_stderr
from io import StringIO

from hp9100b.__main__ import expand, main


class CommandLineTests(unittest.TestCase):
    def test_keys(self):
        self.assertEqual(list(expand(["12.3", "up", "e"])), ["1", "2", "DEC", "3", "UP", "e"])
        with self.assertRaises(ValueError):
            list(expand(["?"]))
        with redirect_stdout(StringIO()) as output:
            main(["12", "UP", "3", "+"])
        self.assertIn("Y +1.5  +01", output.getvalue())

    def test_monitor(self):
        with redirect_stdout(StringIO()), redirect_stderr(StringIO()) as trace:
            main(["--clocks", "4", "--trace"])
        lines = trace.getvalue().splitlines()
        self.assertEqual(len(lines), 4)
        self.assertIn("61 0702", lines[-1])
