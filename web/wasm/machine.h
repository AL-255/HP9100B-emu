#ifndef HP9100B_MACHINE_H
#define HP9100B_MACHINE_H

#include <stdbool.h>
#include <stdint.h>

/* An address such as 24-16 is ADDR(024, 016), two octal fields. */
#define ADDR(primary, secondary) (((primary) << 4) | (secondary))

typedef struct {
    uint64_t ticks;
    uint16_t pc;
    uint8_t control, b, c, w, f, e, key, wheel, branch;
    bool error;
    bool yrun, yrad, yfxd, ykdn, ycha, ycod, ygnps, yskic, ycps;
    bool ndsp, ndgo, npse, ysst, yssr, ysss, lnrun;
    /* 16 cells each, X, Y, Z, T, A, P, Yc, Zc, +0..+f, -0..-f. */
    uint8_t core[640];
    uint16_t word;  /* PCB word latched at instruction selection */
    bool override_yskd, yskd; /* Normally driven by YKDN. */
} Machine;

extern const char *const key_names[64];
extern const char *const main_tests[512];
extern const char *const main_signals[512];
extern const char *const control_lines[64];

void machine_init(Machine *cpu);
/* Return zero on completion. On error the clock has not advanced. */
int machine_tick(Machine *cpu);
void machine_message(const Machine *cpu, int status, char *out); /* 96 bytes */
uint8_t core_read(const Machine *cpu, int w, int c, int f52);
void core_write(Machine *cpu, int w, int c, int value, int f52);

#endif
