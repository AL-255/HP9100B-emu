/* Front panel and clock boundaries. Each worker (or calibration probe)
 * instantiates its own module, so no controller state is shared. */
#include "machine.h"
#include <stddef.h>

#define POLL ADDR(03, 01)
#define RUN_SLICE 65536
#define TRAIL_LIMIT 20
#define TRY(expr) do { int status = (expr); if (status) return status; } while (0)

enum Phase { IDLE, SYNC, RELEASED, SAMPLE, PROGRAM_FIRST, PROGRAM_SECOND, RETURN };
static const uint16_t target[] = {
    [SYNC] = POLL, [RELEASED] = POLL,
    [SAMPLE] = ADDR(00, 03), [PROGRAM_FIRST] = ADDR(026, 03),
    [PROGRAM_SECOND] = ADDR(026, 03), [RETURN] = POLL
};

static Machine cpu, checkpoint;
static bool active, stepping, finishing, angle, fixed, power, run;
static uint8_t digits, branch, saved_branch, key;
static enum Phase phase;
static uint16_t main_pc;
static unsigned stop_samples;
static uint32_t max_batch, run_slice, default_slice;
static char id[16], error_text[96], count_error[64];
static const char *message;
static bool busy;

static void apply_switches(void) {
    cpu.wheel = digits;
    cpu.yrad = angle;
    if (phase == IDLE) cpu.yrun = run;
    cpu.yfxd = fixed && cpu.yrun;
}

static void save(void) {
    if (active) return;
    checkpoint = cpu;
    saved_branch = branch;
    active = true;
}

static void rollback(void) {
    if (!active) return;
    cpu = checkpoint;
    main_pc = cpu.pc;
    branch = saved_branch;
    phase = IDLE;
    active = finishing = false;
    stop_samples = 0;
    apply_switches();
}

static void keyboard(uint8_t code, bool down) {
    cpu.key = code;
    cpu.ykdn = down;
    cpu.yskic = !down;
}

/* During CONT, SLRN checks for a physical STOP at LL12 (26-03).
 * Hold the key through both samples, just as for a PROGRAM key. */
static void request_stop(void) {
    if (stop_samples) return;
    stop_samples = 2;
    if (phase == RETURN) keyboard(041, true);
}

static void advance_key(void) {
    if (phase == SYNC) {
        phase = RELEASED;
    } else if (phase == RELEASED) {
        keyboard(key, true);
        phase = SAMPLE;
    } else if (phase == SAMPLE && !cpu.yrun) {
        phase = PROGRAM_FIRST;
    } else if (phase == PROGRAM_FIRST) {
        phase = PROGRAM_SECOND;
    } else if (phase == RETURN) {
        keyboard(077, false);
        stop_samples = 0;
        phase = IDLE;
        apply_switches();
    } else {
        if (stop_samples) keyboard(041, true);
        else keyboard(077, false);
        phase = RETURN;
    }
}

static int finish(void);

static int press(uint8_t code) {
    save();
    key = code;
    // At low rates even the released-key scan spans many frames. Keep
    // it interruptible so the user can inspect it or change the clock.
    if (!stepping && run_slice < default_slice) {
        phase = cpu.control || cpu.pc != POLL ? SYNC : RELEASED;
        return finish();
    }
    // Synchronize the idle display, then allow one released-key pass.
    while (cpu.control || cpu.pc != POLL) TRY(machine_tick(&cpu));
    do { TRY(machine_tick(&cpu)); } while (cpu.control || cpu.pc != POLL);
    keyboard(code, true);
    phase = SAMPLE;
    main_pc = cpu.pc;
    return stepping ? 0 : finish();
}

static int reset(void) {
    machine_init(&cpu);
    active = stepping = finishing = angle = fixed = false;
    stop_samples = 0;
    digits = 0;
    phase = IDLE;
    branch = 0;
    power = run = true;
    TRY(press(020));   /* CLR */
    digits = 2;
    apply_switches();
    return 0;
}

/* The address lines may carry constants or a return vector during a
 * microsequence. Hold the calling main box and the branch selected on A. */
static inline int clock_one(void) {
    const bool selecting = !cpu.control;
    TRY(machine_tick(&cpu));
    if (selecting) branch = cpu.branch;
    if (!cpu.control) {
        main_pc = cpu.pc;
        if (stop_samples && phase == RETURN && main_pc == ADDR(026, 03) &&
            !--stop_samples) keyboard(077, false);
        if (phase && main_pc == target[phase]) advance_key();
        if (main_pc == POLL && !phase) active = finishing = false;
    }
    return 0;
}

