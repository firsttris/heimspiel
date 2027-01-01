from formen import *

H, T = 1.335, 0.125
BOUNDS, FACES = ((-0.7, 0.7), (-0.05, 1.5), (-0.6, 0.45)), 16000
at = lambda u, v: spot(u, v, T, H)
INK = "#3c3210"
PRINTS = [("logo", "z", at(0.0, 0.058), 0.42, 0.062, 0, {"color": "#d7d8de"}),
          ("a", "z", at(0.285, -0.245), 0.045, 0.045, 0, {"text": "A", "color": INK}), ("b", "z", at(0.130, -0.300), 0.045, 0.045, 0, {"text": "B", "color": INK}),
          ("select", "z", at(-0.075, -0.445), 0.12, 0.030, 0, {"text": "SELECT", "color": INK}), ("start", "z", at(0.085, -0.445), 0.10, 0.030, 0, {"text": "START", "color": INK})]

def outline(u, v):
    """Seiten leicht bauchig, unten rund."""
    return rect(u / (1 + 0.02 * np.cos(v * 2.2)), v - 0.30 * u ** 2 * ss(-0.30, -0.60, v), 0.382, 0.667, np.where(v < 0, 0.10, 0.05))
def glass(u, v):
    # Unten schwingt der Rahmen nach unten aus, seine unteren Ecken sind runder.
    return rect(u, v - 0.292 - 0.34 * (u ** 2 - 0.055) * (v < 0.29), 0.343, 0.315, np.where(v < 0.29, 0.075, 0.045))
def parts():
    def body(p):
        u, v, w = lean(p, H)
        d = rise(outline(u, v), w, -T, T, 0.045)
        d = groove(d, w + 0.005, 0.004, 0.008)
        d = pocket(d, glass(u, v) - 0.006, w, T - 0.04, 0.006)
        d = pocket(d, hyp(u + 0.205, v + 0.175) - 0.138, w, T - 0.008, 0.008)
        for x, y in ((0.285, 0.155), (0.130, 0.210)):
            d = pocket(d, hyp(u - x, v + y) - 0.062, w, T - 0.008, 0.004)
        for x in (-0.075, 0.085):
            d = pocket(d, rect(u - x, v + 0.395, 0.046, 0.022, 0.022), w, T - 0.008, 0.004)
        # Lautsprecher: Löcher in Ringen auf einer runden, flach vertieften Scheibe
        d = pocket(d, hyp(u - 0.232, v + 0.500) - 0.122, w, T - 0.005, 0.006)
        for r, n in ((0.0, 1), (0.034, 6), (0.066, 12), (0.098, 18)):
            for k in range(n):
                d = pocket(d, hyp(u - 0.232 - r * np.cos(k * 2 * np.pi / n), v + 0.500 - r * np.sin(k * 2 * np.pi / n)) - 0.0085, w, T - 0.05, 0.002)
        return d
    def face(p):
        u, v, w = lean(p, H)
        return rise(glass(u, v), w, 0.05, T - 0.006, 0.006)
    def screen(p):
        u, v, w = lean(p, H)
        return rise(rect(u, v - 0.345, 0.232, 0.208, 0.004), w, 0.05, T - 0.0045, 0.001)
    def pad(p):
        u, v, w = lean(p, H)
        return rise(cross(u + 0.205, v + 0.175, 0.108, 0.038, 0.010), w, 0.06, T + 0.026, 0.008)
    def ab(p):
        u, v, w = lean(p, H)
        return least(*[rise(hyp(u - x, v + y) - 0.055, w, 0.06, T + 0.026, 0.012) for x, y in ((0.285, 0.155), (0.130, 0.210))])
    def pills(p):
        u, v, w = lean(p, H)
        return least(*[rise(rect(u - x, v + 0.395, 0.041, 0.017, 0.017), w, 0.06, T + 0.010, 0.006) for x in (-0.075, 0.085)])
    def lamp(p):
        u, v, w = lean(p, H)
        return rise(hyp(u + 0.282, v - 0.37) - 0.010, w, 0.06, T - 0.003, 0.002)
    return [("body", body, "#e3b20c", 0.42, 1), ("face", face, "#24242a", 0.10, 0), ("screen", screen, "#4d544c", 0.10, 0), ("pad", pad, "#212126", 0.4, 0),
            ("ab", ab, "#212126", 0.3, 0), ("pills", pills, "#2b2b30", 0.6, 0), ("lamp", lamp, "#7a1512", 0.2, 0), ("holder", holder(body, 0.34, 0.21), "#141416", 0.45, 1)]
