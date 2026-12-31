from _pad import *

P = Pad(0.82, 0.10)
BOUNDS, FACES = bounds(0.86, 0.96, 0.6), 24000
INK = "#d4d4d8"
CAPS = ((0.265, 0.005), (0.425, 0.065), (0.575, 0.145))
PRINTS = [P.print("logo", 0.0, 0.225, 0.19, 0.065, color=INK), P.print("start", 0.235, 0.265, 0.09, 0.026, text="START", color=INK),
          *[P.print(k, x + 0.03, y - 0.105, 0.035, 0.035, text=k.upper(), color=INK) for k, (x, y) in zip("abc", CAPS)]]

def outline(u, v):
    a = np.abs(u)
    q = join(hyp(a - 0.42, v - 0.08) - 0.325, rect(u, v - 0.10, 0.42, 0.24), 0.06)
    x, y = turn(a - 0.555, v + 0.17, -14)
    return join(q, rect(x, y, 0.155, 0.23, 0.15), 0.08)
def parts():
    t = P.t
    def body(u, v, w):
        d = groove(pillow(outline(u, v), w, t + 0.03, t, 0.085), w + 0.03, 0.003, 0.006)
        d = pocket(d, hyp(u + 0.42, v - 0.08) - 0.215, w, t - 0.014, 0.008)
        x, y = turn(u - 0.42, v - 0.072, 25)
        return pocket(d, rect(x, y, 0.25, 0.092, 0.09), w, t - 0.010, 0.008)
    disc = lambda u, v, w: rise(hyp(u + 0.42, v - 0.08) - 0.195, w, 0.03, t + 0.004 - 0.4 * hyp(u + 0.42, v - 0.08) ** 2, 0.010)
    solid = P.flat(body)
    return [("body", solid, "#1c1c1f", 0.42, 0.4), ("disc", P.flat(disc), "#131315", 0.35, 0), ("pad", P.cross(-0.42, 0.08, 0.155, 0.047, 0.024), "#1b1b1e", 0.35, 0), ("keys", P.knobs(CAPS, 0.060, 0.02), "#2b2b30", 0.35, 0),
            ("start", P.pills(((0.235, 0.215),), 0.045, 0.017, 20), "#a8aab2", 0.4, 0), P.holder(solid, 0.62, 0.18, 0.04)]
