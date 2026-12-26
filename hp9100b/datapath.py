"""Parallel edge of the instruction logic board (factory sheets 2–3)."""

from .bcd import increment, decrement, complement


def apply(cpu, signals, target):
    """Latch a PCB instruction. IRDM / IWTM come on later rope clocks."""
    b, c, w, e, f = cpu.b, cpu.c & 15, cpu.w, cpu.e, cpu.f
    s = cpu.pc & 15
    # Bit operations and transfers all sample old outputs, even on exchanges.
    nb, nc, nw, ne, nf = b, cpu.c, w, e, f
    for op in signals:
        match op:
            case "IRDR": nb |= 15
            case "IJBF": nb |= 15
            case "IKBF": nb &= 48
            case "IIBF":
                nb = (nb & 48) | increment(b & 15)
                if b & 15 == 9:
                    nf |= 2
            case "IDBF": nb = (nb & 48) | decrement(b & 15)
            case "ICBF": nb = (nb & 48) | complement(b & 15)
            case "IBRS":
                nb = (nb & 48) | ((b >> 1) & (7 if s & 8 else 15))
                nf = (nf & ~1) | (b & 1)
            case "IESF":
                signals += ("J24" if f & 1 else "K24",)
                nf = (nf & ~1) | ((b >> 4) & 1)
            case "ICSF":
                if f & 1:
                    nb ^= 16
            case "ITKB": nb &= cpu.key
            case "ITBS": target = (target & ~15) | (b & 15)
            case "ITSB": nb = (nb & 48) | s
            case "ITCB": nb = (nb & 48) | c
            case "ITBC": nc = b & 15
            # Duell pp. 8, 160–163. The contacts encode the digit
            # position in C, counting back from D9 for each place.
            case "ITDC": nc = 9 - cpu.wheel
            case "IICF": nc = (c + 1) & 15
            case "IDCF": nc = (c - 1) & 15
            case "IEEC": nc, ne = e, c
            case "IGZE": ne = 14
            case "IIEF": ne = (e + 1) & 15
            case "IDEF": ne = (e - 1) & 15
            case "IMSD": nc = 12 if s & 1 else 9
            case "ITEW":
                negative = bool(f & 1) if s & 1 else not f & 16
                nw = 16 | e | (32 if negative else 0)
                if e & 1:
                    signals += ("J40",)
            case "IIWF":
                if w & 2:
                    signals += ("J40",)
                if not w & 1:
                    signals += ("J41",)
                if cpu.pins.get("YRUN"):
                    nw &= ~4
                if not cpu.pins.get("YKDN"):
                    nf &= ~16
            case "IQC1" | "IQS7": cpu.error = True
            case "ISTO" | "ITBB" | "IADV" | "IOPF" | "ICHF" | "IM23": pass
            case _:
                if len(op) != 3 or op[0] not in "JKC":
                    raise NotImplementedError(f"signal {op}")

    # Combine explicit J and K inputs. J=K=1 complements the old bit.
    values = [nb, nc, nw, nf]
    for op in signals:
        if op[0] in "JKC":
            i, mask = int(op[1]) - 2, 1 << int(op[2])
            if op[0] == "C" or (op[0] == "J" and "K" + op[1:] in signals):
                values[i] = (values[i] & ~mask) | (~(b,c,w,f)[i] & mask)
            elif op[0] == "J":
                values[i] |= mask
            elif "J" + op[1:] not in signals:
                values[i] &= ~mask
    cpu.b, cpu.c, cpu.w, cpu.f = values
    cpu.e, cpu.pc = ne, target
