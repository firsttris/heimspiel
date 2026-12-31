from _pad import *

P = Pad(1.0, 0.12)
BOUNDS, FACES = bounds(0.90, 1.12, 0.7), 24000
PRINTS = [P.print("logo", 0.0, 0.305, 0.26, 0.078, color="#a9a4d8"), P.print("a", 0.45, 0.215, 0.06, 0.06, text="A", color="#d8fff0")]

def parts():
    t = P.t
    def body(u, v, w):
        a = np.abs(u)
        q = join(hyp(a - 0.445, v - 0.215) - 0.275, rect(u, v - 0.20, 0.42, 0.215), 0.08)
        d = pillow(q, w, t, t, 0.085)
        d = join(d, pillow(hyp(a - 0.235, v + 0.09) - 0.155, w, t, t - 0.005, 0.07), 0.05)
        d = join(d, horn(a, v, w, (0.555, 0.12, -0.03), (0.665, -0.39, -0.12), 0.16, 0.085), 0.09)
        d = both(d, w - t, 0.035)
        d = groove(d, w + 0.05, 0.003, 0.006)
        d = pocket(d, hexa(u + 0.445, v - 0.215, 0.15), w, t - 0.02, 0.012)
        return pocket(d, hexa(u - 0.235, v + 0.09, 0.11), w, t - 0.02, 0.01)
    def beans(u, v, w):
        q = hyp(u - 0.445, v - 0.215)
        a = np.arctan2(v - 0.215, u - 0.445)
        near = lambda m, s: np.abs(np.angle(np.exp(1j * (a - m)))) * 0.21 - s
        ends = lambda m: np.minimum(hyp(u - 0.445 - 0.205 * np.cos(m - 0.42), v - 0.215 - 0.205 * np.sin(m - 0.42)), hyp(u - 0.445 - 0.205 * np.cos(m + 0.42), v - 0.215 - 0.205 * np.sin(m + 0.42))) - 0.046
        one = lambda m: np.minimum(both(np.abs(q - 0.205) - 0.046, near(m, 0.088)), ends(m))
        return rise(np.minimum(one(0.15), one(1.75)), w, t - 0.05, t + 0.028, 0.014)
    shoulders = lambda u, v, w: both(both(rect(np.abs(u) - 0.47, v - 0.44, 0.17, 0.085, 0.06), slab(w, -0.14, 0.03), 0.03), 0.33 - v)
    solid = P.flat(body)
    return [("body", solid, "#51459f", 0.35, 0.4), ("shoulders", P.flat(shoulders), "#b9b9c4", 0.4, 0), ("stick", P.stick(-0.445, 0.215, 0.092, 0.13), "#c4c4cc", 0.45, 0), ("c", P.stick(0.235, -0.09, 0.062, 0.11), "#e8bd22", 0.4, 0),
            ("pad", P.cross(-0.235, -0.09, 0.095, 0.034, 0.03), "#b9b9c4", 0.4, 0), ("a", P.knobs(((0.445, 0.215),), 0.115, 0.036, 0.018), "#1fa287", 0.28, 0), ("b", P.knobs(((0.285, 0.095),), 0.057, 0.028), "#c22a30", 0.28, 0),
            ("beans", P.flat(beans), "#b9b9c4", 0.38, 0), ("start", P.knobs(((0, 0.205),), 0.032, 0.018, 0.008), "#c4c4cc", 0.4, 0), P.holder(solid, 0.60, 0.2, 0.05)]
