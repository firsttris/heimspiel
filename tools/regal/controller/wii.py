from _pad import *

P = Pad(1.48, 0.13)
BOUNDS, FACES, FAR = bounds(0.3, 1.5, 0.75), 30000, 0.03
INK = "#8b8f96"
PRINTS = [P.print("logo", 0.0, -0.625, 0.15, 0.07, color=INK), P.print("a", 0, 0.30, 0.04, 0.04, text="A", color=INK), P.print("minus", -0.105, 0.062, 0.022, 0.03, text="–", color=INK), P.print("plus", 0.105, 0.062, 0.025, 0.03, text="+", color=INK),
          P.print("one", 0, -0.315, 0.03, 0.04, text="1", color=INK), P.print("two", 0, -0.435, 0.03, 0.04, text="2", color=INK)]

def parts():
    t = P.t
    def body(u, v, w):
        d = groove(pillow(rect(u, v, 0.18, 0.74, 0.03), w, 0.16, t, 0.03), w + 0.02, 0.003, 0.006)
        holes = hyp(np.mod(u + 0.018, 0.036) - 0.018, np.mod(v + 0.145 + 0.018, 0.036) - 0.018) - 0.009
        d = pocket(d, both(holes, rect(u, v + 0.127, 0.085, 0.085)), w, t - 0.02, 0.002)
        return pocket(d, least(*[rect(u - x, v + 0.535, 0.009, 0.009) for x in (-0.105, -0.035, 0.035, 0.105)]), w, t - 0.01, 0.001)
    lamps = lambda u, v, w: rise(rect(u + 0.105, v + 0.535, 0.009, 0.009), w, 0.05, t - 0.003, 0.001)
    solid = P.flat(body)
    grey = "#e3e5e8"
    return [("body", solid, "#e9eaec", 0.14, 0), ("pad", P.cross(0, 0.525, 0.095, 0.034, 0.024), grey, 0.3, 0), ("power", P.knobs(((-0.115, 0.67),), 0.024, 0.01, 0.005), "#e8a3a0", 0.3, 0),
            ("a", P.knobs(((0, 0.30),), 0.058, 0.018), "#dfe3ea", 0.12, 0), ("small", P.knobs(((-0.105, 0.062), (0.105, 0.062), (0, -0.315), (0, -0.435)), 0.031, 0.012, 0.006), grey, 0.25, 0),
            ("home", P.knobs(((0, 0.062),), 0.031, 0.010, 0.006), "#9cc6e0", 0.25, 0), ("lamps", P.flat(lamps), "#3f86e0", 0.2, 0), P.holder(solid, 0.24, 0.24, 0.05)]
