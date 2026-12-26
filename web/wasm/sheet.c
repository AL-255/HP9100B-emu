/* HP 9100B drawing sampler. One module instance per chart, with two slots
   so the old sheet can remain visible during a change of page. */
#include "sheet.h"
#include <stddef.h>

void *memset(void *, int, size_t);

#ifdef __wasm__
#define EXPORT(name) __attribute__((export_name(#name)))
#else
#define EXPORT(name)
#endif

/* See prepare_sheets.py. The border is at least one texel wide even at
   1/32 scale. Store successively smaller levels after the full-size page. */
enum { W = 4480, H = 3072, X_PAD = (W-4400)/2, Y_PAD = (H-2981)/2, LAST = 32 };
static uint8_t pixels[2][W * H * 4 / 3];
static _Alignas(uint32_t) uint8_t input[1 << 20];
static int loaded[2];

EXPORT(sheet_input)
uint8_t *sheet_input(void) { return input; }

EXPORT(sheet_capacity)
uint32_t sheet_capacity(void) { return sizeof input; }

/* Check packet bounds before replacing a slot. The high bit selects ink
   (two 4-bit samples per byte), otherwise this is a white run. */
static int valid(uint32_t size) {
    if (size > sizeof input || size < 4 || input[0] != 'H' || input[1] != 'P' ||
        input[2] != 'G' || input[3] != '1') return 0;
    uint32_t pos = 4, count = 0;
    while (pos < size) {
        unsigned packet = input[pos++];
        unsigned n = 1 + (packet & 127);
        count += n;
        if (packet & 128) pos += (n + 1) / 2;
    }
    return pos == size && count == W * H;
}

EXPORT(sheet_load)
int sheet_load(int slot, uint32_t bytes) {
    if ((unsigned)slot >= 2 || !valid(bytes)) return 0;
    uint8_t *src = pixels[slot], *out = src;
    memset(src, 255, W * H);
    for (uint32_t pos = 4; pos < bytes;) {
        unsigned packet = input[pos++];
        unsigned n = 1 + (packet & 127);
        if (packet & 128) {
            for (unsigned i = 0; i + 1 < n; i += 2) {
                unsigned pair = input[pos++];
                out[i] = (pair >> 4) * 17;
                out[i+1] = (pair & 15) * 17;
            }
            if (n & 1) out[n-1] = (input[pos++] >> 4) * 17;
        }
        out += n;
    }

    /* Area-average ink coverage once on load. Whole-sheet views can then
       sample thin lines and lettering without scanning the full page. */
    for (int w = W, h = H; w > W / LAST; w /= 2, h /= 2) {
        for (int y = 0; y < h; y += 2) {
            for (int x = 0; x < w; x += 2) {
                *out++ = (src[x] + src[x+1] + src[x+w] + src[x+w+1] + 2) >> 2;
            }
            src += 2 * w;
        }
    }
    loaded[slot] = 1;
    return 1;
}

static int clip(double edge, int limit) {
    if (edge <= 0) return 0;
    if (edge >= limit) return limit;
    int i = (int)edge;
    return i + (edge > i);
}

EXPORT(sheet_draw)
void sheet_draw(uint32_t *rgba, int stride, int width, int height, int slot,
                double scale, double cx, double cy) {
    if (width <= 0 || height <= 0 || stride < width) return;
    if ((unsigned)slot >= 2 || !loaded[slot] || !(scale >= .0001 && scale <= 256) ||
        !(cx > -1e6 && cx < 1e6 && cy > -1e6 && cy < 1e6)) {
        for (int y = 0; y < height; ++y) memset(rgba + y * stride, 255, width * 4);
        return;
    }
    const uint8_t *image = pixels[slot];
    int w = W, h = H;
    double zoom = scale;
    while (zoom < .7 && w > W / LAST) {
        image += w * h;
        w /= 2;
        h /= 2;
        zoom *= 2;
    }

    /* Project the centres of the outer texels, then clip before sampling.
       The last texel in each direction is reserved for interpolation. */
    double left = (width - 1 + zoom) * .5 - (cx + X_PAD) * scale;
    double top = (height - 1 + zoom) * .5 - (cy + Y_PAD) * scale;
    int x0 = clip(left, width), x1 = clip(left + (w-1) * zoom, width);
    int y0 = clip(top, height), y1 = clip(top + (h-1) * zoom, height);

    /* 13.19 fixed-point coordinates have ample range for the 4480-wide
       source. Use the top eight fractional bits for bilinear weights. */
    enum { SHIFT = 19 };
    double unit = (1u << SHIFT) / zoom;
    uint32_t step = (uint32_t)unit;
    for (int y = 0; y < height; ++y) {
        uint32_t *row = rgba + y * stride;
        if (y < y0 || y >= y1 || x0 >= x1) {
            memset(row, 255, width * 4);
            continue;
        }
        if (x0) memset(row, 255, x0 * 4);
        if (x1 < width) memset(row + x1, 255, (width - x1) * 4);
        uint32_t v = (uint32_t)((y - top) * unit);
        int wy = (v >> (SHIFT - 8)) & 255;
        const uint8_t *line = image + (v >> SHIFT) * w;
        uint32_t u = (uint32_t)((x0 - left) * unit);
        for (int x = x0; x < x1; ++x, u += step) {
            int wx = (u >> (SHIFT - 8)) & 255;
            const uint8_t *p = line + (u >> SHIFT);
            int a = p[0] * (256 - wx) + p[1] * wx;
            int b = p[w] * (256 - wx) + p[w+1] * wx;
            uint32_t gray = (a * (256 - wy) + b * wy + 32768) >> 16;
            row[x] = 0xff000000u | (gray * 0x010101u);
        }
    }
}