/* IRDM can temporarily erase a visible digit. Store the last complete
 * contents of X, Y, Z and P, so switches still work during a read. */
static uint8_t display[4][16];

static inline void capture_display(void) {
    __builtin_memcpy(display, cpu.core, 3 * 16);
    __builtin_memcpy(display[3], cpu.core + 5 * 16, 16);
}

/* Yield to the front panel periodically, retaining every flip-flop, open
 * memory read and keyboard signal. Only the firmware ends a program. */
static int finish(void) {
    finishing = active;
    if (!power) return 0;
    for (unsigned i = 0; active && i < run_slice; ++i) {
        TRY(clock_one());
        if (!cpu.control) capture_display();
    }
    return 0;
}

static bool running(void) {
    return power && active && (!stepping || finishing);
}

/* For large batches use the address pair to look up a mask of branches
 * already visited. Only the distinct edges are emitted, in visit order.
 * Control has 64 x 64 pairs. The main ROM has 870 direct outcomes.
 * Even allowing every ITBS to use all 16 secondaries, every @TV to use
 * all 64 vectors and all @STEP/@CONT sites to use all program returns
 * leaves the number of main edges under the same capacity. */
typedef struct { uint16_t from, to, branch; } Edge;
typedef struct { uint32_t count; Edge edges[4096]; } Path;
static Path main_path, control_path;
static uint8_t main_seen[512][512], control_seen[64][64];
static enum { NO_PATH, TRAIL, EDGES } paths;

static inline void record(Path *path, uint8_t *seen, uint16_t from, uint16_t to,
                          uint8_t outcome, bool compact) {
    if (compact) {
        uint8_t mask = 1u << outcome;
        if (*seen & mask) return;
        *seen |= mask;
    }
    if (path->count >= sizeof(path->edges) / sizeof(Edge)) __builtin_trap();
    path->edges[path->count++] = (Edge){from, to, outcome};
}

static void clear_paths(void) {
    if (paths == EDGES) {
        for (unsigned i = 0; i < main_path.count; ++i) {
            Edge e = main_path.edges[i];
            main_seen[e.from][e.to] = 0;
        }
        for (unsigned i = 0; i < control_path.count; ++i) {
            Edge e = control_path.edges[i];
            control_seen[e.from][e.to] = 0;
        }
    }
    main_path.count = control_path.count = 0;
    paths = NO_PATH;
}

/* Persistent state, version 1. Each field list fixes the order and maximum
 * value of the bytes on disk. Never read untrusted bytes as C bools, or
 * persist the native padding, pointers or transient events in a Snapshot. */
#define SAVE_FORMAT 0x01425048u /* "HPB" and version, little endian */
#define MACHINE_BYTES(X) \
    X(control,63) X(b,63) X(c,31) X(w,63) X(f,31) X(e,15) \
    X(key,63) X(wheel,9) X(branch,3) X(error,1) \
    X(yrun,1) X(yrad,1) X(yfxd,1) X(ykdn,1) X(ycha,1) X(ycod,1) \
    X(ygnps,1) X(yskic,1) X(ycps,1) X(ndsp,1) X(ndgo,1) X(npse,1) \
    X(ysst,1) X(yssr,1) X(ysss,1) X(lnrun,1) X(override_yskd,1) X(yskd,1)
#define PANEL_BYTES(X) \
    X(active,1) X(stepping,1) X(finishing,1) X(angle,1) X(fixed,1) \
    X(power,1) X(run,1) X(digits,9) X(branch,3) X(saved_branch,3) \
    X(key,63) X(phase,RETURN) X(stop_samples,2)

#define BYTE_FIELD(name, max) uint8_t name;
typedef struct {
    uint64_t ticks;
    uint16_t pc, word;
    MACHINE_BYTES(BYTE_FIELD)
    uint8_t core[640];
} SavedMachine;

static struct {
    uint32_t checksum, format;
    SavedMachine cpu, checkpoint;
    uint8_t display[4][16];
    uint16_t main_pc;
    PANEL_BYTES(BYTE_FIELD)
    uint8_t reserved;
} state;
#undef BYTE_FIELD
_Static_assert(sizeof(state) == 1448, "unexpected saved state layout");

