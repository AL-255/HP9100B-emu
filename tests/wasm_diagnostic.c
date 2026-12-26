/* HP service manual Appendix B. Load the two sides of 09100-76501 as
 * unpacked six-bit cells through diagnostic_card() before calling diagnostic().
 * No OS calls, so the same check runs in a native test or a bare Wasm module.
 */
#include "machine.h"

#define POLL ADDR(03, 01)
#define CHECK(condition) do { if (!(condition)) return __LINE__; } while (0)

static Machine cpu;
static uint8_t card[28 * 14];

unsigned machine_size(void) { return sizeof(Machine); }
uint8_t *diagnostic_card(void) { return card; }
uint64_t diagnostic_ticks(void) { return cpu.ticks; }

static bool reach(int pc) {
    const uint64_t end = cpu.ticks + 8000000;
    do {
        if (machine_tick(&cpu)) return false;
    } while ((cpu.control || cpu.pc != pc) && cpu.ticks < end);
    return cpu.control == 0 && cpu.pc == pc;
}

static bool press(int code) {
    if (!reach(POLL)) return false;  /* released-key refresh */
    cpu.key = code;
    cpu.ykdn = true;
    cpu.yskic = false;
    if (!reach(ADDR(0, 03))) return false;
    cpu.key = 077;
    cpu.ykdn = false;
    cpu.yskic = true;
    return reach(POLL);
}

static bool next_pause(void) {
    int pc = core_read(&cpu, 025, 16, 1);
    for (int i = 0; i < 32; i++) {
        if (!reach(ADDR(01, 010))) return false;
        cpu.ycps = true;
        if (machine_tick(&cpu)) return false;
        cpu.ycps = false;
        if (!reach(POLL)) return false;
        if (core_read(&cpu, 025, 16, 1) != pc) return true;
    }
    return false;
}

int diagnostic(void) {
    /* The word/character selectors skip the two overlaid sign positions. */
    static const uint8_t position[14] = {0,1,2,3,4,5,6,7,8,9,11,12,14,15};
    machine_init(&cpu);
    cpu.yrad = true;
    CHECK(reach(POLL));
    CHECK(press(020));  /* CLR */
    CHECK(press(046));  /* END */
    for (int row = 0; row < 28; row++) {
        int w = (row < 14 ? 020 : 060) | position[row % 14];
        for (int i = 0; i < 14; i++)
            core_write(&cpu, w, position[i], card[row * 14 + i], 0);
    }
    CHECK(press(047));  /* CONT */
    /* Three consecutive PAUSE instructions at -b6, -b7 and -b8. */
    for (int i = 0; i <= 30; i++) {
        if (i) CHECK(next_pause());
        CHECK(core_read(&cpu, 025, 16, 0) == 034);
        CHECK(core_read(&cpu, 025, 16, 1) == 027 + i % 3);
        for (int col = 0; col < 12; col++) {
            /* X and Z display dashes. D9 and E1 also carry minus signs. */
            int mask = (col == 9 || col == 11) ? 63 : 47;
            int c = position[col];
            CHECK((core_read(&cpu, 0, c, 0) & mask) == (26 & mask));
            CHECK((core_read(&cpu, 1, c, 0) & mask) == (26 & mask));
            CHECK((core_read(&cpu, 2, c, 0) & mask) == i / 3 % 10);
        }
    }
    return 0;
}
