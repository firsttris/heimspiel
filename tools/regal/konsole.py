"""Baut die Konsolen der Vitrine und schreibt regal/konsole-<name>.bin.

blender -b -P tools/regal/konsole.py -- <Ordner> snes|n64|ps2 [Raster] [Vorschau.png]

Jedes Gehäuse ist als Abstandsfunktion beschrieben: So sind alle Kanten rund wie bei gegossenem Kunststoff und die
Normalen genau. Eine Einheit sind 10 cm, x nach rechts, y nach oben, z nach vorn. Die Schatten in Fugen und Schächten
rechnet Cycles je Eckpunkt. Für Aufdrucke gibt es nur leere Felder, die sich an die Oberfläche schmiegen; was darauf
steht, malt erst das Gerät (src/regal/modelle.ts).
"""
import bpy, sys, os, json, gzip, struct, time, numpy as np, openvdb as vdb

args = sys.argv[sys.argv.index("--") + 1:]
OUT, WHAT = os.path.abspath(args[0]), args[1]
STEP = float(args[2]) if len(args) > 2 else 0.005
SHOT = args[3] if len(args) > 3 else None

# ---------- Formen ----------
hyp = np.hypot
def ss(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)
def both(a, b, r=0.0):
    """Schnitt mit runder Kante."""
    if not r:
        return np.maximum(a, b)
    return np.minimum(np.maximum(a, b), -r) + hyp(np.maximum(a + r, 0), np.maximum(b + r, 0))
def cut(a, b, r=0.0):
    return both(a, -b, r)
def join(a, b, r=0.0):
    """Vereinigung mit Hohlkehle."""
    return -both(-a, -b, r)
def rect(x, y, w, h, r=0.0):
    """Rechteck mit halber Breite w und halber Höhe h."""
    qx, qy = np.abs(x) - w + r, np.abs(y) - h + r
    return hyp(np.maximum(qx, 0), np.maximum(qy, 0)) + np.minimum(np.maximum(qx, qy), 0) - r
def slab(v, a, b):
    return np.maximum(a - v, v - b)
def box(p, x, y, z, r=0.0, corner=None):
    """Kasten von..bis; corner: Radius der Ecken von oben gesehen."""
    mid, half = lambda q: (q[0] + q[1]) / 2, lambda q: (q[1] - q[0]) / 2
    return both(rect(p[0] - mid(x), p[2] - mid(z), half(x), half(z), max(r, corner or r)), slab(p[1], *y), r)
def groove(d, q, w, deep):
    """Fuge entlang q = 0."""
    return cut(d, both(np.abs(q) - w, -d - deep), 0.002)

