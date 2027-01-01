from formen import *

H, T = 1.48, 0.15
BOUNDS, FACES = ((-0.7, 0.7), (-0.05, 1.6), (-0.6, 0.45)), 16000
at = lambda u, v: spot(u, v, T, H)
PRINTS = [("logo", "z", at(-0.15, -0.012), 0.46, 0.062, 0, {"color": "#2c2f73"}),
          ("bezel", "z", at(0.02, 0.585), 0.50, 0.030, 0, {"text": "DOT MATRIX WITH STEREO SOUND", "color": "#c9c8d2"}),
          ("a", "z", at(0.355, -0.265), 0.05, 0.05, 0, {"text": "A", "color": "#2c2f73"}), ("b", "z", at(0.195, -0.340), 0.05, 0.05, 0, {"text": "B", "color": "#2c2f73"}),
          ("select", "z", at(-0.160, -0.550), 0.15, 0.036, 0, {"text": "SELECT", "color": "#2c2f73"}), ("start", "z", at(0.020, -0.550), 0.13, 0.036, 0, {"text": "START", "color": "#2c2f73"})]

def edge(u, v, w, h, r, big):
    """Rechteck, unten rechts stark gerundet."""
    return np.where((u > 0) & (v < 0), rect(u, v, w, h, big), rect(u, v, w, h, r))
def parts():
    def body(p):
        u, v, w = lean(p, H)
        d = rise(edge(u, v, 0.45, 0.74, 0.035, 0.19), w, -T, T, 0.022)
        d = groove(d, np.where(w > 0, v - 0.655, 1), 0.006, 0.012)
        d = groove(d, np.where((w > 0) & (v > 0.65), np.abs(u) - 0.375, 1), 0.006, 0.012)
        d = groove(d, w + 0.01, 0.004, 0.008)
        d = pocket(d, edge(u, v - 0.335, 0.388, 0.292, 0.03, 0.11), w, T - 0.045, 0.004)
        d = pocket(d, hyp(u + 0.245, v + 0.205) - 0.145, w, T - 0.008, 0.008)
        a, b = turn(u - 0.24, v + 0.195, 25)
        d = pocket(d, rect(a, b, 0.155, 0.075, 0.075), w, T - 0.008, 0.006)
        for k in (-0.160, 0.020):
            a, b = turn(u - k, v + 0.465, 25)
            d = pocket(d, rect(a, b, 0.078, 0.032, 0.032), w, T - 0.008, 0.005)
        # Lautsprecher: sechs schräge Schlitze
        a, b = turn(u - 0.290, v + 0.53, -62)
        d = pocket(d, both(np.abs(np.mod(b + 0.029, 0.058) - 0.029) - 0.0115, rect(a, b, 0.105, 0.143, 0.0)), w, T - 0.05, 0.004)
        # Drehregler an den Seiten
        return cut(d, both(rect(v - 0.22, w - 0.02, 0.1, 0.04, 0.01), 0.43 - np.abs(u)), 0.004)
    def bezel(p):
        u, v, w = lean(p, H)
        d = rise(edge(u, v - 0.335, 0.382, 0.286, 0.028, 0.105), w, 0.05, T - 0.005, 0.004)
        return pocket(d, rect(u, v - 0.315, 0.242, 0.218, 0.008), w, T - 0.022, 0.003)
    def screen(p):
        u, v, w = lean(p, H)
        return rise(rect(u, v - 0.315, 0.238, 0.214, 0.006), w, 0.05, T - 0.017, 0.002)
    def lines(k):
        def f(p):
            u, v, w = lean(p, H)
            q = np.maximum(rect(np.abs(u - 0.02) - 0.315, v - (0.590 - 0.018 * k), 0.052, 0.0045), 0)
            return rise(rect(np.abs(u - 0.02) - 0.312, v - (0.594 - 0.018 * k), 0.045, 0.0045), w, 0.1, T - 0.003, 0.001)
        return f
    def pad(p):
        u, v, w = lean(p, H)
        x, y = u + 0.245, v + 0.205
        d = rise(cross(x, y, 0.116, 0.039, 0.012), w, 0.08, T + 0.03 - 0.12 * (0.1 - hyp(x, y)) * (hyp(x, y) < 0.1), 0.008)
        return d
    def ab(p):
        u, v, w = lean(p, H)
        return least(*[both(hyp(u - x, v + y) - 0.058, slab(w, 0.08, T + 0.03 + 0.5 * ((u - x) ** 2 + (v + y) ** 2)), 0.010) for x, y in ((0.325, 0.155), (0.165, 0.230))])
    def pills(p):
        u, v, w = lean(p, H)
        q = [turn(u - k, v + 0.465, 25) for k in (-0.160, 0.020)]
        return least(*[rise(rect(a, b, 0.066, 0.021, 0.021), w, 0.08, T + 0.012, 0.008) for a, b in q])
    def lamp(p):
        u, v, w = lean(p, H)
        return rise(hyp(u + 0.315, v - 0.37) - 0.014, w, 0.1, T + 0.001, 0.004)
    grey = "#c3c0b8"
    return [("body", body, grey, 0.5, 1), ("bezel", bezel, "#6d6c78", 0.35, 0), ("screen", screen, "#7f8a34", 0.12, 0), ("red", lines(0), "#8c2456", 0.5, 0),
            ("blue", lines(1), "#33366f", 0.5, 0), ("pad", pad, "#1c1c20", 0.4, 0), ("ab", ab, "#8e1f4d", 0.3, 0), ("pills", pills, "#77757d", 0.7, 0),
            ("lamp", lamp, "#7a1512", 0.2, 0), ("holder", holder(body, 0.40, 0.23), "#141416", 0.45, 1)]
