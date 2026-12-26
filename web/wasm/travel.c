/* Follow the printed connections in their original 4400 x 2981 plane.
 * A new move replaces an in-progress animation, never the machine state. */
#include "travel.h"

typedef struct { int16_t x, y; } Coordinate;
typedef struct { uint32_t code; uint16_t offset; uint8_t count; int8_t cut; } Wire;
#include "charts.inc"

enum { ANY = 576, ARRIVAL = 3 };
const Point middle = {2200, 1490.5};
const Box *destination;
int slots[2];
double duration;

EXPORT(page_number)
int page_number(unsigned key) {
    return key < ANY ? boxes[key].page : 0;
}

static const Wire *lookup(int from, int to, int branch) {
    unsigned code = (from * (ANY+1) + to) * 4 + branch;
    int lo = 0, hi = sizeof wires / sizeof *wires;
    while (lo < hi) {
        int i = (lo + hi) / 2;
        if (wires[i].code == code) return wires + i;
        if (wires[i].code < code) lo = i + 1;
        else hi = i;
    }
    return 0;
}

EXPORT(has_loop)
bool has_loop(unsigned key) {
    return page_number(key) && lookup(key, key, 0);
}

typedef struct { Point point[LONGEST + 2]; int n; } Leg;

static void extend(Leg *leg, const Wire *wire, int start, int end) {
    for (int i = start; i < end; ++i) {
        Coordinate p = points[wire->offset + i];
        leg->point[leg->n++] = (Point){p.x, p.y};
    }
}

static Point centre(const Box *box) { return (Point){box->x, box->y}; }

/* Preserve both sides of a break. An unrecorded path has no ink between
 * the two boxes, even if they are on the same page. */
static bool connect(Edge edge, Leg legs[2]) {
    int a = edge.from, b = edge.to, branch = edge.branch;
    const Wire *w = branch && branch < ARRIVAL ? lookup(a,b,branch) : 0;
    if (!w && branch) w = lookup(a,b,1);
    if (!w) w = lookup(a,b,0);
    if (!w) w = lookup(a,ANY,0);
    int cut = w ? w->cut : 0;
    bool broken = cut >= 0 || boxes[a].page != boxes[b].page;
    legs[0].point[0] = centre(boxes+a);
    legs[0].n = 1;
    legs[1].n = 0;
    if (w) extend(legs,w,0,cut < 0 ? w->count : cut);
    if (broken) {
        if (w && cut >= 0 && cut < w->count) {
            extend(legs+1,w,cut,w->count);
        } else {
            const Wire *entry = lookup(a,b,ARRIVAL);
            if (!entry) entry = lookup(ANY,b,0);
            if (entry) extend(legs+1,entry,0,entry->count);
        }
    }
    Leg *last = legs + broken;
    last->point[last->n++] = centre(boxes+b);
    return broken;
}

static Point mix(Point a, Point b, double t) {
    return (Point){a.x + (b.x-a.x)*t, a.y + (b.y-a.y)*t};
}

static double distance(Point a, Point b) {
    double x = b.x-a.x, y = b.y-a.y;
    return __builtin_sqrt(x*x + y*y);
}

/* Arc lengths are computed once per step, with quadratic interpolation
 * confined to the immediate vicinity of each measured bend. */
typedef struct {
    Point point[LONGEST*5 + 2];
    double at[LONGEST*5 + 2], length;
    int last;
} Curve;
static Curve paths[2];

static void append(Curve *curve, Point p) {
    double d = distance(p, curve->point[curve->last]);
    if (!d) return;
    curve->length += d;
    int i = ++curve->last;
    curve->point[i] = p;
    curve->at[i] = curve->length;
}

static void round_corners(Curve *curve, const Leg *leg) {
    const Point *p = leg->point;
    curve->point[0] = p[0];
    curve->last = 0;
    curve->length = 0;
    for (int i = 1; i+1 < leg->n; ++i) {
        double before = distance(p[i-1],p[i]), after = distance(p[i],p[i+1]);
        double r = min(8, min(before,after)/3);
        if (!r) { append(curve,p[i]); continue; }
        Point a = mix(p[i],p[i-1],r/before), b = mix(p[i],p[i+1],r/after);
        for (int j = 0; j <= 4; ++j) {
            double t = j * .25;
            append(curve, mix(mix(a,p[i],t),mix(p[i],b,t),t));
        }
    }
    append(curve,p[leg->n-1]);
}