# ---------- Konsolen: je Teil Name, Funktion, Farbe, Rauheit, Narbung ----------
def snes():
    light, dark, black, knob = "#c6c5ca", "#85878d", "#3a3b40", "#74777f"
    plate = "#d3d0c9"
    # Höhe der Oberseite: Mitte erhaben, vorn abfallend.
    def roof(x, z):
        return 0.685 - 0.10 * ss(0.44, 1.21, z) ** 1.1 - 0.012 * (x / 0.8) ** 2
    def shoulder(z):
        return 0.638 - 0.075 * ss(0.44, 1.21, z)
    def shell(p):
        x, y, z = p
        plan = rect(x, z, 1.0, 1.21, 0.13)
        low = both(both(plan + 0.02 + 0.03 * ss(0.3, 0.0, y), -y, 0.03), y - 0.37, 0.012)
        high = both(plan, slab(y, 0.33, 9) , 0.02)
        high = both(high, y - shoulder(z), 0.07)
        d = join(low, high, 0.0)
        mid = both(both(rect(x, z, 0.80, 1.185, 0.05), y - roof(x, z), 0.028), 0.4 - y)
        d = join(d, mid, 0.012)
        d = groove(d, np.where(y > 0.5, np.abs(x) - 0.806, 1), 0.007, 0.012)
        # Mulde für das dunkle Feld und die Schilder vorn
        top = y - roof(x, z)
        d = cut(d, both(rect(x, z + 0.20, 0.785, 0.625, 0.11), -top - 0.10), 0.004)
        d = cut(d, both(rect(x, y - 0.235, 0.765, 0.112, 0.11), 1.09 - z), 0.006)
        # Betriebslampe
        d = cut(d, both(rect(x - 0.53, z - 0.92, 0.05, 0.016, 0.016), -top - 0.02), 0.004)
        # Lüftung an den Seiten und hinten
        rib = np.abs(np.mod(z + 0.02, 0.055) - 0.0275) - 0.011
        d = cut(d, both(both(rib, rect(z + 0.55, y - 0.2, 0.42, 0.075, 0.01)), 0.93 - np.abs(x)), 0.004)
        back = np.minimum(rect(x - 0.45, y - 0.3, 0.26, 0.10, 0.02), hyp(x + 0.35, y - 0.3) - 0.07)
        return cut(d, both(back, z + 1.15), 0.006)
    def feet(p):
        x, y, z = p
        return both(hyp(np.abs(x) - 0.78, np.abs(z) - 0.95) - 0.09, slab(y, -0.02, 0.05), 0.008)
    def field(p):
        x, y, z = p
        top = y - roof(x, z)
        d = both(both(rect(x, z + 0.20, 0.778, 0.618, 0.105), top - 0.012, 0.014), -top - 0.11)
        slot = rect(x, z + 0.30, 0.61, 0.088, 0.05)
        d = cut(d, both(slot, -top - 0.03), 0.014)
        for cx, w in ((-0.55, 0.16), (0.55, 0.16)):
            d = cut(d, both(rect(x - cx, z - 0.21, w + 0.012, 0.15, 0.035), -top - 0.10), 0.004)
        d = cut(d, both(rect(x, z - 0.20, 0.292, 0.142, 0.05), -top - 0.04), 0.008)
        return d
    def flap(p):
        x, y, z = p
        top = y - roof(x, z)
        d = both(both(rect(x, z + 0.30, 0.60, 0.082, 0.045), top + 0.012 + 0.10 * np.abs(z + 0.30), 0.006), -top - 0.08)
        for k in (-1, 1):
            d = cut(d, both(rect(x - k * 0.52, z + 0.30, 0.006, 0.05), -top - 0.03), 0.003)
        return d
    def frames(p):
        x, y, z = p
        top = y - roof(x, z)
        q = rect(np.abs(x) - 0.55, z - 0.21, 0.168, 0.146, 0.034)
        return both(both(cut(q, q + 0.017), top - 0.017, 0.005), -top - 0.06)
    def pits(p):
        x, y, z = p
        top = y - roof(x, z)
        left = both(rect(x + 0.55, z - 0.21, 0.152, 0.13, 0.02), slab(top, -0.09, -0.035))
        right = both(rect(x - 0.55, z - 0.21, 0.152, 0.13, 0.02), slab(top, -0.09, 0.004), 0.008)
        right = cut(right, both(hyp(x - 0.55, (z - 0.21)) - 0.42, 0.045 - (top + 0.05 + 0.25 * (z - 0.21) ** 2)), 0.0)
        return np.minimum(left, right)
    def slider(p):
        x, y, z = p
        top = y - roof(x, z)
        d = both(rect(x + 0.55, z - 0.16, 0.138, 0.062, 0.02), slab(top, -0.09, 0.012), 0.012)
        ridge = hyp(top - 0.022, z - 0.17) - 0.026
        return join(d, both(ridge, np.abs(x + 0.55) - 0.132, 0.012), 0.012)
    def eject(p):
        x, y, z = p
        top = y - roof(x, z)
        lift = 0.055 - 0.02 * ss(0.1, 0.34, z) - 0.05 * (x / 0.55) ** 2 * 0.3
        return both(both(rect(x, z - 0.20, 0.28, 0.13, 0.045), top - lift, 0.03), -top - 0.08)
    def ports(p):
        x, y, z = p
        d = both(rect(x, y - 0.235, 0.755, 0.102, 0.10), slab(z, 1.12, 1.182), 0.006)
        for cx in (-0.33, 0.33):
            d = cut(d, both(rect(x - cx, y - 0.235, 0.205, 0.056, 0.03), 1.13 - z), 0.006)
        return groove(d, np.abs(np.abs(x) - 0.64) * 0 + hyp(np.abs(x) - 0.655, y - 0.235) - 0.055, 0.005, 0.006)
    def plugs(p):
        x, y, z = p
        d = np.full_like(x, 9.0)
        for cx in (-0.33, 0.33):
            for a, b in ((-0.18, 0.045), (0.06, 0.18)):
                d = np.minimum(d, both(rect(x - cx - (a + b) / 2, y - 0.235, (b - a) / 2, 0.036, 0.016), slab(z, 1.10, 1.165), 0.004))
            for i in range(7):
                at = -0.146 + i * 0.0515 + (0.016 if i > 3 else 0)
                d = cut(d, both(hyp(x - cx - at, y - 0.235) - 0.014, 1.12 - z), 0.002)
        return d
    def lamp(p):
        x, y, z = p
        top = y - roof(x, z)
        return both(rect(x - 0.53, z - 0.92, 0.046, 0.012, 0.012), slab(top, -0.05, -0.006), 0.003)
    return [("shell", shell, light, 0.5, 1), ("feet", feet, "#4a4a4e", 0.8, 0), ("field", field, dark, 0.52, 1), ("flap", flap, "#5d6067", 0.45, 1),
            ("frames", frames, light, 0.45, 0), ("pits", pits, black, 0.45, 1), ("slider", slider, "#55585f", 0.4, 0), ("eject", eject, knob, 0.42, 1),
            ("ports", ports, plate, 0.45, 0), ("plugs", plugs, "#9c9da3", 0.5, 0), ("lamp", lamp, "#7a2320", 0.2, 0)]

