#ifndef HP9100B_TRAVEL_H
#define HP9100B_TRAVEL_H
#include <stdbool.h>
#include <stdint.h>

#define EXPORT(name) __attribute__((export_name(#name)))
typedef struct { double x, y; } Point;
typedef struct { uint16_t page, x, y, w, h; } Box;
typedef struct { uint16_t from, to; uint8_t branch; } Edge;

typedef struct {
    double x, y;               // marker centre in drawing coordinates
    double w, h, ball, alpha;  // pixel size and transition to a dot
    Point camera[2];           // outgoing and incoming sheet centres
    double fade;               // fraction of incoming image
} Pose;

typedef struct {
    int width, height;
    double scale, ratio;
    bool fixed;
} View;

extern View view;
extern const Point middle;
extern const Box *destination;
extern int slots[2];
extern double duration;

int departure_page(void);
int page_number(unsigned key);
const Pose *pose(double elapsed);
void trace_edges(void);
void segment(Point a, Point b);

static inline double min(double a, double b) { return a < b ? a : b; }
static inline double max(double a, double b) { return a > b ? a : b; }
static inline double unit(double x) { return min(1, max(0, x)); }

#endif