static uint32_t state_checksum(void) {
    const uint8_t *bytes = (const uint8_t *)&state;
    uint32_t hash = 2166136261u;
    for (unsigned i = sizeof(state.checksum); i < sizeof(state); ++i)
        hash = (hash ^ bytes[i]) * 16777619u;
    return hash;
}

static void save_machine(SavedMachine *s, const Machine *m) {
    s->ticks = m->ticks;
    s->pc = m->pc;
    s->word = m->word;
#define WRITE_BYTE(name, max) s->name = m->name;
    MACHINE_BYTES(WRITE_BYTE)
#undef WRITE_BYTE
    __builtin_memcpy(s->core, m->core, sizeof(s->core));
}

__attribute__((export_name("panel_save_size")))
uint32_t panel_save_size(void) { return sizeof(state); }

__attribute__((export_name("panel_save")))
uint8_t *panel_save(void) {
    state.format = SAVE_FORMAT;
    save_machine(&state.cpu, &cpu);
    save_machine(&state.checkpoint, &checkpoint);
    __builtin_memcpy(state.display, display, sizeof(display));
    state.main_pc = main_pc;
#define WRITE_BYTE(name, max) state.name = name;
    PANEL_BYTES(WRITE_BYTE)
#undef WRITE_BYTE
    state.reserved = 0;
    state.checksum = state_checksum();
    return (uint8_t *)&state;
}

static bool read_machine(Machine *m, const SavedMachine *s) {
    if (s->pc >= 512 || s->word >= 512) return false;
    m->ticks = s->ticks;
    m->pc = s->pc;
    m->word = s->word;
#define READ_BYTE(name, max) if (s->name > max) return false; m->name = s->name;
    MACHINE_BYTES(READ_BYTE)
#undef READ_BYTE
    if (!control_lines[m->control]) return false;
    for (unsigned i = 0; i < sizeof(s->core); ++i)
        if (s->core[i] >= 64) return false;
    __builtin_memcpy(m->core, s->core, sizeof(m->core));
    return true;
}

__attribute__((export_name("panel_restore")))
bool panel_restore(void) {
    if (state.format != SAVE_FORMAT || state.checksum != state_checksum() ||
        state.reserved || state.main_pc >= 512 ||
        (!state.active && (state.phase || state.finishing)) ||
        state.digits != state.cpu.wheel) return false;
#define CHECK_BYTE(name, max) if (state.name > max) return false;
    PANEL_BYTES(CHECK_BYTE)
#undef CHECK_BYTE
    for (unsigned i = 0; i < sizeof(display); ++i)
        if (((const uint8_t *)state.display)[i] >= 64) return false;
    Machine current, previous;
    if (!read_machine(&current, &state.cpu) ||
        !read_machine(&previous, &state.checkpoint)) return false;

    cpu = current;
    checkpoint = previous;
    __builtin_memcpy(display, state.display, sizeof(display));
    main_pc = state.main_pc;
#define READ_BYTE(name, max) name = state.name;
    PANEL_BYTES(READ_BYTE)
#undef READ_BYTE
    clear_paths();
    return true;
}
#undef MACHINE_BYTES
#undef PANEL_BYTES

static int step(bool control, uint32_t count, uint32_t tick_budget) {
    if (!count || count > max_batch) {
        message = count_error;
        return 0;
    }
    if (!stepping || !power) {
        message = "Switch the calculator on and open Flow Chart first.";
        return 0;
    }
    finishing = false;
    // Automatic Main playback is bounded by real control clocks as well
    // as the selected instruction rate. Zero leaves manual steps unchanged.
    const uint64_t stop = tick_budget ? cpu.ticks + tick_budget : UINT64_MAX;
    bool compact = count > TRAIL_LIMIT;
    paths = compact ? EDGES : count > 1 ? TRAIL : NO_PATH;
    for (uint32_t i = 0; i < count && cpu.ticks < stop; ++i) {
        Machine before;
        const bool was_active = active;
        const uint8_t old_branch = branch;
        if (tick_budget) before = cpu;
        if (!active) save();
        uint16_t source = main_pc;
        uint8_t u = cpu.control;
        TRY(clock_one());
        if (control) {
            if (paths) record(&control_path, &control_seen[u][cpu.control], u,
                              cpu.control, 0, compact);
            if (cpu.control) continue;
            if (i + 1 < count) capture_display();
        } else {
            while (cpu.control && cpu.ticks < stop) TRY(clock_one());
            if (tick_budget && cpu.control) {
                // The instruction straddles the frame boundary. Undo even
                // destructive reads. main_pc and phase only change at A.
                cpu = before;
                active = was_active;
                branch = old_branch;
                break;
            }
        }
        if (paths) record(&main_path, &main_seen[source][main_pc], source,
                          main_pc, branch, compact);
    }
    return 0;
}