def n64():
    grey, light, black = "#3b3b40", "#b0b2b6", "#060607"
    def lip(x):
        return 0.46 + 0.145 * np.exp(-((x / 0.40) ** 2)) + 0.02 * ss(0.6, 1.1, np.abs(x))
    def hill(x, z):
        back = 0.61 + 0.12 * ss(-0.95, 0.12, z)
        t = ss(0.02, 0.86, z)
        return back + (lip(x) - back) * t
    def edge(x, z):
        """Rand der flachen Mulde um Schacht und Lüftung."""
        side = np.abs(x) - (0.66 - 0.10 * (z + 0.35))
        arc = z - (0.06 - 0.20 * (x / 0.62) ** 2)
        return both(side, arc, 0.22)
    def roof(x, z):
        return hill(x, z) - 0.055 * ss(0.035, -0.035, edge(x, z)) * (0.55 + 0.45 * ss(-0.95, -0.1, z))
    def vents(x, z):
        rib = np.abs(np.mod(x - 0.30 * (z + 0.1) + 0.034, 0.068) - 0.034) - 0.0185
        return both(both(rib, both(z - (0.005 - 0.17 * (x / 0.6) ** 2), -0.175 - z)), np.abs(x) - 0.585, 0.006)
    def shell(p):
        x, y, z = p
        # Unterhalb der Haube tritt die Front etwas zurück.
        plan = rect(x, z + 0.07, 1.13 - 0.02 * ss(0.5, 0, y), 0.86, 0.24) + 0.022 * ss(lip(x) - 0.045, lip(x) - 0.075, y) * ss(0.45, 0.6, z)
        top = y - roof(x, z)
        d = both(both(plan, top * 0.93, 0.045), 0.05 - y, 0.03)
        fx, fz = np.abs(x) - 1.065, z - 0.70
        foot = both(rect(fx, fz, 0.235, 0.275, 0.19), slab(y, 0.03, 0.375 - 0.10 * ss(0.0, 0.3, hyp(np.maximum(fx, 0), np.maximum(fz, 0)))), 0.05)
        d = join(d, foot, 0.03)
        d = groove(d, y - 0.235, 0.007, 0.011)
        d = cut(d, both(rect(x, z + 0.40, 0.63, 0.115, 0.03), -top - 0.075), 0.022)
        d = cut(d, both(vents(x, z), -top - 0.09), 0.004)
        lid = rect(x, z - 0.36, 0.37 + 0.06 * (z - 0.36), 0.20, 0.07)
        d = groove(d, np.where(y > 0.4, lid, 1), 0.006, 0.012)
        d = cut(d, both(rect(x, z - 0.205, 0.075, 0.026, 0.012), -top - 0.03), 0.006)
        for i in range(4):
            d = cut(d, both(hyp(x + 0.10 - i * 0.066, z - 0.275) - 0.006, -top - 0.01), 0.002)
        for k in (-1, 1):
            u, v = x - k * 0.74, z - 0.35
            d = cut(d, both(rect(u, v, 0.105, 0.19, 0.10), -top - 0.05), 0.012)
        # Gitter an den Seiten
        rib = np.abs(np.mod(z, 0.06) - 0.03) - 0.014
        d = cut(d, both(both(rib, rect(z + 0.35, y - 0.20, 0.38, 0.09, 0.0)), 1.04 - np.abs(x)), 0.004)
        for cx in (-0.70, -0.415, 0.415, 0.70):
            d = cut(d, both(hyp(x - cx, y - 0.265) - 0.128, 0.70 - z), 0.008)
        d = cut(d, both(badge2(x, y) - 0.006, 0.73 - z), 0.006)
        # Rückseite: großer Schacht fürs Netzteil
        d = cut(d, both(rect(x - 0.25, y - 0.26, 0.55, 0.16, 0.02), z + 0.80), 0.01)
        return cut(d, both(rect(x + 0.72, y - 0.22, 0.24, 0.12, 0.02), z + 0.86), 0.01)
    def badge2(x, y):
        v = y - 0.395
        return rect(x / (1 + 0.42 * v), v, 0.262, 0.132, 0.035)
    def pads(p):
        x, y, z = p
        return both(np.where(z > 0, rect(np.abs(x) - 1.065, z - 0.70, 0.19, 0.23, 0.16), rect(np.abs(x) - 0.88, z + 0.70, 0.16, 0.14, 0.12)), slab(y, 0.0, 0.06), 0.01)
    def badge(p):
        x, y, z = p
        return both(badge2(x, y), slab(z, 0.70, 0.779), 0.007)
    def flaps(p):
        x, y, z = p
        top = y - roof(x, z)
        d = both(rect(x, z + 0.385, 0.612, 0.088, 0.02), slab(top, -0.12, -0.034 - 0.10 * np.abs(z + 0.385)), 0.008)
        d = groove(d, z + 0.385, 0.006, 0.02)
        return groove(d, np.abs(x) - 0.41, 0.004, 0.006)
    def rings(p):
        x, y, z = p
        d = np.full_like(x, 9.0)
        for cx in (-0.70, -0.415, 0.415, 0.70):
            u, v = x - cx, y - 0.265
            r = hyp(u, v)
            e = both(r - 0.122, slab(z, 0.68, 0.815), 0.018)
            hole = both(r - 0.090, -v - 0.052, 0.012)
            e = cut(e, both(hole, 0.765 - z), 0.006)
            isle = both(both(r - 0.074, -v - 0.036, 0.012), slab(z, 0.70, 0.806), 0.006)
            isle = cut(isle, both(rect(u, v - 0.002, 0.056, 0.024, 0.024), 0.765 - z), 0.004)
            d = np.minimum(d, np.minimum(e, isle))
        return d
    def pins(p):
        x, y, z = p
        d = np.full_like(x, 9.0)
        for cx in (-0.70, -0.415, 0.415, 0.70):
            for i in (-1, 0, 1):
                d = np.minimum(d, both(hyp(x - cx - i * 0.034, y - 0.267) - 0.0115, slab(z, 0.75, 0.80), 0.003))
        return d
    def knobs(p):
        x, y, z = p
        top = y - roof(x, z)
        u, v = np.abs(x) - 0.74, z - 0.35
        well = both(rect(u, v, 0.108, 0.193, 0.10), slab(top, -0.09, -0.045))
        reset = both(both(rect(u, v - 0.0, 0.096, 0.181, 0.092), slab(top, -0.09, 0.016), 0.02), -x)
        power = both(both(rect(u, v - 0.035, 0.094, 0.142, 0.09), slab(top, -0.09, 0.010), 0.016), x)
        ridge = both(hyp(top - 0.012, (v + 0.055) * 0.7) - 0.030, rect(u, v, 0.092, 0.177, 0.09), 0.01)
        power = join(power, both(ridge, x), 0.012)
        return np.minimum(well, np.minimum(reset, power))
    def lamp(p):
        x, y, z = p
        return both(rect(x, y - 0.165, 0.062, 0.018, 0.018), slab(z, 0.70, 0.772), 0.005)
    return [("shell", shell, grey, 0.5, 1), ("pads", pads, "#111113", 0.8, 0), ("badge", badge, black, 0.09, 0), ("flaps", flaps, light, 0.5, 1),
            ("rings", rings, light, 0.42, 0), ("pins", pins, "#1b1b1d", 0.4, 0), ("knobs", knobs, "#34343a", 0.38, 0), ("lamp", lamp, "#3a0c0a", 0.2, 0)]

