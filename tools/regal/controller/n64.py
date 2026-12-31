from _pad import *

P = Pad(1.44, 0.12)
BOUNDS, FACES = bounds(0.92, 1.55, 0.75), 24000
PRINTS = [P.print("logo", 0.0, 0.565, 0.34, 0.075, color="#4c4c52"), P.print("start", 0.0, 0.415, 0.09, 0.028, text="START", color="#4c4c52")]
C = (0.555, 0.435)
YELLOW = [(C[0], C[1] + 0.098), (C[0] + 0.098, C[1]), (C[0], C[1] - 0.098), (C[0] - 0.098, C[1])]

def parts():
    t = P.t
    def body(u, v, w):
        a = np.abs(u)
        q = both(join(hyp(a - 0.47, v - 0.37) - 0.315, rect(u, v - 0.40, 0.47, 0.255), 0.08), v - 0.69 + 0.05 * ss(0.3, 0.7, a), 0.06)
        d = pillow(q, w, t, t, 0.09)
        d = join(d, horn(a, v, w, (0.60, 0.26, -0.03), (0.665, -0.36, -0.10), 0.165, 0.105), 0.10)
        d = join(d, horn(u, v, w, (0, 0.18, -0.03), (0, -0.56, -0.10), 0.20, 0.115), 0.12)
        d = both(d, w - t, 0.035)
        d = groove(d, w + 0.05, 0.003, 0.006)
        return pocket(d, hexa(u, v - 0.10, 0.125), w, t - 0.07, 0.008)
    gate = lambda u, v, w: pocket(rise(hexa(u, v - 0.10, 0.122), w, 0, t + 0.012, 0.006), hexa(u, v - 0.10, 0.092), w, t - 0.04, 0.004)
    shoulders = lambda u, v, w: both(both(rect(np.abs(u) - 0.50, v - 0.60, 0.185, 0.07, 0.05), slab(w, -0.07, 0.045), 0.03), 0.5 - v)
    solid = P.flat(body)
    return [("body", solid, "#a5a5a8", 0.45, 0.4), ("gate", P.flat(gate), "#8e8e92", 0.45, 0), ("stick", P.stick(0, 0.10, 0.070, 0.115), "#b9b9bc", 0.4, 0), ("shoulders", P.flat(shoulders), "#8e8e92", 0.45, 0),
            ("pad", P.cross(-0.52, 0.40, 0.125, 0.046, 0.03), "#6e6e73", 0.45, 0), ("start", P.knobs(((0, 0.34),), 0.045, 0.022), "#c0251f", 0.28, 0),
            ("a", P.knobs(((0.40, 0.185),), 0.066, 0.03), "#2546b4", 0.28, 0), ("b", P.knobs(((0.275, 0.315),), 0.066, 0.03), "#1c8c46", 0.28, 0), ("c", P.knobs(YELLOW, 0.043, 0.026, 0.01), "#e7b91b", 0.28, 0),
            P.holder(solid, 0.46, 0.2, 0.06)]
