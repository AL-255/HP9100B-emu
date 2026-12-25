import unittest

from hp9100b.bcd import SEGMENT_BLANK, complement, decrement, increment, segments


class BufferTests(unittest.TestCase):
    def test_decimal_pulses(self):
        for n in range(10):
            self.assertEqual(increment(n), (n + 1) % 10)
            self.assertEqual(decrement(n), (n - 1) % 10)
            self.assertEqual(complement(n), 9 - n)

    def test_nondecimal_inputs(self):
        for op, expected in (
            (increment, [11, 12, 13, 14, 15, 0]),
            (decrement, [9, 10, 11, 12, 13, 14]),
            (complement, [7, 6, 5, 4, 3, 2]),
        ):
            self.assertEqual(list(map(op, range(10, 16))), expected)
        # HP9100BHelp p. 6. Use the HP character code for 'b', octal 14.
        n = 0o14
        for _ in range(9):
            n = increment(n)
        self.assertEqual(n, 5)

    def test_decode(self):
        self.assertEqual(segments(1, False), 0b110000)
        self.assertEqual(segments(1, True), 0b011111)
        self.assertEqual(segments(0o15, True), 0b001111)
        with self.assertRaises(KeyError):
            segments(0o15, False)
        self.assertEqual(SEGMENT_BLANK, (0b011010, 0b011111))
        glyphs = {
            (segments(n, False), segments(n, True))
            for n in range(16) if n != 0o15
        }
        self.assertEqual(len(glyphs), 15)
        self.assertNotIn(SEGMENT_BLANK, glyphs)

    def test_out_of_range(self):
        for op in (increment, decrement, complement):
            for value in (-1, 16):
                with self.assertRaises(ValueError):
                    op(value)