def ps2():
    black = "#29292d"
    FIN, PITCH, LOW = 0.047, 0.0868, 0.298
    fin = lambda i: LOW + i * PITCH                  # Unterkante der i-ten Rippe, 5 ist der Deckel
    def shell(p):
        x, y, z = p
        core = both(rect(x, z + 0.03, 1.43, 0.86, 0.01), slab(y, LOW + 0.01, 0.76))
        i = np.clip(np.floor((y - LOW + (PITCH - FIN) / 2) / PITCH), 0, 5)
        plan = rect(x, z, 1.505, 0.91, 0.012)
        d = np.minimum(core, both(plan, np.abs(y - LOW - i * PITCH - FIN / 2) - FIN / 2, 0.006))
        # Laufwerk: Fugen an beiden Enden, Schächte für Speicherkarten und Controller
        for a, b, at in ((2, 3, 1.02), (2, 3, -0.27)):
            d = cut(d, both(both(np.abs(x - at) - 0.006, 0.80 - z), slab(y, fin(a) - 0.02, fin(b) + FIN + 0.02)), 0.002)
        for x0, x1 in ((-1.36, -0.93), (-0.80, -0.37)):
            d = cut(d, both(both(slab(x, x0, x1), 0.80 - z), slab(y, fin(3) - 0.012, fin(4) - 0.006)), 0.004)
            d = cut(d, both(both(slab(x, x0, x1), 0.80 - z), slab(y, fin(1) - 0.022, fin(2) - 0.008)), 0.004)
        for a, b in ((4, 4), (0, 1)):
            d = cut(d, both(both(slab(x, 1.215, 1.425), 0.78 - z), slab(y, fin(a) - 0.03, fin(b) + FIN + 0.012)), 0.003)
        return d
    def lower(p):
        x, y, z = p
        d = both(rect(x + 0.19, z + 0.055, 1.27, 0.80, 0.015), slab(y, 0.02, 0.32), 0.008)
        v = np.abs(np.mod(y - 0.055, 0.050) - 0.025) - 0.017
        u = np.abs(np.mod(x, 0.115) - 0.0575) - 0.0515
        d = cut(d, both(both(np.maximum(u, v), rect(x - 0.10, y - 0.155, 0.86, 0.1, 0.0)), 0.69 - z), 0.003)
        d = cut(d, both(rect(x + 1.19, y - 0.155, 0.222, 0.115, 0.01), 0.738 - z), 0.003)
        # Rückseite: Lüfter und Buchsen
        d = cut(d, both(both(np.abs(np.mod(x, 0.05) - 0.025) - 0.013, rect(x + 0.6, y - 0.17, 0.5, 0.1, 0.02)), z + 0.80), 0.003)
        return cut(d, both(rect(x - 0.55, y - 0.17, 0.4, 0.08, 0.02), z + 0.80), 0.004)
    def tail(p):
        """Hinten schließt der Aufbau glatt ab."""
        x, y, z = p
        return both(both(np.abs(x) - 1.42, slab(y, LOW, 0.75)), slab(z, -0.905, -0.5), 0.01)
    def cards(p):
        x, y, z = p
        d = np.full_like(x, 9.0)
        for x0, x1 in ((-1.352, -0.938), (-0.792, -0.378)):
            d = np.minimum(d, both(both(slab(x, x0, x1), slab(z, 0.7, 0.875)), slab(y, fin(3) - 0.006, fin(4) - 0.012), 0.005))
            e = both(both(slab(x, x0, x1), slab(z, 0.7, 0.88)), slab(y, fin(1) - 0.016, fin(2) - 0.014), 0.006)
            for i in range(9):
                at = x0 + 0.045 + i * 0.0385 + (i // 3) * 0.008
                e = cut(e, both(hyp(x - at, y - (fin(1) + fin(2) - 0.03) / 2) - 0.0125, 0.82 - z), 0.002)
            d = np.minimum(d, e)
        return d
    def keys(p):
        return np.minimum(both(both(slab(p[0], 1.222, 1.418), slab(p[2], 0.7, 0.915), 0.008), slab(p[1], fin(4) - 0.022, fin(4) + FIN + 0.008), 0.008), both(both(slab(p[0], 1.222, 1.418), slab(p[2], 0.7, 0.915), 0.008), slab(p[1], fin(0) - 0.004, fin(1) + FIN + 0.004), 0.008))
    def sockets(p):
        x, y, z = p
        d = both(rect(x + 1.19, y - 0.155, 0.218, 0.111, 0.008), slab(z, 0.70, 0.742), 0.003)
        for cx, w, h in ((-1.30, 0.062, 0.028), (-1.14, 0.062, 0.028), (-1.02, 0.026, 0.020)):
            d = cut(d, both(rect(x - cx, y - 0.14, w, h, 0.004), 0.71 - z), 0.002)
        return d
    def holes(p):
        x, y, z = p
        d = np.full_like(x, 9.0)
        for cx, w, h in ((-1.30, 0.075, 0.036), (-1.14, 0.075, 0.036), (-1.02, 0.036, 0.028)):
            q = rect(x - cx, y - 0.14, w, h, 0.004)
            d = np.minimum(d, both(q, slab(z, 0.68, 0.716)))
            if w > 0.05:
                d = np.minimum(d, both(rect(x - cx, y - 0.132, 0.045, 0.008), slab(z, 0.70, 0.736), 0.002))
        return d
    def feet(p):
        x, y, z = p
        return both(rect(np.abs(x + 0.19) - 1.1, np.abs(z + 0.05) - 0.62, 0.09, 0.05, 0.05), slab(y, 0, 0.04), 0.008)
    return [("shell", shell, black, 0.42, 1), ("lower", lower, "#242428", 0.5, 1), ("tail", tail, black, 0.45, 1), ("cards", cards, "#1b1b1e", 0.35, 0),
            ("keys", keys, "#202024", 0.28, 0), ("sockets", sockets, "#26379c", 0.4, 0), ("holes", holes, "#08080a", 0.5, 0), ("feet", feet, "#0c0c0d", 0.8, 0)]

# Felder für Aufdrucke: Name, von wo (y oben, z vorn), Mitte, Breite, Höhe, Drehung in Vierteln
PRINTS = {
    "snes": [("logo", "y", (-0.43, 0.72), 0.60, 0.150, 0), ("dots", "y", (0.57, -0.62), 0.28, 0.18, 0), ("power", "y", (-0.55, 0.285), 0.21, 0.05, 0),
             ("reset", "y", (0.55, 0.285), 0.21, 0.05, 0), ("eject", "y", (0.0, 0.20), 0.2, 0.05, 0), ("one", "z", (-0.655, 0.235), 0.07, 0.07, 0), ("two", "z", (0.655, 0.235), 0.07, 0.07, 0)],
    "n64": [("logo", "z", (0.0, 0.405), 0.43, 0.062, 0)],
    "ps2": [("logo", "y", (0.08, 0.0), 1.24, 0.213, 1), ("power", "z", (1.32, 0.661), 0.055, 0.055, 1), ("eject", "z", (1.32, 0.365), 0.085, 0.085, 1)],
}
def patch(solid, axis, at, w, h, turn, n=28):
    # Schickt aus jedem Punkt des Feldes einen Strahl auf das Gehäuse.
    m = max(4, round(n * h / w))
    u, v = (q.ravel() for q in np.meshgrid(np.linspace(0, 1, n + 1), np.linspace(0, 1, m + 1)))
    a, b = (u - 0.5) * w, (v - 0.5) * h
    if turn:                                           # Die Schrift liest sich hochkant, oben ist rechts.
        a, b = b, -a
    p = np.stack([at[0] + a, np.full_like(a, 1.0), at[1] - b] if axis == "y" else [at[0] + a, at[1] + b, np.full_like(a, 1.4)], -1)
    k = 1 if axis == "y" else 2
    for _ in range(90):
        p[:, k] -= 0.6 * solid(p.T)
    g = slope(solid, p, 0.002)
    g /= np.linalg.norm(g, axis=1, keepdims=True)
    i = np.arange((n + 1) * (m + 1)).reshape(m + 1, n + 1)
    q = np.stack([i[:-1, :-1], i[:-1, 1:], i[1:, 1:], i[1:, :-1]], -1).reshape(-1, 4)
    return p + g * 0.0016, g, np.stack([u, v], -1), np.concatenate([q[:, [0, 1, 2]], q[:, [0, 2, 3]]])

# ---------- Netz ----------
BOUNDS = ((-1.62, 1.62), (-0.08, 0.86), (-1.32, 1.32))
def mesh(f, h, fine=0.08):
    """Rechnet nur Würfel nahe der Oberfläche genau aus."""
    B = 8
    lo = np.array([b[0] for b in BOUNDS], np.float32)
    n = [int(np.ceil((b[1] - b[0]) / (h * B))) for b in BOUNDS]
    I = np.stack(np.meshgrid(*[np.arange(k) for k in n], indexing="ij"), -1).reshape(-1, 3)
    mid = lo + (I * B + (B - 1) / 2) * h
    d = f(mid.T.astype(np.float32))
    near = np.abs(d) < h * B * 0.87 * 1.7
    grid = vdb.FloatGrid(h * 4)
    for i in I[(d <= 0) & ~near]:
        a = i * B
        grid.fill(tuple(int(v) for v in a), tuple(int(v) for v in a + B - 1), -h * 4)
    ofs = np.stack(np.meshgrid(*[np.arange(B)] * 3, indexing="ij"), -1).reshape(-1, 3)
    todo = I[near]
    for k in range(0, len(todo), 1500):
        part = todo[k:k + 1500]
        p = lo + (part[:, None] * B + ofs[None]) * h
        v = np.clip(f(p.reshape(-1, 3).T.astype(np.float32)), -h * 4, h * 4).reshape(-1, B, B, B).astype(np.float32)
        for a, q in zip(part, v):
            grid.copyFromArray(q, ijk=tuple(int(x) for x in a * B))
    v, t, q = grid.convertToPolygons(0.0, fine)
    v = v * h + lo
    tri = np.concatenate([t, q[:, [0, 1, 2]], q[:, [0, 2, 3]]]) if len(t) else np.concatenate([q[:, [0, 1, 2]], q[:, [0, 2, 3]]])
    return v.astype(np.float64), tri.astype(np.int64)
def slope(f, v, e):
    g = np.stack([f((v + e * np.eye(3)[k]).T) - f((v - e * np.eye(3)[k]).T) for k in range(3)], -1) / (2 * e)
    return g
def fit(f, v, h):
    """Schiebt die Ecken genau auf die Oberfläche."""
    for _ in range(3):
        g = slope(f, v, h * 0.1)
        s = f(v.T) / np.maximum((g * g).sum(1), 0.25)
        v = v - np.clip(s, -h, h)[:, None] * g
    return v

def thin(v, t, ratio):
    """Fasst zusammen, was in einer Ebene liegt."""
    me = bpy.data.meshes.new("t")
    me.from_pydata(v, [], t.tolist())
    o = bpy.data.objects.new("t", me)
    bpy.context.scene.collection.objects.link(o)
    m = o.modifiers.new("d", "DECIMATE")
    m.ratio = ratio
    e = o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh()
    e.calc_loop_triangles()
    a, b = np.empty(len(e.vertices) * 3, np.float32), np.empty(len(e.loop_triangles) * 3, np.int32)
    e.vertices.foreach_get("co", a)
    e.loop_triangles.foreach_get("vertices", b)
    bpy.data.objects.remove(o)
    return a.reshape(-1, 3).astype(np.float64), b.reshape(-1, 3).astype(np.int64)

t0 = time.time()
parts = {"snes": snes, "n64": n64, "ps2": ps2}[WHAT]()
P, N, C, S, T_ = [], [], [], [], []
count = 0
def srgb(c):
    return [int(c[i:i + 2], 16) for i in (1, 3, 5)]
for name, f, color, rough, grain in parts:
    v, t = mesh(f, STEP)
    v = fit(f, v, STEP)
    v, t = thin(v, t, max(0.2, min(1, 36000 / len(t))))
    v = fit(f, v, STEP * 0.3)
    n = slope(f, v, STEP * 0.35)
    n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)
    a, b, c = (v[t[:, k]] for k in range(3))
    face = np.cross(b - a, c - a)
    keep = np.linalg.norm(face, axis=1) > 1e-10
    t, face = t[keep], face[keep]
    if (np.einsum("ij,ij->i", face, n[t[:, 0]]) < 0).mean() > 0.5:
        t = t[:, ::-1]
    P.append(v); N.append(n); T_.append(t + count)
    C.append(np.tile(srgb(color), (len(v), 1))); S.append(np.tile([round(rough * 255), grain * 255], (len(v), 1)))
    count += len(v)
    print("TEIL", name, len(v), len(t), round(time.time() - t0, 1), flush=True)
