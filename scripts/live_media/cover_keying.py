"""Pure picture operations that flatten a PBRMAX asset cover onto the card colour.

PBRMAX publishes three kinds of cover, and only two of them need work before they sit flat on a #161616 card:

  * JPEG covers carry a baked background (#0f0f0f or #1f1f1f, a little brighter in the centre): key_jpeg models the
    background per picture and removes it (soft contact shadows keep a partial alpha, colours are decontaminated).
  * Decal covers are drawn on one and the same dark sphere. SphereTemplates derives the empty sphere from a set of
    such covers (the mode where enough covers agree, a smooth fill elsewhere) and key_sphere leaves only the decal.
  * Transparent PNG cut-outs and material balls are the product and are left exactly as they are.

The functions are the ones of _analysis/covers/flatten_covers.py (2026-12-20), which flattened the 792 sample covers
and the 302 temple sculptures; numpy only, no scipy on this machine.
"""
import numpy as np
from PIL import Image, ImageFilter


# ---------- masks ---------------------------------------------------------------------------------------------
def ks(n):
    k = 1
    while k < n:
        yield k
        k *= 2


def grow(m, cand):
    """grow mask m through cand along rows and columns (run doubling) until stable"""
    H, W = m.shape
    while True:
        before = int(m.sum())
        for k in ks(W):
            m[:, k:] |= m[:, :-k] & cand[:, k:]
        for k in ks(W):
            m[:, :-k] |= m[:, k:] & cand[:, k:]
        for k in ks(H):
            m[k:, :] |= m[:-k, :] & cand[k:, :]
        for k in ks(H):
            m[:-k, :] |= m[k:, :] & cand[k:, :]
        if int(m.sum()) == before:
            return m


def border_mask(shape, n=2):
    m = np.zeros(shape, bool)
    m[:n, :] = m[-n:, :] = m[:, :n] = m[:, -n:] = True
    return m


def erode(m, times=1):
    for _ in range(times):
        e = m.copy()
        e[1:, :] &= m[:-1, :]
        e[:-1, :] &= m[1:, :]
        e[:, 1:] &= m[:, :-1]
        e[:, :-1] &= m[:, 1:]
        m = e
    return m


def dilate(m, times=1):
    return ~erode(~m, times)


def ramp(d, t0, t1):
    return np.clip((d - t0) / (t1 - t0), 0.0, 1.0)


# ---------- stack statistics ------------------------------------------------------------------------------------
def median_stack(stack):
    """per-pixel median of a stack of images, in row chunks: the full stack as floats is too large"""
    out = np.zeros(stack.shape[1:], stack.dtype)
    for y0 in range(0, stack.shape[1], 40):
        out[y0:y0 + 40] = np.median(stack[:, y0:y0 + 40], axis=0)
    return out


def mode_stack(stack, band=2):
    """per pixel and channel: the level that the most covers share (within ±band levels) and the share of covers
    that do. The empty sphere is the one value unrelated decals have in common, so it is the mode even where most
    covers carry a decal; the median is not — it is decal-coloured wherever more than half of them do."""
    N, H, W, C = stack.shape
    out = np.zeros((H, W, C), np.float32)
    sup = np.zeros((H, W, C), np.float32)
    for y0 in range(0, H, 24):
        rows = min(24, H - y0)
        base = (np.arange(rows * W, dtype=np.int64) * 256).reshape(1, rows * W)
        for c in range(C):
            lv = stack[:, y0:y0 + rows, :, c].reshape(N, -1).astype(np.int64)
            hist = np.bincount((lv + base).ravel(), minlength=rows * W * 256).reshape(-1, 256).astype(np.float32)
            win = hist.copy()                                 # votes of levels within ±band of each level
            for o in range(1, band + 1):
                win[:, o:] += hist[:, :-o]
                win[:, :-o] += hist[:, o:]
            best = win.argmax(axis=1)
            lv_axis = np.arange(256)
            near = (lv_axis[None, :] >= (best - band)[:, None]) & (lv_axis[None, :] < (best + band + 1)[:, None])
            den = (hist * near).sum(axis=1)
            out[y0:y0 + rows, :, c] = np.where(den > 0, (hist * near * lv_axis).sum(axis=1) / np.maximum(den, 1), 0).reshape(rows, W)
            sup[y0:y0 + rows, :, c] = (win.max(axis=1) / N).reshape(rows, W)
    return out, sup