static char glyph(uint8_t digit) {
    return digit & 040 ? ' ' : "0123456789-ab.cd"[digit & 017];
}

static char sign(uint8_t digit) {
    return digit & 020 ? '-' : '+';
}

static void floating_row(char *out, const uint8_t *r) {
    *out++ = sign(r[9]);
    *out++ = glyph(r[9]);
    *out++ = '.';
    for (int i = 8; i >= 0; --i) *out++ = glyph(r[i]);
    while (out[-1] == ' ') --out;
    *out++ = ' ';
    *out++ = ' ';
    *out++ = sign(r[11]);
    *out++ = glyph(r[11]);
    *out++ = glyph(r[10]);
    *out = 0;
}

/* Round the magnitude at the wheel position, including both guard
 * digits. Values that need more than ten positions stay in FLOAT. */
static bool fixed_row(char *out, const uint8_t *r) {
    int tens = r[11] & 15, units = r[10] & 15;
    if (tens > 9 || units > 9) return false;
    int exponent = (10 * tens + units) * (r[11] & 020 ? -1 : 1);
    int places = cpu.wheel;
    if (exponent + 1 + places > 10) return false;
    static const uint8_t order[] = {9,8,7,6,5,4,3,2,1,0,13,12}; /* D9..D0, G1, G0 */
    uint64_t value = 0;
    for (int i = 0; i < 12; ++i) {
        int digit = r[order[i]] & 15;
        if (digit > 9) return false;
        value = 10 * value + digit;
    }
    int shift = 11 - exponent - places;
    if (shift > 12) {
        value = 0;
    } else {
        uint64_t scale = 1;
        while (shift-- > 0) scale *= 10;
        value = (value + scale / 2) / scale;
    }
    if (value >= 10000000000ULL) return false;
    char chars[12], *end = chars + sizeof(chars), *p = end;
    for (int i = 0; i < places; ++i, value /= 10) *--p = '0' + value % 10;
    *--p = '.';
    do {
        *--p = '0' + value % 10;
        value /= 10;
    } while (value);
    *out++ = sign(r[9]);
    while (p != end) *out++ = *p++;
    *out = 0;
    return true;
}

static char rows[3][18];
static void format_display(void) {
    if (!cpu.control) capture_display();
    for (int i = 0; i < 3; ++i) {
        char *out = rows[i];
        uint8_t *r = display[2 - i];
        if (!power) {
            out[0] = 0;
        } else if (!run && i == 0) {
            r = display[3];
            out[0] = sign(r[9]);
            out[1] = glyph(r[9]);
            out[2] = '.';
            out[3] = glyph(r[8]);
            for (int j = 4; j < 14; ++j) out[j] = ' ';
            out[14] = glyph(r[11]);
            out[15] = glyph(r[10]);
            out[16] = 0;
        } else if (!run || !fixed || !fixed_row(out, r)) {
            floating_row(out, r);
        }
    }
}

static bool matches(const char *name) {
    const char *p = id;
    while (*p && *p == *name) ++p, ++name;
    return *p == *name;
}

static int enter_key(void) {
    if (power && phase && cpu.yrun && key == 047 && matches("STOP")) {
        request_stop();
    } else if (phase != IDLE) {
        busy = true;
        message = "previous key is still running, please wait";
    } else if (!power) {
        message = "Switch the calculator on to enter keys.";
    } else if (matches("RECORD") || matches("ENTER")) {
        message = "The magnetic card reader is unavailable.";
    } else if (run && (matches("PRINT") || matches("FMT"))) {
        message = "The printer is unavailable.";
    } else {
        if (matches("X<-()")) return press(067);  /* HYPER */
        for (unsigned i = 0; i < 64; ++i)
            if (matches(key_names[i])) return press(i);
        message = "Unknown calculator key.";
    }
    return 0;
}

