from _pad import *

P = Pad(0.50, 0.085)
BOUNDS, FACES = bounds(0.70, 0.66), 24000
CAPS = ((0.215, -0.045), (0.405, -0.045))
PRINTS = [P.print("logo", -0.005, -0.045, 0.17, 0.06, color="#d9d9dc"), P.print("one", 0.215, 0.085, 0.03, 0.045, text="1", color="#d9d9dc"), P.print("two", 0.405, 0.085, 0.03, 0.045, text="2", color="#d9d9dc")]

def parts():
    t = P.t
    def body(u, v, w):
        d = groove(pillow(rect(u, v, 0.56, 0.25, 0.022), w, t, t, 0.014), w + 0.01, 0.003, 0.006)
        d = pocket(d, rect(u + 0.315, v + 0.005, 0.175, 0.175, 0.05), w, t - 0.012, 0.006)
        return pocket(d, least(*[rect(u - x, v - y, 0.08, 0.08, 0.02) for x, y in CAPS]), w, t - 0.012, 0.004)
    lines = lambda u, v, w: rise(least(*[rect(u - 0.31, v - y, 0.20, 0.004) for y in (0.150, 0.166, -0.165, -0.181)]), w, 0.05, t + 0.001)
    def pad(u, v, w):
        x, y = u + 0.315, v + 0.005
        d = rise(rect(x, y, 0.155, 0.155, 0.07), w, 0.03, t + 0.020 - 0.5 * hyp(x, y) ** 2, 0.008)
        return cut(d, both(np.minimum(np.abs(np.abs(x) - 0.045), np.abs(np.abs(y) - 0.045)) - 0.003, t - 0.004 - w), 0.002)
    solid = P.flat(body)
    return [("body", solid, "#1d1d1f", 0.45, 0.4), ("lines", P.flat(lines), "#c3271f", 0.4, 0), ("pad", P.flat(pad), "#141416", 0.4, 0), ("keys", P.knobs(CAPS, 0.066, 0.018), "#101012", 0.35, 0), P.holder(solid, 0.32, 0.16)]
