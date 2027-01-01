from _pad import *

P = Pad(0.53, 0.085)
BOUNDS, FACES, FAR = bounds(0.75, 0.68), 30000, 0.03
RED = "#c5241f"
PRINTS = [P.print("logo", 0.37, 0.085, 0.27, 0.055, color=RED), P.print("select", -0.135, 0.028, 0.13, 0.034, text="SELECT", color=RED), P.print("start", 0.045, 0.028, 0.11, 0.034, text="START", color=RED),
          P.print("b", 0.275, -0.205, 0.035, 0.035, text="B", color=RED), P.print("a", 0.465, -0.205, 0.035, 0.035, text="A", color=RED)]
FIELD = lambda u, v: rect(u, v + 0.018, 0.565, 0.205, 0.012)
CAPS = ((0.27, -0.088), (0.46, -0.088))

def parts():
    t = P.t
    body = P.flat(lambda u, v, w: pocket(groove(pillow(rect(u, v, 0.615, 0.265, 0.02), w, t, t, 0.014), w + 0.01, 0.003, 0.006), FIELD(u, v), w, t - 0.006, 0.002))
    def field(u, v, w):
        d = rise(FIELD(u, v) + 0.002, w, 0.02, t - 0.002, 0.001)
        for x, y in CAPS:
            d = pocket(d, rect(u - x, v - y, 0.083, 0.083, 0.012), w, t - 0.006, 0.001)
        return pocket(d, cross(u + 0.40, v + 0.02, 0.137, 0.058, 0.014), w, t - 0.02, 0.003)
    def bars(u, v, w):
        q = least(*[rect(u + 0.045, v - y, 0.19, h, 0.014) for y, h in ((0.150, 0.026), (0.088, 0.024), (0.028, 0.024), (-0.204, 0.018))])
        return rise(q, w, 0.02, t, 0.001)
    def panel(u, v, w):
        q = cut(rect(u + 0.045, v + 0.088, 0.19, 0.075, 0.014), least(*[rect(u - x, v + 0.088, 0.058, 0.027, 0.027) for x in (-0.135, 0.045)]))
        return rise(q, w, 0.02, t, 0.001)
    frames = lambda u, v, w: least(*[pocket(rise(rect(u - x, v - y, 0.081, 0.081, 0.012), w, 0.02, t, 0.002), hyp(u - x, v - y) - 0.066, w, t - 0.02, 0.002) for x, y in CAPS])
    solid = body
    return [("body", body, "#cdcac4", 0.45, 0.4), ("field", P.flat(field), "#1b1b1d", 0.35, 0), ("bars", P.flat(bars), "#8f8e8c", 0.4, 0), ("panel", P.flat(panel), "#bdbab3", 0.4, 0), ("frames", P.flat(frames), "#cdcac4", 0.4, 0),
            ("pad", P.cross(-0.40, -0.02, 0.125, 0.046, 0.022), "#19191b", 0.5, 0), ("ab", P.knobs(CAPS, 0.060, 0.016), "#c0211c", 0.25, 0),
            ("small", P.pills(((-0.135, -0.088), (0.045, -0.088)), 0.052, 0.021, 0, 0.006), "#19191b", 0.7, 0), P.holder(solid, 0.34, 0.16)]
