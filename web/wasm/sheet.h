#ifndef HP9100B_SHEET_H
#define HP9100B_SHEET_H

#include <stdint.h>

/* Copy the bytes of NN.bin into the input area before loading slot 0 or 1.
   A successful load returns 1. Each module instance owns both slots. */
uint8_t *sheet_input(void);
uint32_t sheet_capacity(void);
int sheet_load(int slot, uint32_t bytes);

/* Opaque RGBA. Stride is in pixels. (cx,cy) in the 4400 × 2981 drawing
   maps to the middle of the viewport. Scale is pixels per drawing unit. */
void sheet_draw(uint32_t *rgba, int stride, int width, int height, int slot,
                double scale, double cx, double cy);

#endif