static int change(int value, bool boolean) {
    if (matches("digits")) {
        if (boolean || value < 0 || value > 9) {
            message = "Expected a decimal wheel position from 0 to 9.";
            return 0;
        }
        digits = value;
    } else if (boolean && matches("mode")) {
        if (value != run && phase) {
            if (cpu.yrun && key == 047) request_stop();
            TRY(finish());
        }
        run = value;
    } else if (boolean && matches("power")) {
        power = value;
    } else if (boolean && matches("angle")) {
        angle = value;
    } else if (boolean && matches("format")) {
        fixed = value;
    } else {
        message = "Invalid switch setting.";
        return 0;
    }
    apply_switches();
    return 0;
}

/* The adapter supplies typed arguments. -1 denotes an invalid integer. */
enum Action { INIT, RESET, CHANGE, KEY, DEBUG, STEP_MAIN, STEP_CONTROL, FINISH, RESUME };
static int handle(enum Action action, int value, bool boolean, uint32_t tick_budget) {
    switch (action) {
    case INIT: return 0;
    case RESET: return reset();
    case CHANGE: return change(value, boolean);
    case KEY: return enter_key();
    case DEBUG:
        stepping = value;
        finishing = false;
        return stepping ? 0 : finish();
    case STEP_MAIN: case STEP_CONTROL:
        return step(action == STEP_CONTROL, value, tick_budget);
    case FINISH: return finish();
    case RESUME: return running() ? finish() : 0;
    default:
        message = "Invalid front panel request.";
        return 0;
    }
}

/* Flat wasm32 words, in the order decoded in simulator.js. Text and path
 * pointers refer to buffers valid until the next dispatch. */
typedef struct {
    const char *z, *y, *x, *message;
    uint32_t ticks_low, ticks_high, error, busy, angle, fixed, power, run, digits;
    uint32_t stepping, main, control, pc, active, branch;
    const char *key, *test, *signals, *lines, *core;
    uint32_t b, c, w, f, e, key_code, paths;
    const Path *control_path, *main_path;
    uint32_t running;
} Snapshot;
_Static_assert(sizeof(Snapshot) == 34 * 4, "simulator.js expects 34 wasm32 words");
_Static_assert(offsetof(Path, edges) == 4 && sizeof(Edge) == 6, "unexpected path layout");

__attribute__((export_name("panel_init")))
char *panel_init(uint32_t limit, uint32_t slice) {
    max_batch = limit;
    default_slice = run_slice = slice ? slice : RUN_SLICE;
    const char *prefix = "Expected an integer step count from 1 to ";
    char *out = count_error;
    while (*prefix) *out++ = *prefix++;
    char reverse[10];
    int n = 0;
    do {
        reverse[n++] = '0' + limit % 10;
        limit /= 10;
    } while (limit);
    while (n) *out++ = reverse[--n];
    *out++ = '.';
    *out = 0;
    if (reset()) __builtin_trap();
    return id;
}

__attribute__((export_name("panel_dispatch")))
const Snapshot *panel_dispatch(enum Action action, int value, bool boolean, uint32_t tick_budget) {
    clear_paths();
    busy = false;
    message = "";
    // A zero-length timed slice accepts the input while waiting for the
    // next clock. Untimed callers retain the original slice size.
    run_slice = default_slice;
    if ((action == KEY || action == CHANGE || action == DEBUG || action == RESUME)
        && tick_budget < default_slice) run_slice = tick_budget;
    int status = handle(action, value, boolean, tick_budget);
    if (status) {
        machine_message(&cpu, status, error_text);
        message = error_text;
        rollback();
        clear_paths();
    }

    format_display();
    static Snapshot result;
    static char core[641];
    if (stepping) {
        static const char alphabet[] = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
        for (unsigned i = 0; i < sizeof(cpu.core); ++i)
            core[i] = alphabet[cpu.core[i]];
    }
    result = (Snapshot){
        rows[0], rows[1], rows[2], message,
        cpu.ticks, cpu.ticks >> 32, power && cpu.error, busy, angle, fixed, power, run, digits,
        stepping, main_pc, cpu.control, cpu.pc, active, branch,
        phase ? key_names[key] : NULL, main_tests[main_pc], main_signals[main_pc],
        control_lines[cpu.control], core, cpu.b, cpu.c, cpu.w, cpu.f, cpu.e, cpu.key,
        paths, &control_path, &main_path, running()
    };
    return &result;
}
