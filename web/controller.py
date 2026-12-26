"""JSON interface between the browser's front panel and one HP 9100B."""

from copy import deepcopy
from functools import lru_cache
import json

from hp9100b.machine import MAIN, Machine, Unmapped
from hp9100b.memory import CoreMemory
from hp9100b.programs import KEYBOARD
from hp9100b.qualifiers import met
from hp9100b.rom import addr, label
from hp9100b.rope import ROPE

POLL = addr("0301")
LL12 = addr("2603")
SLICE_CLOCKS = 65_536
TRAIL_LIMIT = 20
# One Base64 character per six-bit cell, with no intermediate bit packing.
_CORE_ALPHABET = bytes.maketrans(
    bytes(range(64)), b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/"
)


@lru_cache(maxsize=32)
def _number(raw, places=None):
    """Reuse a displayed row while all 14 cells and the precision match."""
    if places is None:
        return CoreMemory.format_register(raw)
    # D9..D0, G1, G0 in descending significance. The sign and blanking
    # wires do not contribute to a digit's numeric value.
    digits = [v & 15 for v in raw[9::-1] + raw[13:11:-1]]
    tens, units = raw[11] & 15, raw[10] & 15
    if max(*digits, tens, units) > 9:
        return CoreMemory.format_register(raw)
    exponent = (10 * tens + units) * (-1 if raw[11] & 16 else 1)
    # Keep the selected precision. Use floating notation if the ten
    # mantissa positions cannot hold the fixed result.
    if max(1, exponent + 1) + places > 10:
        return CoreMemory.format_register(raw)
    # Round the displayed magnitude at the selected decimal position.
    scale = 10 ** (11 - exponent - places)
    magnitude = int("".join(map(str, digits)))
    rounded = (magnitude + scale // 2) // scale
    if rounded >= 10**10:  # Rounding may add an integer digit.
        return CoreMemory.format_register(raw)
    whole, fraction = divmod(rounded, 10**places)
    sign = "-" if raw[9] & 16 else "+"
    return f"{sign}{whole}." + (f"{fraction:0{places}d}" if places else "")


class Controller:
    """Keep the machine in the worker across key presses and switch changes."""

    def __init__(self, max_batch=TRAIL_LIMIT):
        if type(max_batch) is not int or max_batch < 1:
            raise ValueError("Expected a positive integer batch limit.")
        self._max_batch = max_batch
        self._reset()

    def _reset(self):
        self.cpu = Machine()
        self.settings = dict(angle=False, format=False, power=True, mode=True, digits=2)
        self.stepping = False
        self._checkpoint = None
        self._cycle = self._key = None
        self._finishing = False
        self._stop_samples = 0
        self._main = self.cpu.pc
        self._branch = 0
        self._press("CLR")

    @property
    def running(self):
        return (self.settings["power"] and self._checkpoint is not None
                and (not self.stepping or self._finishing))

    def _apply_switches(self):
        # RUN releases the key at 0003, PROGRAM on the second visit to
        # 2603. Keep the firmware in the mode that sampled the latched
        # key until POLL, even when a long operation spans several slices.
        if self._cycle is None:
            self.cpu.pins["YRUN"] = self.settings["mode"]
        self.cpu.wheel = self.settings["digits"]
        self.cpu.pins.update(YRAD=self.settings["angle"],
                             YFXD=self.settings["format"] and self.cpu.pins["YRUN"])

    def _change(self, name, value):
        if name == "digits":
            if type(value) is not int or not 0 <= value <= 9:
                raise ValueError("Expected a decimal wheel position from 0 to 9.")
        elif name not in self.settings or type(value) is not bool:
            raise ValueError("Invalid switch setting.")
        if name == "mode" and value != self.settings[name] and self._cycle is not None:
            self._request_stop()
            self._finish()
        self.settings[name] = value
        self._apply_switches()

    def _request_stop(self):
        if self._key != "CONT" or not self.cpu.pins["YRUN"]:
            return False
        if not self._stop_samples:
            self._stop_samples = 2
            # CONT may still be on the contacts until SDXT samples it.
            if self._target == POLL:
                self.cpu.drive_key(KEYBOARD["STOP"])
        return True

    def _press(self, key):
        if not self.settings["power"]:
            return "Switch the calculator on to enter keys."
        if key in ("RECORD", "ENTER"):
            return "The magnetic card reader is unavailable."
        if key in ("PRINT", "FMT") and self.settings["mode"]:
            return "The printer is unavailable."
        if key == "X<-()":
            key = "HYPER"
        if key not in KEYBOARD:
            raise ValueError("Unknown calculator key.")
        self._save()
        self._cycle = self.cpu.key_cycle(key)
        # Synchronize to the released-key poll, exactly as press() does.
        # Pause before the first clock with the new key down.
        self._target = next(self._cycle)
        self._key = key
        self._main = self.cpu.pc
        if not self.stepping:
            self._finish()
        return ""

    def _save(self):
        if self._checkpoint is None:
            self._checkpoint = deepcopy(self.cpu)
            self._saved_branch = self._branch

    def _rollback(self):
        if self._checkpoint is None:
            return
        if self._cycle is not None:
            self._cycle.close()
        self.cpu = self._checkpoint
        self._checkpoint = self._cycle = self._key = None
        self._finishing = False
        self._stop_samples = 0
        self._main = self.cpu.pc
        self._branch = self._saved_branch
        self._apply_switches()

    def _clock(self):
        cpu = self.cpu
        selecting = cpu.control == 0
        cpu.tick()
        if selecting:
            # The A clock selects 40–43 or 44–47 before any instruction
            # changes the tested bits. Some branches rejoin at one address.
            self._branch = int(0o44 <= cpu.control <= 0o47)
            # Some OR tests are drawn as a sequence of separate diamonds.
            test = MAIN[self._main].test
            if self._branch and "+" in test:
                self._branch = next(i for i, term in enumerate(test.split("+"), 1)
                                    if met(cpu, term))
        if cpu.control != 0:
            return
        # The ROM address also holds constants, counters and return vectors
        # between A clocks. Keep the calling box selected during those clocks.
        self._main = cpu.pc
        if self._cycle is not None and cpu.pc == self._target:
            self._target = next(self._cycle, None)
            if self._target is None:
                self._cycle = self._key = None
            elif self._stop_samples and self._target == POLL:
                cpu.drive_key(KEYBOARD["STOP"])
        if self._stop_samples and self._target == POLL and cpu.pc == LL12:
            # The first visit to LL12 samples STOP through ITKB. On the
            # second, release the contacts so the ROM can leave the loop.
            self._stop_samples -= 1
            if not self._stop_samples:
                cpu.drive_key()
        if cpu.pc == POLL and self._cycle is None:
            if self._stop_samples:
                cpu.drive_key()
                self._stop_samples = 0
            self._checkpoint = None
            self._finishing = False
            self._apply_switches()

    def _step(self, level, count):
        if type(count) is not int or not 1 <= count <= self._max_batch:
            raise ValueError(f"Expected an integer step count from 1 to {self._max_batch}.")
        if not self.stepping or not self.settings["power"]:
            raise ValueError("Switch the calculator on and open Flow Chart first.")
        self._finishing = False
        cpu = self.cpu
        control_step = level == "control"
        compact = count > TRAIL_LIMIT
        if compact:
            # Keep first-visit order and format each distinct path only once.
            control_edges, main_edges = {}, {}
        else:
            trail = dict(control=[], main=[]) if count > 1 else None
        for i in range(count):
            # A keyboard poll can close a checkpoint partway through a batch.
            if self._checkpoint is None:
                self._save()
            if compact:
                source, control = self._main, cpu.control
            self._clock()
            if control_step:
                if compact:
                    control_edges[control, cpu.control] = None
                elif trail is not None:
                    trail["control"].append((f"{cpu.control:02o}", 0))
                if cpu.control != 0:
                    continue
                # A later control tick may leave a destructive read open.
                if i + 1 < count:
                    self._capture_display()
            else:
                while cpu.control != 0:
                    self._clock()
            if compact:
                main_edges[source, self._main, self._branch] = None
            elif trail is not None:
                trail["main"].append((label(self._main), self._branch))
        if compact:
            return dict(edges=dict(
                control=[(f"{a:02o}", f"{b:02o}", 0) for a, b in control_edges],
                main=[(label(a), label(b), branch) for a, b, branch in main_edges],
            ))
        if trail is not None:
            return dict(trail=trail)

    def _finish(self):
        # Yield between slices even if the firmware never reaches POLL.
        # A slice may end after IRDM but before the matching write-back.
        self._finishing = self._checkpoint is not None
        if not self.settings["power"]:
            return
        stop = self.cpu.ticks + SLICE_CLOCKS
        while self._checkpoint is not None and self.cpu.ticks < stop:
            self._clock()
            if not self.cpu.control:
                self._capture_display()

    def _flow(self):
        if not self.stepping:
            return None
        cpu = self.cpu
        word = MAIN[self._main]
        return dict(main=label(self._main), control=f"{cpu.control:02o}",
                    pc=label(cpu.pc), key=self._key, active=self._checkpoint is not None,
                    branch=self._branch,
                    registers=dict(b=cpu.b, c=cpu.c, w=cpu.w, f=cpu.f, e=cpu.e, key=cpu.key),
                    core=cpu.core.snapshot().translate(_CORE_ALPHABET).decode("ascii"),
                    test=word.test, signals=word.signals, lines=ROPE[cpu.control])

    def _capture_display(self):
        # Between A clocks a cell can be temporarily clear after IRDM.
        # Keep the last complete registers, including both possible top
        # rows, so switches can still change the display mid-instruction.
        self._display = {name: self.cpu.core.read_register(name) for name in "XYZP"}

    def _rows(self):
        if self.cpu.control == 0:
            self._capture_display()
        if not self.settings["power"]:
            return ["", "", ""]
        places = None
        if self.settings["mode"]:
            if self.settings["format"]:
                places = self.cpu.wheel
            top = _number(self._display["Z"], places)
        else:
            # PROGRAM displays the signed address and the octal key code.
            # The intervening positions of P are blanked on the CRT.
            program = _number(self._display["P"])
            top = program[:4] + " " * 10 + program[-2:]
        return [top, _number(self._display["Y"], places), _number(self._display["X"], places)]

    def dispatch(self, message_json: str) -> str:
        """Handle a JSON request and return a complete panel snapshot."""
        message = ""
        busy = False
        paths = None
        try:
            match json.loads(message_json):
                case {"type": "init"}:
                    pass
                case {"type": "reset"}:
                    self._reset()
                case {"type": "change", "id": str(name), "value": value}:
                    self._change(name, value)
                case {"type": "key", "id": str(key)}:
                    if self._cycle is not None:
                        if not (key == "STOP" and self.settings["power"] and self._request_stop()):
                            busy = True
                            message = "previous key is still running, please wait"
                    else:
                        message = self._press(key)
                case {"type": "debug", "enabled": bool(enabled)}:
                    self.stepping = enabled
                    if enabled:
                        self._finishing = False
                    else:
                        self._finish()
                case {"type": "step", "level": ("main" | "control") as level} as request:
                    paths = self._step(level, request.get("count", 1))
                case {"type": "finish"}:
                    self._finish()
                case {"type": "resume"}:
                    if self.running:
                        self._finish()
                case _:
                    message = "Invalid front panel request."
        except Unmapped as exc:
            self._rollback()
            message = str(exc)
        except (KeyError, ValueError) as exc:
            message = str(exc)
        flow = self._flow()
        if paths is not None:
            flow.update(paths)
        return json.dumps(dict(rows=self._rows(), ticks=self.cpu.ticks,
                               error=self.settings["power"] and self.cpu.error,
                               settings=self.settings, flow=flow, message=message, busy=busy,
                               running=self.running))
