from _pad import *

P = Pad(0.80, 0.10)
BOUNDS, FACES = bounds(0.86, 0.94, 0.6), 24000
INK = "#c8c6c0"
CAPS = ((0.285, 0.015), (0.43, 0.075), (0.565, 0.155))
PRINTS = [P.print("logo", 0.0, 0.235, 0.26, 0.05, color=INK)] + [P.print(k, x + 0.03, y - 0.095, 0.032, 0.032, text=k.upper(), color=INK) for k, (x, y) in zip("abc", CAPS)]

def outline(u, v):
    a = np.abs(u)
    q = join(hyp(a - 0.43, v - 0.08) - 0.30, rect(u, v - 0.09, 0.43, 0.23), 0.06)
    x, y = turn(a - 0.54, v + 0.15, -14)
    return join(q, rect(x, y, 0.16, 0.23, 0.15), 0.08)
def parts():
    t = P.t
    body = lambda u, v, w: pocket(groove(pillow(outline(u, v), w, t + 0.03, t, 0.075), w + 0.03, 0.003, 0.006), hyp(u + 0.43, v - 0.08) - 0.185, w, t - 0.012, 0.006)
    def pad(u, v, w):
        x, y = u + 0.43, v - 0.08
        q = hyp(x, y)
        d = rise(q - 0.165, w, 0.03, t + 0.016 + 0.3 * q ** 2, 0.010)
        return cut(d, both(least(*[rect(np.abs(x) - 0.092, np.abs(y) - 0.092, 0.045, 0.045, 0.02)]), t - 0.004 - w), 0.004)
    solid = P.flat(body)
    return [("body", solid, "#202022", 0.45, 0.4), ("pad", P.flat(pad), "#8c8375", 0.28, 0), ("keys", P.knobs(CAPS, 0.056, 0.022), "#9b9182", 0.28, 0), ("small", P.pills(((-0.08, 0.0), (0.08, 0.0)), 0.042, 0.018), "#3a3a3d", 0.5, 0), P.holder(solid, 0.60, 0.18, 0.04)]