def upsample(img, H, W):
    """bilinear, in numpy: PIL's resize of a float image is not exact and returned NaN on a 15 px source"""
    h, w = img.shape[:2]
    ys = np.minimum(np.arange(H) * ((h - 1) / max(H - 1, 1)), h - 1)
    xs = np.minimum(np.arange(W) * ((w - 1) / max(W - 1, 1)), w - 1)
    y0, x0 = np.floor(ys).astype(int), np.floor(xs).astype(int)
    y1, x1 = np.minimum(y0 + 1, h - 1), np.minimum(x0 + 1, w - 1)
    fy, fx = (ys - y0)[:, None, None], (xs - x0)[None, :, None]
    a = img[y0][:, x0] * (1 - fx) + img[y0][:, x1] * fx
    b = img[y1][:, x0] * (1 - fx) + img[y1][:, x1] * fx
    return a * (1 - fy) + b * fy


def fill_gap(vals, known):
    """the unknown pixels get a smooth continuation of the known ones: a pyramid of block means gives a first
    guess at every scale, and relaxation passes at each scale blend it into the known pixels (Laplace fill)"""
    pyr = [(vals.astype(np.float32), known.reshape(vals.shape[:2]))]   # the mask may come with a trailing axis of one
    while pyr[-1][0].shape[0] > 16 and pyr[-1][0].shape[1] > 16:
        v, k = pyr[-1]
        H2, W2 = v.shape[0] // 2, v.shape[1] // 2
        vs = v[:H2 * 2, :W2 * 2].reshape(H2, 2, W2, 2, -1)
        ks = k[:H2 * 2, :W2 * 2].reshape(H2, 2, W2, 2)
        cnt = ks.sum(axis=(1, 3))
        vv = np.where(cnt[..., None] > 0, (vs * ks[..., None]).sum(axis=(1, 3)) / np.maximum(cnt, 1)[..., None], 0).astype(np.float32)
        pyr.append((vv, cnt > 0))
    v, k = pyr[-1]
    u = v.copy()
    u[~k] = u[k].mean(axis=0)
    for v, k in reversed(pyr[:-1]):
        img = upsample(u, v.shape[0], v.shape[1]).astype(np.float32)
        img[k] = v[k]
        for _ in range(40):
            nb = np.zeros_like(img)
            nb[1:-1, 1:-1] = (img[:-2, 1:-1] + img[2:, 1:-1] + img[1:-1, :-2] + img[1:-1, 2:]) * 0.25
            img[~k] = nb[~k]
        u = img
    return u


def local_median(a, r=4):
    """median over a (2r+1) square neighbourhood, by stacking shifts (no scipy on this machine)"""
    H, W = a.shape
    pad = np.pad(a, r, mode="edge")
    return np.median(np.stack([pad[i:i + H, j:j + W] for i in range(2 * r + 1) for j in range(2 * r + 1)]), axis=0)


def clean_template(stack):
    """the empty sphere for one rendering, from all its covers: the mode where enough covers share it, a smooth
    fill elsewhere. The first version used the per-pixel median and so carried a decal-coloured cloud in the
    middle of the sphere (more than half of the covers have a decal there); keyed against it, the leaves of
    枇杷叶 came out with a grey patch between them.
    The mode needs two guards, because decals do share colours (white lettering, black outlines): inside the
    sphere a value that stands out of its surroundings is not the sphere, however many covers share it (the outer
    30 px are exempt — the sphere's rim light is such a value); and where few covers share the mode it is taken
    only if it fits the smooth sphere the well-supported pixels describe."""
    N = stack.shape[0]
    core = (median_stack(stack[..., 3:]) == 255)[..., 0]
    mode, sup = mode_stack(stack[..., :3])
    s = sup.min(axis=-1)
    bright = mode.max(axis=-1)
    speck = (bright - local_median(bright) > 6) & erode(core, 30)      # the sphere's own rim light is a thin bright arc: keep it
    strong = (s >= max(0.35, 3.0 / N)) & core & ~speck
    prior = fill_gap(mode, strong)
    weak = core & ~strong & (s >= max(0.2, 2.0 / N))
    fits = weak & (np.abs(mode - prior).max(axis=-1) <= 3)
    t = np.where((strong | fits)[..., None], mode, prior)
    stats = {"covers": int(N), "strong_share": round(float(strong.sum() / core.sum()), 4), "specks": int((speck & core).sum()),
             "weak_taken": int(fits.sum()), "weak_filled": int((weak & ~fits).sum()), "filled_share": round(float((core & ~(strong | fits)).sum() / core.sum()), 4),
             "max_level": round(float(t[..., :3].max(axis=-1)[core].max()), 1)}
    return t, stats