P, N, C, S, T_ = (np.concatenate(x) for x in (P, N, C, S, T_))

# ---------- Schatten in den Fugen ----------
bpy.ops.wm.read_factory_settings(use_empty=True)
s = bpy.context.scene
s.render.engine = "CYCLES"
s.cycles.device = "CPU"
s.render.threads_mode = "FIXED"
s.render.threads = 3
s.cycles.samples = 48
w = bpy.data.worlds.new("w")
s.world = w
w.light_settings.distance = 0.7
me = bpy.data.meshes.new(WHAT)
q = np.stack([P[:, 0], -P[:, 2], P[:, 1]], -1)
me.from_pydata(q, [], T_.tolist())
o = bpy.data.objects.new(WHAT, me)
s.collection.objects.link(o)
mat = bpy.data.materials.new("m")
mat.use_nodes = True
me.materials.append(mat)
me.shade_smooth()
me.normals_split_custom_set_from_vertices(np.stack([N[:, 0], -N[:, 2], N[:, 1]], -1))
layer = me.color_attributes.new("ao", "FLOAT_COLOR", "POINT")
me.color_attributes.active_color = layer
o.select_set(True)
bpy.context.view_layer.objects.active = o
bpy.ops.object.bake(type="AO", target="VERTEX_COLORS")
ao = np.empty(len(P) * 4, np.float32)
me.color_attributes["ao"].data.foreach_get("color", ao)
ao = np.clip(ao.reshape(-1, 4)[:, 0], 0, 1)
print("AO", ao.min(), ao.mean(), round(time.time() - t0, 1), flush=True)

