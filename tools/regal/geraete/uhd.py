"""Ein schwerer 4K-Player: dicke Front aus dunklem Aluminium, darin ein Streifen Glas mit der Lade, seitlich Kühlrippen."""
SIZE, SLIDE = (3.6, 1.02, 2.4), 1.22
F, FRONT, LIGHT, BACK = 1.2, 120, 0.25, 260
X, Y = 0.0, 0.60

def body():
    alu = stuff("alu", "#5c5b5e", 0.30, 1, brushed="x")
    top = stuff("blech", "#2c2c2f", 0.36, 0.9, brushed="z")
    glass = stuff("glas", "#040405", 0.03, coat=1)
    polish = stuff("fase", "#c8c6c2", 0.10, 1)
    dark = stuff("schacht", "#060607", 0.7)
    gold = stuff("gold", "#c79a55", 0.18, 1)
    ink = stuff("druck", "#d6d5d2", 0.4)
    lit = stuff("anzeige", "#ffd9a0", 0.4, glow=5)
    lamp = stuff("lampe", "#ffb45a", 0.3, glow=9)
    slits = join([raw_box((x - 0.55, x + 0.55), (0.9, 1.2), (z - 0.013, z + 0.013)) for x in (-0.75, 0.75) for z in [-0.85 + 0.075 * i for i in range(12)]])
    box((-1.70, 1.70), (0.14, 0.985), (-1.2, F - 0.17), top, 0.020, (slits,))
    box((-1.62, 1.62), (0.16, 0.9), (-1.1, F - 0.25), dark, 0)
    for k in (-1, 1):
        for i in range(24):
            z = -1.12 + 0.088 * i
            box(tuple(sorted((k * 1.69, k * 1.78))), (0.18, 0.95), (z, z + 0.035), top, 0.006, seg=2)
    for x in (-1.4, 1.4):
        for z in (-0.85, 0.85):
            keep(raw_cyl((x, 0.06, z), 0.20, 0.12, "y"), dark, 0.012)
            keep(raw_cyl((x, 0.10, z), 0.215, 0.05, "y"), gold, 0.012)
    strip = raw_box((-1.02, 1.02), (0.46, 0.74), (F - 0.028, 2))
    slot = raw_box((X - 0.665, X + 0.665), (Y - 0.062, Y + 0.062), (0, 2))
    box((-1.8, 1.8), (0.12, 1.02), (F - 0.20, F), alu, 0.030, (strip, slot), seg=6)
    slot = raw_box((X - 0.665, X + 0.665), (Y - 0.062, Y + 0.062), (0, 2))
    box((-1.015, 1.015), (0.465, 0.735), (F - 0.06, F - 0.006), glass, 0.006, (slot,))
    text("4K", -0.845, 0.625, F - 0.006, 0.085, lit, SANS)
    text("HDR", -0.845, 0.525, F - 0.006, 0.030, lit, SANS, space=1.2)
    text("2160p", 0.845, 0.625, F - 0.006, 0.055, lit, SANS)
    text("24 Hz", 0.845, 0.535, F - 0.006, 0.030, lit, SANS)
    knob(-1.42, 0.60, F - 0.02, F + 0.035, 0.125, alu, 0.012)
    ring(-1.42, 0.60, F + 0.001, 0.142, 0.010, polish)
    knob(-1.42, 0.60, F + 0.03, F + 0.0365, 0.014, lamp, 0.002)
    for dx, dy, r in ((0, 0, 0.068), (0.155, 0, 0.042), (-0.155, 0, 0.042), (0, 0.155, 0.042), (0, -0.155, 0.042)):
        knob(1.42 + dx, 0.60 + dy, F - 0.02, F + 0.026, r, polish if not (dx or dy) else alu, 0.009)
        ring(1.42 + dx, 0.60 + dy, F + 0.001, r + 0.009, 0.005, dark)
    text("ULTRA HD", 0, 0.315, F, 0.062, ink, SANS, space=1.5)
    text("REFERENCE DISC PLAYER", 0, 0.225, F, 0.026, ink, SANS, space=1.6)

def drawer():
    plastic = stuff("lade", "#121213", 0.34, grain=0.08, scale=260)
    glass = stuff("glas2", "#040405", 0.03, coat=1)
    ink = stuff("druck2", "#d6d5d2", 0.4)
    z = F + SLIDE
    tray(X, Y - 0.005, z - 1.35, z - 0.04, 1.29, plastic)
    box((X - 0.660, X + 0.660), (Y - 0.057, Y + 0.057), (z - 0.05, z - 0.006), glass, 0.005)
