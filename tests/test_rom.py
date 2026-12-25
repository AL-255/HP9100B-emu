import unittest

from hp9100b.rom import addr, label, load, VECTORS


class MainROMTests(unittest.TestCase):
    def test_complete_and_addressable(self):
        states = load()
        self.assertEqual(set(states), set(range(512)))
        self.assertEqual(addr("3717"), 511)
        for pc, word in states.items():
            self.assertEqual(addr(label(pc)), pc)
            self.assertIn(word.zero, states)
            self.assertIn(word.one, states)
            if not word.test.startswith("@"):
                # Only the secondary field has alternate and default lines.
                self.assertEqual(word.zero >> 4, word.one >> 4, label(pc))
                if word.test != "-":
                    self.assertEqual(pc >> 6, word.one >> 6, label(pc))

    def test_vector_wiring(self):
        self.assertEqual(VECTORS[addr("0703")], addr("1110"))
        self.assertTrue(all(not (target & 3) for target in VECTORS.values()))
