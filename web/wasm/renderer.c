/* Pixel compositor for one ROM pane. JavaScript only transfers the completed
 * image. Pixels are RGBA bytes, packed as 0xAABBGGRR on little-endian Wasm. */
#include "sheet.h"
#include "travel.h"

enum { MAX_WIDTH = 1920, MAX_HEIGHT = 1440, CAPACITY = MAX_WIDTH*MAX_HEIGHT };
View view;
static uint32_t frame[CAPACITY];
static uint8_t feather[CAPACITY];

typedef struct {
    int page;
    Point camera;
    uint32_t pixels[CAPACITY];
} Background;
static Background cache[2];

EXPORT(frame_buffer)
uint32_t *frame_buffer(void) { return frame; }

static double ellipse(double x, double y, double rx, double ry) {
    x /= rx;
    y /= ry;
    return __builtin_sqrt(x*x + y*y);
}

/* The feather shape stays in screen space when the page pans. */
static void prepare_feather(void) {
    for (int y = 0; y < view.height; ++y) {
        for (int x = 0; x < view.width; ++x) {
            double u = (x+.5)/view.width, v = (y+.5)/view.height;
            double r = ellipse(u-.5,v-.5,.5,.5);
            double a = unit((1-r)/.50);
            a = a*a*(3-2*a);
            double b = unit((1-ellipse(u-.34,v-.32,.33,.30))/.74)*.47;
            double c = unit((1-ellipse(u-.68,v-.58,.32,.37))/.77)*.6;
            feather[y*view.width+x] = 255.5 - 255*(1-a)*(1-b)*(1-c);
        }
    }
}

EXPORT(configure)
double configure(int w, int h, double ratio, bool fixed, double zoom) {
    if (w < 1 || h < 1 || w > MAX_WIDTH || h > MAX_HEIGHT ||
        !(ratio > 0 && ratio <= 4 && zoom >= .5 && zoom <= 2.5)) return 0;
    bool resize = w != view.width || h != view.height || fixed != view.fixed;
    view = (View){.width=w, .height=h, .ratio=ratio, .fixed=fixed};
    view.scale = fixed ? max(.0001,min((w-20*ratio)/4400,(h-12*ratio)/2981))
                       : zoom * max(.74*ratio,min(1.68*ratio,min(w/485.,h/320.)));
    if (!fixed && resize) prepare_feather();
    cache[0].page = cache[1].page = 0;
    return view.scale;
}

static inline uint32_t blend(uint32_t a, uint32_t b, unsigned amount) {
    unsigned back = 256-amount;
    unsigned rb = ((a&0xff00ff)*back + (b&0xff00ff)*amount) >> 8;
    unsigned g = ((a&0xff00)*back + (b&0xff00)*amount) >> 8;
    return 0xff000000u | (rb & 0xff00ff) | (g & 0xff00);
}

static void page_border(uint32_t *pixels) {
    int w = view.width, h = view.height;
    double mx = (w-4400*view.scale)/2, my = (h-2981*view.scale)/2;
    for (int y = 0; y < h; ++y) {
        double dy = my - min(y+.5,h-y-.5);
        for (int x = 0; x < w; ++x) {
            double d = max(dy,mx - min(x+.5,w-x-.5));
            if (d > 0) {
                double strength = unit(1.5-d/view.ratio)*.16 + .085*unit(1-d/(5*view.ratio));
                pixels[y*w+x] = ((unsigned)(255*strength)<<24) | 0x403720;
            }
        }
    }
}

/* Blur peripheral ink once per camera position. Copy a gray channel into
 * scratch space first so the blur does not feed back into later samples. */
static void soften(uint32_t *pixels) {
    int w = view.width, h = view.height;
    uint8_t *gray = (uint8_t *)frame;
    for (int i = 0; i < w*h; ++i) gray[i] = pixels[i];
    int spread = (int)(2.5*view.ratio+.5);
    for (int y = spread; y < h-spread; ++y) {
        for (int x = spread; x < w-spread; ++x) {
            int i = y*w+x;
            int f = feather[i];
            if (f == 255 || f == 0) continue;
            const uint8_t *p = gray+i;
            int dx = spread, dy = w*spread;
            int blurred = (4*p[0] + 2*(p[dx]+p[-dx]+p[dy]+p[-dy]) +
                           p[dx+dy]+p[-dx+dy]+p[dx-dy]+p[-dx-dy]+8) >> 4;
            int ink = (f*p[0]+(256-f)*blurred+128)>>8;
            pixels[i] = 0xff000000u | (ink*0x010101u);
        }
    }
}

static const uint32_t *background(int slot, int page, Point camera, int index) {
    Background *bg = cache + index;
    if (bg->page != page || camera.x != bg->camera.x || camera.y != bg->camera.y) {
        bg->camera = camera;
        bg->page = page;
        sheet_draw(bg->pixels,view.width,view.width,view.height,slot,
                   view.scale,camera.x,camera.y);
        if (view.fixed) page_border(bg->pixels);
        else soften(bg->pixels);
    }
    return bg->pixels;
}

static Point project(Point p, Point camera) {
    return (Point){view.width*.5 + (p.x-camera.x)*view.scale,
                   view.height*.5 + (p.y-camera.y)*view.scale};
}