# Neben einer Fuge liegen oft lange flache Dreiecke; ohne das hier zöge sich der Schatten der Fuge als Zacke hinein.
E_ = np.concatenate([T_[:, [0, 1]], T_[:, [1, 2]], T_[:, [2, 0]]])
E_ = np.concatenate([E_, E_[:, ::-1]])
E_ = E_[(np.linalg.norm(P[E_[:, 0]] - P[E_[:, 1]], axis=1) > 0.022) & (np.einsum("ij,ij->i", N[E_[:, 0]], N[E_[:, 1]]) > 0.99) & (ao[E_[:, 0]] > 0.3)]
open_ = ao.copy()
np.maximum.at(open_, E_[:, 0], 0.97 * ao[E_[:, 1]])
ao = open_
# Was nie Licht sieht, liegt im Inneren und fällt weg.
T_ = T_[(ao[T_] > 0).any(1)]
used = np.unique(T_)
index = np.full(len(P), -1)
index[used] = np.arange(len(used))
T_ = index[T_]
P, N, C, S, ao = (x[used] for x in (P, N, C, S, ao))
os.makedirs(OUT, exist_ok=True)
half = float(np.abs(P).max())
size = [float(P[:, k].max() - P[:, k].min()) for k in range(3)]
solid = lambda p: np.min([f(p) for _, f, *_ in parts], axis=0)
prints, blobs = [], []
for name, axis, at, pw, ph, turn in PRINTS[WHAT]:
    p, n, uv, t = patch(solid, axis, at, pw, ph, turn)
    blobs.append(np.concatenate([p, n, uv], 1).astype("<f4").tobytes() + t.astype("<u4").tobytes())
    prints.append({"name": name, "points": len(p), "faces": len(t), "ratio": pw / ph})
