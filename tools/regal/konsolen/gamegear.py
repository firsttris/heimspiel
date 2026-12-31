from formen import *

H, T = 1.12, 0.17
BOUNDS, FACES = ((-1.15, 1.15), (-0.05, 1.3), (-0.6, 0.5)), 18000
at = lambda u, v: spot(u, v, T, H)
PRINTS = [("logo", "z", at(0.0, -0.425), 0.52, 0.055, 0, {"color": "#d9dade"}), ("one", "z", at(0.70, -0.235), 0.045, 0.045, 0, {"text": "1", "color": "#d9dade"}),
          ("two", "z", at(0.88, -0.165), 0.045, 0.045, 0, {"text": "2", "color": "#d9dade"}), ("start", "z", at(0.80, 0.33), 0.14, 0.035, 0, {"text": "START", "color": "#d9dade"})]

def outline(u, v):
    return both(np.abs(u) - 1.03 + 0.05 * (v / 0.56) ** 2, np.abs(v) - 0.555 + 0.045 * (u / 1.03) ** 4, 0.22)
def glass(u, v):
    return rect(u, v - 0.06, 0.50 , 0.42, 0.06)
def parts():
    def body(p):
        u, v, w = lean(p, H)
        t = T + 0.02 * ss(0.5, 0.62, np.abs(u)) * ss(1.05, 0.8, np.abs(u))
        d = both(outline(u, v), np.maximum(w - t, -w - T), 0.07)
        d = groove(d, w, 0.005, 0.01)
        d = pocket(d, glass(u, v) - 0.008, w, T - 0.05, 0.01)
        d = pocket(d, hyp(u + 0.77, v - 0.04) - 0.185, w, T + 0.004, 0.012)
        a, b = turn(u - 0.79, v + 0.065, 21)
        d = pocket(d, rect(a, b, 0.20, 0.095, 0.095), w, T + 0.006, 0.01)
        d = pocket(d, rect(u - 0.80, v - 0.265, 0.075, 0.030, 0.030), w, T, 0.004)
        a, b = turn(u + 0.77, v + 0.32, 0)
        return pocket(d, both(np.abs(np.mod(b, 0.042) - 0.021) - 0.009, rect(a, b, 0.11 , 0.085, 0.0)), w, T - 0.05, 0.004)
    def face(p):
        u, v, w = lean(p, H)
        d = rise(glass(u, v), w, 0.05, T + 0.004, 0.012)
        return pocket(d, rect(u, v - 0.075, 0.335, 0.255, 0.01), w, T - 0.012, 0.005)
    def screen(p):
        u, v, w = lean(p, H)
        return rise(rect(u, v - 0.075, 0.33, 0.25, 0.006), w, 0.05, T - 0.009, 0.001)
    def pad(p):
        u, v, w = lean(p, H)
        r = hyp(u + 0.77, v - 0.04)
        disc = both(r - 0.165, np.maximum(0.05 - w, w - T - 0.032 + 0.25 * r ** 2 * 0 - 0.4 * (r - 0.08) ** 2 * (r > 0.08)), 0.012)
        return join(disc, rise(cross(u + 0.77, v - 0.04, 0.135, 0.042, 0.014), w, 0.05, T + 0.048, 0.008), 0.008)
    def ab(p):
        u, v, w = lean(p, H)
        return least(*[rise(hyp(u - x, v - y) - 0.074, w, 0.05, T + 0.045, 0.014) for x, y in ((0.695, -0.100), (0.885, -0.028))])
    def start(p):
        u, v, w = lean(p, H)
        return rise(rect(u - 0.80, v - 0.265, 0.068, 0.023, 0.023), w, 0.05, T + 0.022, 0.006)
    def lamp(p):
        u, v, w = lean(p, H)
        return rise(hyp(u + 0.44, v - 0.40) - 0.012, w, 0.05, T + 0.0065, 0.002)
    black = "#26272b"
    return [("body", body, black, 0.48, 1), ("face", face, "#121216", 0.14, 0), ("screen", screen, "#3a4148", 0.08, 0), ("pad", pad, "#17171a", 0.35, 0),
            ("ab", ab, "#17171a", 0.3, 0), ("start", start, "#2f62b4", 0.4, 0), ("lamp", lamp, "#8a1a14", 0.2, 0), ("holder", holder(body, 0.55, 0.25), "#141416", 0.45, 1)]
