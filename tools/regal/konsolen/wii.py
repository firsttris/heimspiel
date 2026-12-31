from formen import *

BOUNDS, FACES = ((-0.95, 0.95), (-0.05, 1.95), (-1.15, 1.15)), 16000
YAW, TIP, UP = 32, 7, 0.30
def world(x, y, z):
    """Vom Gerät in den Raum: erst kippen, dann drehen."""
    c, s = np.cos(np.radians(TIP)), np.sin(np.radians(TIP))
    y, z = y * c + z * s, z * c - y * s
    c, s = np.cos(np.radians(YAW)), np.sin(np.radians(YAW))
    return x * c - z * s, y + UP, x * s + z * c
def front(x, y):
    a = world(x, y, 1.02)
    return float(a[0]), float(a[1])
C = 0.848
GREY = "#8d9096"
PRINTS = [("logo", "z", front(-0.02, 0.11), 0.23 * C, 0.075, 0, {"color": GREY}), ("power", "z", front(-0.125, 1.335), 0.09 * C, 0.022, 0, {"text": "POWER", "color": GREY}),
          ("reset", "z", front(-0.125, 1.18), 0.09 * C, 0.022, 0, {"text": "RESET", "color": GREY}), ("eject", "z", front(-0.125, 0.315), 0.09 * C, 0.022, 0, {"text": "EJECT", "color": GREY})]

def parts():
    def flat(p):
        x, y, z = p
        a, b = turn(x, z, YAW)
        return a, y, b
    def inner(p):
        x, y, z = flat(p)
        v, w = turn(y - UP, z, -TIP)
        return x, v, w
    def body(p):
        x, y, z = inner(p)
        d = both(rect(x, y - 0.785, 0.22, 0.785, 0.014), np.abs(z) - 1.02, 0.014)
        d = groove(d, np.where(z < 0.99, z - 0.90, 1), 0.003, 0.006)
        # Eine feine Rille am Rand des Ständers, damit dessen Schatten nicht am Gehäuse hochläuft
        _, high, deep = flat(p)
        d = groove(d, high - 0.404 - 0.12 * deep, 0.003, 0.006)
        d = pocket(d, rect(x - 0.075, y - 0.80, 0.034, 0.60, 0.012), z, 0.96, 0.005)
        d = groove(d, np.where(z > 0.9, rect(x + 0.125, y - 0.76, 0.055, 0.30, 0.008), 1), 0.003, 0.008)
        for b in (1.385, 1.23, 0.365):
            d = pocket(d, rect(x + 0.125, y - b, 0.044, 0.026, 0.008), z, 1.0, 0.003)
        return d
    def slot(p):
        x, y, z = inner(p)
        d = rise(rect(x - 0.075, y - 0.80, 0.030, 0.596, 0.010), z, 0.8, 0.975, 0.003)
        return pocket(d, rect(x - 0.082, y - 0.80, 0.007, 0.56, 0.004), z, 0.93, 0.002)
    def keys(p):
        x, y, z = inner(p)
        return least(*[rise(rect(x + 0.125, y - b, 0.040, 0.022, 0.006), z, 0.8, 1.026, 0.005) for b in (1.385, 1.23, 0.365)])
    def cradle(p):
        x, y, z = flat(p)
        a, b, c = inner(p)
        w = 0.285 - 0.03 * ss(0.0, 0.45, y)
        top = 0.40 + 0.12 * z
        d = both(both(np.abs(x) - w, np.maximum(z - 1.02 + 0.10 * y, -z - 0.95)), np.maximum(0.035 - y, (y - top) * 0.99), 0.010)
        return cut(d, both(rect(a, b - 0.785, 0.224, 0.79, 0.014), np.abs(c) - 1.3), 0.004)
    def plate(p):
        x, y, z = flat(p)
        return rise(hyp(x, (z + 0.0)) - 0.62, y, 0.0, 0.035, 0.010)
    def lamp(p):
        x, y, z = inner(p)
        return rise(hyp(x + 0.185, y - 1.385) - 0.008, z, 0.9, 1.0215, 0.001)
    white = "#e2e3e6"
    return [("body", body, white, 0.13, 0), ("slot", slot, "#101114", 0.25, 0), ("keys", keys, "#d3d5d9", 0.2, 0), ("cradle", cradle, "#85878d", 0.42, 1), ("plate", plate, "#a9b0b8", 0.12, 0), ("lamp", lamp, "#41a24a", 0.2, 0)]
