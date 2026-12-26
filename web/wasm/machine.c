/* HP 9100B. One call advances one clock of the control board on sheet 1. */
#include "machine.h"

typedef struct {
    uint16_t zero, one, first_op;
    uint8_t inhibit, call, test;
    uint32_t j, k;
} MainWord;

enum Operation {
    OP_END, OP_IADV, OP_IBRS, OP_ICBF, OP_ICHF, OP_ICSF, OP_IDBF, OP_IDCF,
    OP_IDEF, OP_IEEC, OP_IESF, OP_IGZE, OP_IIBF, OP_IICF, OP_IIEF, OP_IIWF,
    OP_IJBF, OP_IKBF, OP_IM23, OP_IMSD, OP_IOPF, OP_IQC1, OP_IQS7, OP_IRDR,
    OP_ISTO, OP_ITBB, OP_ITBC, OP_ITBS, OP_ITCB, OP_ITDC, OP_ITEW, OP_ITKB,
    OP_ITSB
};

#include "rom.inc"

enum Fault {
    BAD_STATE = 1, BAD_CONTROL, BAD_STEP, BAD_VECTOR, BAD_POINTER,
    BAD_CONSTANT, BAD_SEGMENT, EXPECTED_STEP
};

void machine_init(Machine *m) {
    /* Keep the standalone Wasm build independent of a C runtime. */
    volatile unsigned char *p = (volatile unsigned char *)m;
    for (unsigned i = 0; i < sizeof *m; i++) p[i] = 0;
    m->control = 026;  /* D3 */
    m->key = 077;
    m->error = true;
    m->yrun = m->ycha = m->ycod = m->ygnps = m->yskic = true;
    m->ndgo = m->npse = true;
}

static unsigned cell(int w, int c, int f52) {
    return core_base[w & 63] + ((c & 16) ? 14 + (f52 & 1) : core_column[c & 15]);
}

uint8_t core_read(const Machine *m, int w, int c, int f52) {
    return m->core[cell(w, c, f52)];
}

void core_write(Machine *m, int w, int c, int value, int f52) {
    m->core[cell(w, c, f52)] = value & 63;
}

static uint32_t pack(unsigned b, unsigned c, unsigned w, unsigned f) {
    return b | (c << 8) | (w << 16) | (f << 24);
}

/* Instruction board, sheets 2–3. Exchanges and JK gates sample the old
 * outputs. The subsequent IRDM and IWTM pulses are separate rope clocks. */
