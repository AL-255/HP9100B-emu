// Small freestanding ABI for compiler-generated struct copies and the panel.
// Bulk memory instructions keep full-frame copies inside WebAssembly.
#include <stddef.h>

void *memcpy(void *dst, const void *src, size_t n) {
    return __builtin_memcpy(dst, src, n);
}

void *memmove(void *dst, const void *src, size_t n) {
    return __builtin_memmove(dst, src, n);
}

void *memset(void *dst, int value, size_t n) {
    return __builtin_memset(dst, value, n);
}

int memcmp(const void *a, const void *b, size_t n) {
    const unsigned char *left = a, *right = b;
    for (size_t i = 0; i < n; ++i)
        if (left[i] != right[i]) return left[i] - right[i];
    return 0;
}