# ---------- the decal sphere ------------------------------------------------------------------------------------
class SphereTemplates:
    """the empty sphere(s) behind a set of decal covers of one size, each a (rgb, alpha) pair of uint8 arrays.
    Covers whose outer band (which no decal reaches) look alike share one rendering and one template."""

    def __init__(self, covers, log=print):
        stack = np.stack([np.dstack([rgb, al[..., None]]) for rgb, al in covers])
        self.T_A = median_stack(stack[..., 3])
        self.T_CORE = self.T_A == 255
        self.T_RING = self.T_CORE & ~erode(self.T_CORE, 14)            # the outer band of the sphere, which no decal reaches
        self.T_RIM = ~erode(self.T_CORE, 22)                           # the outer 22 px: no decal reaches them either
        clusters = []
        for cover in covers:
            ring = cover[0][self.T_RING].astype(np.float32)
            for cl in clusters:
                if np.sqrt(((cl["ring"] - ring) ** 2).mean()) < 8:
                    cl["members"].append(cover)
                    break
            else:
                clusters.append({"ring": ring, "members": [cover]})
        log("sphere renderings (covers per rendering): %s" % sorted((len(cl["members"]) for cl in clusters), reverse=True))
        self.templates = []
        for cl in clusters:
            if len(cl["members"]) < 4:
                continue
            rgba = [np.dstack([rgb, al[..., None]]) for rgb, al in cl["members"]]
            t, stats = clean_template(np.stack(rgba))
            log("  rendering of %3d covers: %s" % (stats["covers"], stats))
            self.templates.append(t)

    def ring_rms(self, rgb, t_rgb):
        """how far a cover is from the empty sphere laid over its own background, in the outer band"""
        if rgb.shape[:2] != self.T_CORE.shape:
            return float("inf"), None
        bg = np.median(rgb[border_mask(rgb.shape[:2], 2)], axis=0).astype(np.float32)
        t = np.where(self.T_CORE[..., None], t_rgb.astype(np.float32), bg)
        res = np.abs(rgb.astype(np.float32) - t).max(axis=-1)[self.T_RING]
        return float(np.sqrt((res ** 2).mean())), t

    def reference(self, rgb):
        """the empty sphere behind a decal cover: the best-matching template laid over the picture's own background,
        or, when no template explains the ring at all (another exposure, or a texture that covers the whole ball),
        a model of the sphere from the picture itself — and which of the two it is"""
        best = (float("inf"), None)
        for t_rgb in self.templates:
            rms, t = self.ring_rms(rgb, t_rgb)
            if rms < best[0]:
                best = (rms, t)
        if best[0] >= 12:
            return best[0], self.sphere_model(rgb), "model"
        return best[0], best[1], "template"

    def key(self, rgb, t_rgb, kind):
        """key a cover against the empty sphere: only what differs from the sphere is kept. The outer band is
        cleared outright: no decal reaches it, and the sphere's rim light there is the one place a template never
        quite matches — a threshold used to leave a thin arc at the left and right of a decal"""
        c = rgb.astype(np.float32)
        t = t_rgb.astype(np.float32)
        d = np.abs(c - t).max(axis=-1)
        alpha = ramp(d, 7.0, 20.0) * (self.T_A / 255.0)
        if d.shape == self.T_RIM.shape:
            alpha[self.T_RIM] = 0.0
        A = alpha[..., None]
        F = np.where(A > 0.05, t + (c - t) / np.maximum(A, 0.05), c)
        F, al = np.clip(F, 0, 255).astype(np.uint8), (alpha * 255).round().astype(np.uint8)
        if kind == "model":
            F, al = self.drop_sphere_haze(F, al)
        return F, al

    def sphere_model(self, rgb):
        """the sphere behind a decal that no template explains: inside the sphere a robust low-order polynomial
        through the picture's own pixels. The fit starts from the dark pixels only — the sphere is dark, a decal
        that fills the middle of the ball mostly is not — and between the fitted disc and the cleared band the
        picture's own smoothed pixels stand in"""
        c = rgb.astype(np.float32)
        H, W = c.shape[:2]
        inner = erode(self.T_CORE, 30)
        yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
        xn, yn = (xx - W / 2) / (W / 2), (yy - H / 2) / (H / 2)
        terms = np.stack([xn ** i * yn ** j for i in range(5) for j in range(5 - i)], axis=-1)[inner]
        vals = c[inner]
        dark = vals.max(axis=-1) < 60
        keep = dark if dark.sum() >= 4000 else np.ones(len(vals), bool)
        for _ in range(6):                               # decal pixels are dropped from the fit round by round
            coef = np.linalg.lstsq(terms[keep], vals[keep], rcond=None)[0]
            keep = np.abs(vals - terms @ coef).max(axis=-1) < 9
            if keep.sum() < 2000:
                break
        t = np.zeros_like(c)
        t[inner] = terms @ coef
        own = np.asarray(Image.fromarray(np.ascontiguousarray(rgb)).filter(ImageFilter.GaussianBlur(1.2))).astype(np.float32)
        zone = erode(self.T_CORE, 22) & ~inner                # inside the cleared band, outside the fitted disc
        t[zone] = own[zone]
        return t

    @staticmethod
    def drop_sphere_haze(F, al):
        """for a decal keyed against a model rather than a template: neutral-dark pixels away from the decal's solid
        parts are what is left of the sphere. The model is never quite the sphere, and what it missed showed as a
        dark disc behind a decal that fills the middle of the ball. A decal that is itself dark and grey would be
        eaten by this, so it is skipped when the solid parts are hardly ever bright or coloured"""
        a = al.astype(np.float32) / 255.0
        mx, mn = F.max(axis=-1).astype(np.int16), F.min(axis=-1).astype(np.int16)
        solid = a >= 0.9
        dark_neutral = (mx < 70) & (mx - mn < 12)
        sure = solid & ~dark_neutral
        if sure.sum() < 0.2 * max(1, int(solid.sum())):
            return F, al
        al = al.copy()
        al[dark_neutral & ~dilate(sure, 3)] = 0
        return F, al