head = json.dumps({"points": len(P), "faces": len(T_), "half": half, "size": size, "prints": prints}).encode()
head += b" " * (-len(head) % 4)
raw = [struct.pack("<I", len(head)), head,
       np.concatenate([np.round(P / half * 32767), np.zeros((len(P), 1))], 1).astype("<i2").tobytes(),
       np.concatenate([np.round(N * 127), np.zeros((len(P), 1))], 1).astype("i1").tobytes(),
       np.concatenate([C, np.round(ao[:, None] * 255)], 1).astype("u1").tobytes(),
       np.concatenate([S, np.zeros((len(P), 2))], 1).astype("u1").tobytes(),
       T_.astype("<u4").tobytes(), *blobs]
# Gepackt; das Regal packt es selbst aus.
with open(os.path.join(OUT, f"konsole-{WHAT}.bin"), "wb") as out:
    out.write(gzip.compress(b"".join(raw), 9, mtime=0))
print("FERTIG", WHAT, len(P), len(T_), [round(x, 2) for x in size], round(time.time() - t0, 1), flush=True)

if SHOT:
    from mathutils import Vector
    me = bpy.data.meshes.new("fertig")
    me.from_pydata(np.stack([P[:, 0], -P[:, 2], P[:, 1]], -1), [], T_.tolist())
    me.shade_smooth()
    me.normals_split_custom_set_from_vertices(np.stack([N[:, 0], -N[:, 2], N[:, 1]], -1))
    me.materials.append(mat)
    o.data = me
    col = me.color_attributes.new("farbe", "FLOAT_COLOR", "POINT")
    lin = np.where(C / 255 <= 0.04045, C / 255 / 12.92, ((C / 255 + 0.055) / 1.055) ** 2.4)
    col.data.foreach_set("color", np.concatenate([lin, np.ones((len(P), 1))], 1).astype(np.float32).ravel())
    r = me.color_attributes.new("rau", "FLOAT_COLOR", "POINT")
    r.data.foreach_set("color", np.repeat(S[:, :1] / 255, 4, 1).astype(np.float32).ravel())
    t = mat.node_tree
    b = next(n for n in t.nodes if n.type == "BSDF_PRINCIPLED")
    for a, k in (("farbe", "Base Color"), ("rau", "Roughness")):
        n = t.nodes.new("ShaderNodeVertexColor"); n.layer_name = a
        t.links.new(n.outputs[0], b.inputs[k])
    w.use_nodes = True
    bg = next((n for n in w.node_tree.nodes if n.type == "BACKGROUND"), None)
    if bg: bg.inputs[0].default_value = (0.8, 0.85, 1, 1); bg.inputs[1].default_value = 0.3
    for at, size_, e in (((-3, -3, 5), 2.5, 130), ((3.5, 1, 4), 1.2, 90)):
        l = bpy.data.lights.new("l", "AREA"); l.size = size_; l.energy = e
        lo = bpy.data.objects.new("l", l); lo.location = at
        lo.rotation_euler = (-Vector(at)).to_track_quat("-Z", "Y").to_euler(); s.collection.objects.link(lo)
    cam = bpy.data.cameras.new("c"); co = bpy.data.objects.new("c", cam); s.collection.objects.link(co); s.camera = co
    cam.angle = 0.42
    s.render.resolution_x, s.render.resolution_y = 1100, 760
    s.cycles.samples, s.cycles.use_denoising = 40, True
    s.view_settings.view_transform = "Standard"
    for k, at in (("a", (-3.4, -6.6, 5.0)), ("b", (1.2, -8, 2.2))):
        co.location = at
        co.rotation_euler = (Vector((0, 0, 0.3)) - Vector(at)).to_track_quat("-Z", "Y").to_euler()
        s.render.filepath = SHOT.replace(".png", f"-{k}.png")
        bpy.ops.render.render(write_still=True)