static Point along(const Curve *curve, double d) {
    if (d <= 0) return curve->point[0];
    if (d >= curve->length) return curve->point[curve->last];
    int i = 1;
    while (curve->at[i] < d) ++i;
    return mix(curve->point[i-1], curve->point[i],
               (d-curve->at[i-1]) / (curve->at[i]-curve->at[i-1]));
}

static const Box *source;
int departure_page(void) { return source->page; }
static Edge edges[4096];
static unsigned edge_count;
static double phase, gap, split;

EXPORT(add_edge)
void add_edge(unsigned from, unsigned to, unsigned branch) {
    if (edge_count < sizeof edges / sizeof *edges && page_number(from) && page_number(to))
        edges[edge_count++] = (Edge){from,to,branch};
}

void trace_edges(void) {
    Leg legs[2];
    int page = destination->page;
    for (unsigned i = 0; i < edge_count; ++i) {
        Edge edge = edges[i];
        bool here = boxes[edge.from].page == page, there = boxes[edge.to].page == page;
        if (!here && !there) continue;
        int last = connect(edge, legs);
        for (int j = !here; j <= (there ? last : 0); ++j)
            for (int k = 1; k < legs[j].n; ++k)
                segment(legs[j].point[k-1], legs[j].point[k]);
    }
}

/* A negative duration requests one composite trace instead of a timed move. */
EXPORT(move)
double move(unsigned from, int old_slot, unsigned to, int new_slot,
            unsigned branch, double budget, bool batch) {
    duration = edge_count = 0;
    destination = 0;
    if (!page_number(to) || (unsigned)new_slot > 1) return 0;
    destination = boxes + to;
    slots[1] = new_slot;
    if (!page_number(from) || (unsigned)old_slot > 1 || !(budget > 0)) return 0;
    slots[0] = old_slot;
    source = boxes + from;
    if (batch || budget < 40) {
        if (!batch) add_edge(from,to,branch);
        return duration = -1;
    }
    Leg legs[2];
    bool broken = connect((Edge){from,to,branch},legs);
    round_corners(paths,legs);
    if (broken) round_corners(paths+1,legs+1);
    double length = paths[0].length + (broken ? paths[1].length : 0);
    duration = min(.94*budget, min(1150, 345 + 14*__builtin_sqrt(length) + 110*broken));
    phase = min(.24, 132 / duration);
    gap = broken ? .14 : 0;
    split = broken ? phase + (1-2*phase-gap) * (paths[0].length+80)/(length+160) : 1-phase;
    return duration;
}

static double ease(double t) {
    t = unit(t);
    return t*t*(3-2*t);
}

EXPORT(pose)
const Pose *pose(double elapsed) {
    static Pose out;
    if (!destination) return 0;
    double t = duration > 0 ? unit(elapsed/duration) : 1;
    bool incoming = t >= 1 || (gap && t >= split + gap/2);
    const Box *box = incoming ? destination : source;
    Point p = centre(box);
    out.camera[0] = out.camera[1] = view.fixed ? middle : p;
    out.fade = incoming;
    out.alpha = 1;
    double ball = 0;
    if (t < 1) {
        ball = ease(min(t,1-t)/phase);
        const Curve *road = paths + incoming;
        double start = incoming ? split+gap : phase;
        double end = incoming ? 1-phase : split;
        double progress = ease((t-start)/(end-start));
        double d = progress * road->length;
        p = along(road,d);
        if (!view.fixed) {
            // Lag vanishes at both stops and cannot exceed 46 CSS pixels.
            double lag = 4*progress*(1-progress)*min(road->length*.21,46*view.ratio/view.scale);
            out.camera[incoming] = along(road,d-lag);
        }
        if (gap && t >= split && t <= split+gap) {
            double crossing = (t-split)/gap;
            out.fade = ease(crossing);
            out.alpha = 1-ease(4*min(crossing,1-crossing));
            if (!view.fixed) {
                out.camera[0] = along(paths,paths[0].length);
                out.camera[1] = along(paths+1,0);
            }
        }
    }
    double size = (view.fixed ? 7 : 12) * view.ratio;
    double padding = (view.fixed ? 2 : 10) * view.ratio;
    out.x = p.x;
    out.y = p.y;
    out.ball = ball;
    out.w = (1-ball)*(box->w*view.scale+padding) + ball*size;
    out.h = (1-ball)*(box->h*view.scale+padding) + ball*size;
    return &out;
}