static int execute(Machine *m, int u, uint32_t lines, int next) {
    const MainWord *word = &pcb[m->word];
    int target = (lines & L_ISAL) ? word->one : word->zero;
    if (!(lines & L_ISIL)) {
        m->pc = target;
        return next;
    }
    if (m->pc == ADDR(0, 03)) m->error = false;
    if (u == 047) target = m->pc; /* G selects instructions, S selects the address. */
    const int b = m->b, c = m->c & 15, w = m->w, e = m->e, f = m->f;
    const int s = m->pc & 15;
    int nb = b, nc = m->c, nw = w, ne = e, nf = f;
    uint32_t j = word->j, k = word->k;
    for (const uint8_t *op = operations + word->first_op; *op; op++) {
        switch (*op) {
        case OP_IRDR:
            next = (u == 047) ? 016 : 010;
            nb |= 15;
            break;
        case OP_ISTO: next = (u == 047) ? 036 : 030; break;
        case OP_IJBF: nb |= 15; break;
        case OP_IKBF: nb &= 48; break;
        case OP_IIBF:
            nb = (nb & 48) | increment[b & 15];
            if ((b & 15) == 9) nf |= 2;
            break;
        case OP_IDBF: nb = (nb & 48) | decrement[b & 15]; break;
        case OP_ICBF: nb = (nb & 48) | complement[b & 15]; break;
        case OP_IBRS:
            nb = (nb & 48) | ((b >> 1) & ((s & 8) ? 7 : 15));
            nf = (nf & ~1) | (b & 1);
            break;
        case OP_IESF:
            if (f & 1) j |= 16;
            else k |= 16;
            nf = (nf & ~1) | ((b >> 4) & 1);
            break;
        case OP_ICSF: if (f & 1) nb ^= 16; break;
        case OP_ITKB: nb &= m->key; break;
        case OP_ITBS: target = (target & ~15) | (b & 15); break;
        case OP_ITSB: nb = (nb & 48) | s; break;
        case OP_ITCB: nb = (nb & 48) | c; break;
        case OP_ITBC: nc = b & 15; break;
        case OP_ITDC: nc = 9 - m->wheel; break;
        case OP_IICF: nc = (c + 1) & 15; break;
        case OP_IDCF: nc = (c - 1) & 15; break;
        case OP_IEEC: nc = e; ne = c; break;
        case OP_IGZE: ne = 14; break;
        case OP_IIEF: ne = (e + 1) & 15; break;
        case OP_IDEF: ne = (e - 1) & 15; break;
        case OP_IMSD: nc = (s & 1) ? 12 : 9; break;
        case OP_ITEW: {
            bool negative = (s & 1) ? (f & 1) : !(f & 16);
            nw = 16 | e | (negative ? 32 : 0);
            if (e & 1) j |= 1u << 16; /* J40 */
            break;
        }
        case OP_IIWF:
            if (w & 2) j |= 1u << 16;
            if (!(w & 1)) j |= 1u << 17;
            if (m->yrun) nw &= ~4;
            if (!m->ykdn) nf &= ~16;
            break;
        case OP_IQC1: case OP_IQS7: m->error = true; break;
        case OP_ITBB: case OP_IADV: case OP_IOPF: case OP_ICHF: case OP_IM23:
            break;
        }
    }
    /* With neither input asserted retain the transfer above. J alone
     * sets, K alone clears, and asserting both complements the old bit. */
    uint32_t old = pack(b, c, w, f);
    uint32_t value = (pack(nb, nc, nw, nf) & ~(j | k)) | (j & ~(k & old));
    m->b = (uint8_t)value;
    m->c = (uint8_t)(value >> 8);
    m->w = (uint8_t)(value >> 16);
    m->f = (uint8_t)(value >> 24);
    m->e = ne;
    m->pc = target;
    return next;
}

