"""JSON interface between the browser's front panel and one HP 9100B."""

from copy import deepcopy
import json

from hp9100b.machine import Machine, Unmapped
from hp9100b.programs import KEYBOARD


def _fixed(core, name, places):
    """Approximate the CRT's fixed display, leaving the stored digits intact."""
    raw = core.read_register(name)
    # D9..D0, G1, G0 in descending significance. The sign and blanking
    # wires do not contribute to a digit's numeric value.
    digits = [v & 15 for v in raw[9::-1] + raw[13:11:-1]]
    tens, units = raw[11] & 15, raw[10] & 15
    if max(*digits, tens, units) > 9:
        return core.display(name)
    exponent = (10 * tens + units) * (-1 if raw[11] & 16 else 1)
    if exponent >= 10:
        return core.display(name)
    # Round the displayed magnitude at the selected decimal position.
    places = min(places, 9 - max(exponent, 0))
    scale = 10 ** (11 - exponent - places)
    magnitude = int("".join(map(str, digits)))
    rounded = (magnitude + scale // 2) // scale
    if rounded >= 10**10:
        return core.display(name)
    whole, fraction = divmod(rounded, 10**places)
    sign = "-" if raw[9] & 16 else "+"
    return f"{sign}{whole}." + (f"{fraction:0{places}d}" if places else "")


class Controller:
    """Keep the machine in the worker across key presses and switch changes."""

    def __init__(self):
        self._reset()

    def _reset(self):
        self.cpu = Machine()
        self.cpu.press("CLR")
        self.settings = dict(angle=False, format=False, power=True, mode=True, digits=2)
        self.cpu.wheel = self.settings["digits"]

    def _change(self, name, value):
        if name == "digits":
            if type(value) is not int or not 0 <= value <= 9:
                raise ValueError("Expected a decimal wheel position from 0 to 9.")
            self.cpu.wheel = value
        elif name not in self.settings or type(value) is not bool:
            raise ValueError("Invalid switch setting.")
        self.settings[name] = value
        self.cpu.pins.update(YRUN=self.settings["mode"], YRAD=self.settings["angle"],
                             YFXD=self.settings["format"])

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
        # An unbounded program can time out during a destructive read.
        # Publish the new state only once the firmware reaches a key poll.
        pending = deepcopy(self.cpu)
        pending.press(key)
        self.cpu = pending
        return ""

    def _rows(self):
        if not self.settings["power"]:
            return ["", "", ""]
        core = self.cpu.core

        def number(name):
            if self.settings["format"]:
                return _fixed(core, name, self.cpu.wheel)
            return core.display(name)

        if self.settings["mode"]:
            top = number("Z")
        else:
            # PROGRAM displays the signed address and the octal key code.
            # The intervening positions of P are blanked on the CRT.
            program = core.display("P")
            top = program[:4] + " " * 10 + program[-2:]
        return [top, number("Y"), number("X")]

    def dispatch(self, message_json: str) -> str:
        """Handle a JSON request and return a complete panel snapshot."""
        message = ""
        try:
            match json.loads(message_json):
                case {"type": "init"}:
                    pass
                case {"type": "reset"}:
                    self._reset()
                case {"type": "change", "id": str(name), "value": value}:
                    self._change(name, value)
                case {"type": "key", "id": str(key)}:
                    message = self._press(key)
                case _:
                    message = "Invalid front panel request."
        except TimeoutError:
            message = "Clock limit reached. Restored the state before this key."
        except (Unmapped, KeyError, ValueError) as exc:
            message = str(exc)
        return json.dumps(dict(rows=self._rows(), ticks=self.cpu.ticks,
                               error=self.settings["power"] and self.cpu.error,
                               settings=self.settings, message=message))
