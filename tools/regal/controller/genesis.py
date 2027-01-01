"""Mega Drive, drei Knöpfe: ein runder Bumerang."""
from _pad import *

T = 0.10
P = Pad(0.95, T)
BOUNDS, FACES, FAR = bounds(0.90, 1.08, 0.65), 30000, 0.03
INK = "#d4d4d8"
SHAPE = mirrored([(0, 0.460), (0.25, 0.437), (0.47, 0.355), (0.655, 0.205), (0.763, 0.01), (0.788, -0.18), (0.750, -0.35), (0.660, -0.455), (0.555, -0.470), (0.460, -0.395), (0.370, -0.265), (0.215, -0.175), (0, -0.148)])
X, Y = -0.425, 0.050
CAPS = ((0.285, -0.025), (0.440, 0.040), (0.575, 0.135))
PRINTS = [P.print("logo", -0.02, 0.215, 0.27, 0.085, color=INK), P.print("start", 0.300, 0.275, 0.085, 0.022, text="START", color=INK),
          *[P.print(k, x - 0.062, y + 0.108, 0.034, 0.034, text=k.upper(), color=INK) for k, (x, y) in zip("abc", CAPS)]]

def parts():
    # Das Feld um die Knöpfe folgt ihrem Bogen.
    field = lambda u, v: np.minimum(line(u, v, CAPS[0], CAPS[1]), line(u, v, CAPS[1], CAPS[2])) - 0.090
    def body(u, v, w):
        d = plate(SHAPE(u, v), w, T - 0.05 * ss(-0.10, -0.46, v) - 0.03 * ss(0.30, 0.46, v), 0.13, 0.060, 0.10)
        d = groove(d, w + 0.045, 0.003, 0.006)
        d = pocket(d, hyp(u - X, v - Y) - 0.245, w, T - 0.012, 0.005)
        d = pocket(d, field(u, v) - 0.004, w, T - 0.016, 0.005)
        x, y = turn(u - 0.325, v - 0.215, 22)
        return pocket(d, rect(x, y, 0.066, 0.029, 0.029), w, T - 0.020, 0.004)
    def ring(u, v, w):
        q = hyp(u - X, v - Y)
        return cut(rise(q - 0.241, w, T - 0.07, T + 0.004 - 0.25 * np.maximum(0.235 - q, 0), 0.006), q - 0.168, 0.006)
    def pad(u, v, w):
        x, y = u - X, v - Y
        q = hyp(x, y)
        d = both(q - 0.160, slab(w, T - 0.07, T - 0.004 + 0.30 * q ** 2), 0.008)
        plus = both(cross(x, y, 0.145, 0.044, 0.006), slab(w, T - 0.07, T + 0.020 + 0.55 * q ** 2), 0.007) * 0.95
        plus = both(plus, q - 0.157, 0.006)
        return cut(join(d, plus, 0.004), hyp(q, w - T - 0.034) - 0.022, 0.004)
    def marks(u, v, w):
        q = [arrow(u - X - i * 0.206, v - Y - j * 0.206, k, 0.015) for k, (i, j) in enumerate(((0, 1), (1, 0), (0, -1), (-1, 0)))]
        q += [hyp(u - X - i * 0.146, v - Y - j * 0.146) - 0.0055 for i in (-1, 1) for j in (-1, 1)]
        return rise(least(*q), w, T - 0.05, T - 0.0015, 0.0005)
    plane = lambda u, v, w: rise(field(u, v), w, T - 0.06, T - 0.012, 0.002)
    def start(u, v, w):
        x, y = turn(u - 0.325, v - 0.215, 22)
        return rise(rect(x, y, 0.056, 0.019, 0.019), w, T - 0.06, T + 0.010, 0.007)
    solid = P.flat(body)
    return [("body", solid, "#1d1d1f", 0.50, 0.5), ("ring", P.flat(ring), "#0d0d0f", 0.14, 0), ("pad", P.flat(pad), "#161618", 0.30, 0), ("marks", P.flat(marks), "#d4d4d8", 0.5, 0), ("field", P.flat(plane), "#0d0d0f", 0.14, 0),
            ("keys", P.flat(lambda u, v, w: least(*[dot(x, y, 0.066, T, 0.026, 0.010, -0.9)(u, v, w) for x, y in CAPS])), "#202023", 0.28, 0), ("start", P.flat(start), "#c9c9cc", 0.4, 0), P.holder(solid, 0.66, 0.18, 0.04)]