int machine_tick(Machine *m) {
    const int u = m->control;
    if (u >= 64 || !control_lines[u]) return BAD_CONTROL;
    if (m->pc >= 512 || m->word >= 512) return BAD_STATE;
    const uint32_t lines = rope_lines[u];
    int next = successor[u];
    switch (u) {
    case 0: case 050: {
        if (!u && m->lnrun) {
            m->branch = 0;
            next = 057;
            break;
        }
        m->word = m->pc;
        const MainWord *word = &pcb[m->word];
        int branch = word->call ? 1 : select_branch(m, word->test);
        if (!u) m->branch = branch;
        next = 040 | (branch ? 4 : 0) | word->inhibit;
        break;
    }
    case 040: case 041: case 042: case 044: case 045: case 046: case 047: case 03:
        next = execute(m, u, lines, next);
        break;
    case 057: case 017:
        if (m->ysst == (u == 017)) next = (u == 017) ? 013 : 017;
        break;
    case 053:
        if (m->yssr) next = 010;
        else if (m->ysss) next = 030;
        break;
    case 07: {
        const MainWord *word = &pcb[m->word];
        next = word->call;
        m->pc = word->zero;
        if (next == 077) m->pc = (m->pc & ~15) | ((m->pc >> 4) & 15);
        break;
    }
    case 061: /* Z, RTV */
        if (vectors[m->pc] < 0) return BAD_VECTOR;
        m->pc = vectors[m->pc];
        break;
    case 071: case 076: case 056: case 014: /* T1, C0, N3, N7 */
        m->pc = (m->pc & ~63) | m->b;
        break;
    case 070: m->pc = m->b; break;
    case 066: {
        int digit = segments[m->pc < 64 ? m->pc : m->pc & 31];
        if (digit < 0) return BAD_SEGMENT;
        m->b = digit;
        break;
    }
    case 052: m->pc = ADDR(07, 02); break;

    /* Fast add. A2 reads the destination destructively. */
    case 073:
        m->pc = (m->pc & ~15) | (m->b & 15);
        m->b = (m->b & 48) | 15;
        break;
    case 063:
        if (!(m->f & 2)) next = 037;
        m->f &= ~2;
        break;
    case 037:
        if (m->pc & 15) m->pc--;
        else next = 023;
        break;
    case 023: m->pc = ADDR(07, 03); break;

    /* Expand constant streams through the D9 write. */
    case 035:
        if (indirect[m->pc] < 0) return BAD_POINTER;
        m->pc = indirect[m->pc];
        break;
    case 034:
        if (constants[m->pc] < 0) return BAD_CONSTANT;
        m->b = constants[m->pc];
        break;
    case 064: {
        static const uint8_t repeat[4] = {16, 16, 48, 0};
        if ((m->c & 15) == 9) next = 055;
        else if (!(m->b & 48)) next = 054;
        m->b = (m->b & 15) | repeat[m->b >> 4];
        m->c = (m->c + 1) & 15;
        break;
    }
    case 055: m->pc = ADDR(07, 01); break;

    /* ROM programs. The director lives in T IA2, the step count in T IA1. */
    case 077: case 075: case 031:
        m->c |= 16;
        m->w |= 2;
        m->f ^= 4;
        if (u == 031) m->pc = (m->pc & ~0xc0) | ((m->b & 12) << 4);
        m->b = 63;
        break;
    case 024: {
        int step = program[m->pc];
        if (step < 0) return (m->pc >= 256 && vectors[m->pc] >= 0) ? EXPECTED_STEP : BAD_STEP;
        m->b = step & 63;
        next = (step & 64) ? 014 : 04;
        break;
    }
    case 04: m->pc = ADDR(07, 0); break;
    }

    if ((lines & L_ITSB) && u != 073) m->b = (m->b & 48) | (m->pc & 15);
    if ((lines & L_ITBS) && u != 073) m->pc = (m->pc & ~15) | (m->b & 15);
    if (lines & L_IIBF) {
        if ((m->b & 15) == 9) m->f |= 2;
        m->b = (m->b & 48) | increment[m->b & 15];
    } else if (lines & L_IDBF) {
        m->b = (m->b & 48) | decrement[m->b & 15];
    }
    if (lines & L_IRDM) {
        unsigned index = cell(m->w, m->c, m->f >> 2);
        if (lines & L_ISAN) m->b &= m->core[index];
        m->core[index] = 0;
        if (u == 032) m->b |= 32;
        if (u == 051 && (m->f & 1)) m->b ^= 16;
    }
    if (lines & L_IWTM) {
        core_write(m, m->w, m->c, m->b, m->f >> 2);
        m->c &= 15;
        m->w &= 15;
    }
    m->control = next;
    m->ticks++;
    return 0;
}

static char *text(char *out, const char *s) {
    while (*s) *out++ = *s++;
    return out;
}

static char *address(char *out, int pc) {
    *out++ = '0' + ((pc >> 7) & 3);
    *out++ = '0' + ((pc >> 4) & 7);
    *out++ = '0' + ((pc >> 3) & 1);
    *out++ = '0' + (pc & 7);
    return out;
}

void machine_message(const Machine *m, int status, char *out) {
    const char *prefix = "main state ";
    switch (status) {
    case BAD_CONTROL:
        out = text(out, "control state ");
        *out++ = '0' + (m->control >> 3);
        *out++ = '0' + (m->control & 7);
        *out = 0;
        return;
    case BAD_STEP: prefix = "program step "; break;
    case BAD_VECTOR: prefix = "transfer vector "; break;
    case BAD_POINTER: prefix = "constant pointer "; break;
    case BAD_CONSTANT: prefix = "constant "; break;
    case BAD_SEGMENT:
        *text(out, "'no right-half decimal point in flowchart 00-15'") = 0;
        return;
    case EXPECTED_STEP: prefix = "expected a key or return at "; break;
    }
    out = address(text(out, prefix), m->pc);
    if (status == EXPECTED_STEP) out = address(text(out, ", found vector "), vectors[m->pc]);
    *out = 0;
}