/* Anti-aliased stroke clipped to the viewport. Narrow the scanline before
 * computing distances, even for a long diagonal at maximum zoom. */
void segment(Point start, Point end) {
    Point camera = view.fixed ? middle : (Point){destination->x,destination->y};
    Point a = project(start,camera), b = project(end,camera);
    double dx = b.x-a.x, dy = b.y-a.y, length2 = dx*dx + dy*dy;
    if (!length2) return;
    double radius = 1.25*view.ratio+.5;
    int top = max(0,min(a.y,b.y)-radius), bottom = min(view.height,max(a.y,b.y)+radius+1);
    double left = min(a.x,b.x)-radius, right = max(a.x,b.x)+radius+1;
    for (int y = top; y < bottom; ++y) {
        double v = y+.5-a.y;
        double s = left, e = right;
        if (__builtin_fabs(dy) > .01) {
            double centre = a.x + dx*v/dy, pad = radius*(1+__builtin_fabs(dx/dy));
            s = max(s,centre-pad);
            e = min(e,centre+pad+1);
        }
        int last = min(view.width,e);
        for (int x = max(0,s); x < last; ++x) {
            double u = x+.5-a.x, t = unit((u*dx+v*dy)/length2);
            double du = u-t*dx, dv = v-t*dy;
            double alpha = unit(radius-__builtin_sqrt(du*du+dv*dv));
            int i = y*view.width+x;
            if (alpha) frame[i] = blend(frame[i],0xa58900,184*alpha);
        }
    }
}

static void marker(const Pose *p) {
    if (p->alpha == 0) return;
    Point c = project((Point){p->x,p->y},p->camera[p->fade >= .5]);
    double hw = p->w*.5, hh = p->h*.5, ratio = view.ratio;
    double corner = (view.fixed ? 2 : 8)*ratio;
    double r = min(hw,hh), radius = min(corner,r)*(1-p->ball) + r*p->ball;
    double halo = ratio*11;
    int x0 = max(0,c.x-hw-halo), x1 = min(view.width,c.x+hw+halo+1);
    int y0 = max(0,c.y-hh-halo), y1 = min(view.height,c.y+hh+halo+1);
    uint32_t tint = view.fixed ? 0xffde22 : 0xf4d957;
    uint32_t edge = view.fixed ? 0x806500 : 0x947910;
    unsigned shape = p->ball*256;
    uint32_t fill = blend(tint,0xc5ac00,shape);
    double opacity = (view.fixed ? .45 : .17)*(1-p->ball)+p->ball;
    double outline = 2*ratio*(1-p->ball);
    for (int y = y0; y < y1; ++y) {
        double v = __builtin_fabs(y+.5-c.y)-hh+radius;
        for (int x = x0; x < x1; ++x) {
            double u = __builtin_fabs(x+.5-c.x)-hw+radius;
            // Signed distance to a rounded rectangle, degenerating to a disc.
            double d = (u > 0 && v > 0 ? __builtin_sqrt(u*u+v*v) : max(u,v))-radius;
            if (d > halo) continue;
            int i = y*view.width + x;
            uint32_t old = frame[i], color = old;
            // Leave the transparent gutter untouched when a marker on a
            // very small overview sits less than one halo from the edge.
            if ((old >> 24) < 255 && d > outline+.5) continue;
            double body = unit(.5-d);
            if (d > -.5) {
                double glow = unit(1-d/halo);
                color = blend(old,0x6c5500,(view.fixed ? 96 : 45)*glow*glow);
                double white = unit(4*ratio+.5-d)*(view.fixed ? .8 : p->ball);
                color = blend(color,0xffffff,256*white);
                color = blend(color,edge,256*unit(.5+outline-d)*(1-p->ball));
            }
            uint32_t inside = blend(old,fill,256*opacity);
            color = blend(color,inside,256*body);
            frame[i] = blend(old,color,256*p->alpha);
        }
    }
}

EXPORT(draw)
void draw(double elapsed) {
    const Pose *p = pose(elapsed);
    if (!p || !view.width) return;
    int count = view.width*view.height;
    const uint32_t *image = 0;
    if (p->fade < 1) {
        // A broken wire may need two camera positions on the same page.
        int index = slots[0];
        if (p->fade > 0 && !view.fixed && index == slots[1]) index ^= 1;
        image = background(slots[0],departure_page(),p->camera[0],index);
    }
    if (p->fade > 0) {
        const uint32_t *next = background(slots[1],destination->page,p->camera[1],slots[1]);
        if (!image || image == next) image = next;
        else {
            unsigned fade = p->fade*256;
            for (int i = 0; i < count; ++i) {
                // The page border and its alpha are identical on both sheets.
                frame[i] = (image[i]&0xff000000) | (blend(image[i],next[i],fade)&0xffffff);
            }
            image = 0;
        }
    }
    if (image) __builtin_memcpy(frame,image,count*4);
    if (duration < 0 && elapsed == 0) trace_edges();
    marker(p);
    if (!view.fixed) {
        for (int i = 0; i < count; ++i)
            frame[i] = (frame[i]&0xffffff) | ((uint32_t)feather[i]<<24);
    }
}