# ---------- baked backgrounds -----------------------------------------------------------------------------------
def local_model(a, mask, cell=64):
    """smooth background estimate: medians of the background pixels per cell, gaps filled from neighbours, bilinear"""
    H, W = a.shape[:2]
    gh, gw = (H + cell - 1) // cell, (W + cell - 1) // cell
    grid = np.zeros((gh, gw, 3), np.float32)
    have = np.zeros((gh, gw), bool)
    for i in range(gh):
        for j in range(gw):
            m = mask[i * cell:(i + 1) * cell, j * cell:(j + 1) * cell]
            if int(m.sum()) >= 40:
                grid[i, j] = np.median(a[i * cell:(i + 1) * cell, j * cell:(j + 1) * cell][m], axis=0)
                have[i, j] = True
    while not have.all():                            # cells inside the object take the mean of their known neighbours
        g2, h2 = grid.copy(), have.copy()
        for i in range(gh):
            for j in range(gw):
                if have[i, j]:
                    continue
                nb = [grid[p] for p in ((i + 1, j), (i - 1, j), (i, j + 1), (i, j - 1))
                      if 0 <= p[0] < gh and 0 <= p[1] < gw and have[p]]
                if nb:
                    g2[i, j] = np.mean(nb, axis=0)
                    h2[i, j] = True
        grid, have = g2, h2
    sm = grid.copy()                                 # one smoothing pass over the cell grid
    sm[1:-1, 1:-1] = (grid[1:-1, 1:-1] * 4 + grid[:-2, 1:-1] + grid[2:, 1:-1] + grid[1:-1, :-2] + grid[1:-1, 2:]) / 8
    img = Image.fromarray(np.clip(sm, 0, 255).astype(np.uint8), "RGB").resize((W, H), Image.BILINEAR)
    return np.asarray(img).astype(np.float32)


def key_jpeg(rgb):
    """remove a baked background: local background model, border-connected flood, soft alpha, decontaminated colour.
    The backdrop carries no shadow (checked on the originals), so whatever is darker than it is the object: a dark
    part of the object next to the backdrop — a bronze base plate, a dark label — used to be half flooded and
    then showed as a dark patch through the card"""
    a = rgb.astype(np.float32)
    bm = border_mask(a.shape[:2], 2)
    bg0 = np.median(a[bm], axis=0)
    d0 = np.abs(a - bg0).max(axis=-1)
    fill0 = grow(bm & (d0 < 18), d0 < 18)
    M = local_model(a, fill0)
    d = np.abs(a - M).max(axis=-1)
    t0, t1 = 6.0, 14.0
    cand = d < t1
    fill = grow(bm & cand, cand)
    alpha = np.where(fill, ramp(d, t0, t1), 1.0).astype(np.float32)
    darker = np.clip(((M - a).max(axis=-1) - 2.0) / 4.0, 0.0, 1.0)     # two levels is noise, six and more is the object
    solid = dilate(erode(darker >= 0.5, 1), 1)                          # lone dark pixels are noise as well
    solid[:1, :] = solid[-1:, :] = solid[:, :1] = solid[:, -1:] = False  # nor is the picture's own edge
    alpha = np.where(fill & solid, np.maximum(alpha, darker), alpha)
    dust = (alpha > 0) & (alpha < 0.6) & ~dilate(alpha >= 0.6, 2)         # stray half-transparent specks of JPEG noise
    alpha[dust] = 0.0
    A = alpha[..., None]
    F = np.where(A > 0.02, (a - (1 - A) * M) / np.maximum(A, 0.02), a)
    return np.clip(F, 0, 255).astype(np.uint8), (alpha * 255).round().astype(np.uint8)
