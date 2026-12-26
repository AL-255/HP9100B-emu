"""One tick per control board state (D-09100-90370 sheet 1)."""

from dataclasses import dataclass, field

from . import bcd, datapath, rom
from .memory import CoreMemory
from .programs import PROGRAMS, CODES, KEYBOARD
from .qualifiers import met
from .rom import addr, label
from .rope import ROPE, toggle_mask


class Unmapped(RuntimeError):
    """Execution reached a field that has not been reconstructed."""


MAIN = rom.load()
NEXT = {u: u ^ toggle_mask(u) for u in ROPE}
CALLS = {
    "@DISPLAY": 0o70, "@TV": 0o71, "@SIGN": 0o72, "@ADD": 0o73,
    "@CONT": 0o75, "@CONST": 0o76, "@STEP": 0o77,
}


@dataclass
class Machine:
    core: CoreMemory = field(default_factory=CoreMemory)
    pc: int = 0                   # F04..00 followed by F13..10
    control: int = 0o26           # D3, start-up circuit
    b: int = 0                    # buffer
    c: int = 0                    # character
    w: int = 0                    # word
    f: int = 0                    # F54..50
    e: int = 0                    # F73..70
    key: int = 0o77
    wheel: int = 0
    pins: dict = field(default_factory=lambda: {
        "YRUN": True, "YCHA": True, "YCOD": True, "YCPS": False,
        "YGNPS": True, "YSKIC": True,
    })
    ticks: int = 0
    error: bool = True  # service manual p. 11, reset by the first key

    def __str__(self):
        return (f"{self.ticks:7} {self.control:02o} {label(self.pc)} "
                f"B={self.b:02o} C={self.c:02o} W={self.w:02o} "
                f"F={self.f:02o} E={self.e:02o}")

    def _select(self):
        if self.pc not in MAIN:
            raise Unmapped(f"main state {label(self.pc)}")
        self._word = word = MAIN[self.pc]
        match = word.test.startswith("@") or (word.test != "-" and met(self, word.test))
        return 0o40 | (int(match) << 2) | word.inhibit

    def _execute(self, state, lines, successor):
        word = self._word
        target = word.one if "ISAL" in lines else word.zero
        if "ISIL" not in lines:
            self.pc = target
            return successor
        if self.pc == addr("0003"):
            self.error = False
        if state == 0o47:
            # G selects instruction lines only. S will select the address.
            target = self.pc
        datapath.apply(self, word.signals, target)
        if "IRDR" in word.signals:
            return 0o16 if state == 0o47 else 0o10
        if "ISTO" in word.signals:
            return 0o36 if state == 0o47 else 0o30
        return successor

    def _program_step(self):
        step = PROGRAMS.get(self.pc)
        if not step:
            raise Unmapped(f"program step {label(self.pc)}")
        if step in CODES:
            self.b = CODES[step]
            return 0o04
        # At 3700 the chart prints the vector address without "RTN".
        if not step.startswith("RTN ") and self.pc != addr("3700"):
            raise Unmapped(f"expected a key or return at {label(self.pc)}, found vector {step}")
        vector = addr(step.removeprefix("RTN "))
        self.b = vector & 63
        return 0o14

    def _constant(self):
        if self.pc not in rom.CONSTANTS:
            raise Unmapped(f"constant {label(self.pc)}")
        digit, run = rom.CONSTANTS[self.pc]
        # F25:F24 carry the repeat count. 01 runs until D9.
        self.b = digit | {1: 0, 2: 48, 3: 32, 16: 16}[run]

    def tick(self):
        """Advance one clock. The two ROM addresses are observable before each edge."""
        u = self.control
        lines = ROPE[u]
        nxt = NEXT[u]
        if u == 0 and self.pins.get("LNRUN"):
            nxt = 0o57
        elif u in (0, 0o50):
            nxt = self._select()
        elif (0o40 <= u <= 0o47 and u != 0o43) or u == 3:
            nxt = self._execute(u, lines, nxt)
        elif u in (0o57, 0o17):
            if self.pins.get("YSST", False) == (u == 0o17):
                nxt = 0o13 if u == 0o17 else 0o17
        elif u == 0o53:
            if self.pins.get("YSSR"):
                nxt = 0o10
            elif self.pins.get("YSSS"):
                nxt = 0o30
        elif u == 0o07:
            word = self._word
            nxt = CALLS[word.test]
            self.pc = word.zero
            if word.test == "@STEP":
                self.pc = (word.zero & ~15) | ((word.zero >> 4) & 15)
        elif u == 0o71:  # T1
            self.pc = (self.pc & ~63) | self.b
        elif u == 0o61:  # Z, RTV
            target = rom.VECTORS.get(self.pc)
            field = PROGRAMS.get(self.pc, "")
            if target is None and len(field) == 4 and field.isdigit():
                target = addr(field)
            if target is None:
                raise Unmapped(f"transfer vector {label(self.pc)}")
            self.pc = target
        elif u == 0o70:  # D1
            self.pc = self.b
        elif u == 0o66:  # D2
            if self.pc in (addr("0217"), addr("0317")):
                self.b = bcd.SEGMENT_BLANK[self.pc >> 4 & 1]
            else:
                self.b = bcd.segments(self.pc & 15, bool(self.pc & 16))
        elif u == 0o52:  # D4
            self.pc = addr("0702")

        # Fast add, A1 through A6. A2 reads the destination destructively.
        elif u == 0o73:
            self.b, self.pc = (self.b & 48) | 15, (self.pc & ~15) | (self.b & 15)
        elif u == 0o63:
            if not self.f & 2:
                nxt = 0o37
            self.f &= ~2
        elif u == 0o37:
            if self.pc & 15:
                self.pc -= 1
            else:
                nxt = 0o23
        elif u == 0o23:
            self.pc = addr("0703")

        # C0..C10. Expand repeated digits until the D9 write.
        elif u == 0o76:
            self.pc = (self.pc & ~63) | self.b
        elif u == 0o35:
            if self.pc not in rom.INDIRECT:
                raise Unmapped(f"constant pointer {label(self.pc)}")
            self.pc = rom.INDIRECT[self.pc]
        elif u == 0o34:
            self._constant()
        elif u == 0o64:
            if met(self, "YDNE"):
                nxt = 0o55
            elif not self.b & 48:
                nxt = 0o54
            # ISC2 drives J24, K24 if F25, and K25 if F24.
            self.b = (self.b & 15) | (16, 16, 48, 0)[self.b >> 4]
            self.c = (self.c + 1) & 15
        elif u == 0o55:
            self.pc = addr("0701")

        # N1..N13. Director in T IA2, descending step count in T IA1.
        elif u in (0o77, 0o75, 0o31):
            self.c |= 16
            self.w |= 2
            self.f ^= 4
            if u == 0o31:
                self.pc = (self.pc & ~0xc0) | ((self.b & 12) << 4)
            self.b = 63
        elif u in (0o56, 0o14):
            self.pc = (self.pc & ~63) | self.b
        elif u == 0o24:
            nxt = self._program_step()
        elif u == 0o04:
            self.pc = addr("0700")

        if "ITSB" in lines and u != 0o73:
            self.b = (self.b & 48) | (self.pc & 15)
        if "ITBS" in lines and u != 0o73:
            self.pc = (self.pc & ~15) | (self.b & 15)
        if "IIBF" in lines or "IDBF" in lines:
            datapath.apply(self, ("IIBF" if "IIBF" in lines else "IDBF",), self.pc)
        if "IRDM" in lines:
            data = self.core.destructive_read(self.w, self.c, (self.f >> 2) & 1)
            if "ISAN" in lines:
                self.b &= data
            if u == 0o32:
                self.b |= 32  # ISC4 asserts J25 during the director read
            if u == 0o51 and self.f & 1:
                self.b ^= 16
        if "IWTM" in lines:
            self.core.write(self.w, self.c, self.b, (self.f >> 2) & 1)
            self.c &= 15
            self.w &= 15
        self.control = nxt
        self.ticks += 1

    def run_until(self, pc, limit=None):
        """Stop before the next A clock at pc, optionally bounding the wait."""
        deadline = None if limit is None else self.ticks + limit
        while self.control != 0 or self.pc != pc:
            if deadline is not None and self.ticks >= deadline:
                raise TimeoutError(f"did not reach {label(pc)} after {limit} ticks at {self}")
            self.tick()

    def drive_key(self, code=None):
        """Set keyboard contacts, or release them when code is None."""
        self.key = 0o77 if code is None else code
        self.pins.update(YKDN=code is not None, YSKIC=code is None)

    def key_cycle(self, key: str, limit=None):
        """Latch a key at SDXT, yielding each subsequent pin-change boundary.

        Resume *after* reaching the next A clock at the yielded address.
        PROGRAM visits LL12 twice, so equal addresses require a fresh visit.
        """
        code = KEYBOARD[key]
        poll = addr("0301")
        self.run_until(poll, limit)
        # Allow a released-key display pass between presses. The firmware
        # clears the carry left by SPMD when it reaches state 0001.
        self.tick()
        self.run_until(poll, limit)
        self.drive_key(code)
        try:
            yield addr("0003")
            if not self.pins["YRUN"]:
                # PROGRAM keeps the key down to LL12 on sheet 8. Let
                # ITKB latch the code once before releasing the switch.
                yield addr("2603")
                yield addr("2603")
        finally:
            self.drive_key()
        yield poll

    def press(self, key: str, limit=None):
        """Pulse a key at SDXT and run until the next keyboard poll."""
        cycle = self.key_cycle(key, limit)
        try:
            for target in cycle:
                self.tick()
                self.run_until(target, limit)
        finally:
            cycle.close()
