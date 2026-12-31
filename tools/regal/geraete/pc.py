"""Ein Rechner im Midi-Tower: Front aus gebürstetem Aluminium zwischen schwarzen Wangen, oben ein Laufwerk, unten der Lüfter hinter Lochblech."""
SIZE, SLIDE, SMALL = (1.9, 2.55, 2.2), 1.2, 0.95
F, FRONT, LIGHT, BACK = 1.1, 110, 0.3, 90
X, Y = 0.0, 2.10

def body():
    steel = stuff("lack", "#0d0d0f", 0.40, 0.0, grain=0.14, scale=150, spec=0.25)
    alu = stuff("alu", "#b4b4b6", 0.30, 1, brushed="y")
    black = stuff("wange", "#0c0c0e", 0.16, coat=1)
    drive = stuff("laufwerk", "#161618", 0.36, grain=0.14, scale=230)
    dark = stuff("schacht", "#050506", 0.8)
    chrome = stuff("chrom", "#d5d5d8", 0.12, 1)
    ink = stuff("druck", "#8c8e95", 0.5)
    glow = stuff("ring", "#4a9bff", 0.3, glow=9)
    blade = stuff("schaufel", "#26272b", 0.35)
    halo = stuff("luefterlicht", "#2f7dff", 0.4, glow=3.5)
    rubber = stuff("gummi", "#0b0b0c", 0.8)
    usb = stuff("usb", "#2a62c8", 0.5)
    holes = join([raw_box((x - 0.62, x + 0.62), (2.4, 2.7), (z - 0.016, z + 0.016)) for x in (0,) for z in [-0.75 + 0.085 * i for i in range(13)]])
    box((-0.94, 0.94), (0.10, 2.52), (-1.1, F - 0.14), steel, 0.030, (holes,))
    box((-0.86, 0.86), (0.14, 2.40), (-1.0, F - 0.25), dark, 0)
    for x in (-0.72, 0.72):
        for z in (-0.8, 0.75):
            keep(raw_cyl((x, 0.05, z), 0.13, 0.11, "y"), rubber, 0.012)
            keep(raw_cyl((x, 0.09, z), 0.14, 0.03, "y"), chrome, 0.006)
    # Front: schwarze Wangen, dazwischen Aluminium mit Ausschnitten
    for k in (-1, 1):
        box(tuple(sorted((k * 0.775, k * 0.95))), (0.10, 2.53), (F - 0.17, F - 0.012), black, 0.030, seg=6)
    bay = raw_box((-0.70, 0.70), (Y - 0.155, Y + 0.155), (0, 2))
    grille = raw_box((-0.62, 0.62), (0.26, 1.50), (0, 2))
    box((-0.772, 0.772), (0.10, 2.53), (F - 0.17, F), alu, 0.014, (bay, grille))
    # Laufwerk
    slot = raw_box((X - 0.665, X + 0.665), (Y - 0.045, Y + 0.080), (0, 2))
    box((-0.695, 0.695), (Y - 0.150, Y + 0.150), (F - 0.12, F - 0.010), drive, 0.008, (slot,))
    box((0.44, 0.60), (Y - 0.118, Y - 0.078), (F - 0.03, F + 0.004), drive, 0.006)
    knob(0.33, Y - 0.098, F - 0.02, F - 0.007, 0.010, glow, 0.002)
    text("DVD / BD-ROM", -0.42, Y - 0.098, F - 0.010, 0.028, ink, SANS)
    # Schalter und Anschlüsse
    knob(0.0, 1.745, F - 0.02, F + 0.014, 0.085, chrome, 0.012)
    ring(0.0, 1.745, F + 0.002, 0.103, 0.009, glow)
    for x in (-0.46, -0.27):
        hole = raw_box((x - 0.062, x + 0.062), (1.722, 1.768), (F - 0.05, 2))
        box((x - 0.074, x + 0.074), (1.71, 1.78), (F - 0.04, F + 0.003), chrome, 0.004, (hole,))
        box((x - 0.062, x + 0.062), (1.722, 1.768), (F - 0.002, F + 0.0008), dark, 0)
        box((x - 0.052, x + 0.052), (1.746, 1.761), (F - 0.002, F + 0.002), usb, 0)
    for x in (0.29, 0.45):
        ring(x, 1.745, F + 0.001, 0.028, 0.008, chrome)
        knob(x, 1.745, F - 0.03, F + 0.0012, 0.022, dark, 0)
    # Lüfter hinter Lochblech
    for y in (0.58, 1.18):
        ring(0, y, F - 0.20, 0.29, 0.022, halo)
        knob(0, y, F - 0.26, F - 0.19, 0.085, blade, 0.01)
        for i in range(9):
            a = 2 * math.pi * i / 9
            o = raw_box((0.06, 0.27), (-0.055, 0.055), (-0.006, 0.006))
            o.rotation_euler = (0.5, 0, 0)
            bpy_apply(o)
            o.rotation_euler = (0, -a, 0)
            o.location = V(0, y, F - 0.225)
            bpy_apply(o)
            keep(o, blade)
    sheet = raw_box((-0.63, 0.63), (0.25, 1.51), (F - 0.036, F - 0.016))
    step = 0.056
    dots = join([raw_cyl((c * step + (r % 2) * step / 2 - 0.56, 0.325 + r * step * 0.866, F - 0.026), 0.0215, 0.1, "z", 6) for r in range(24) for c in range(21) if c * step + (r % 2) * step / 2 - 0.56 < 0.59])
    keep(sheet, drive, 0, cuts=((dots, 0),))

def drawer():
    plastic = stuff("lade", "#131315", 0.36, grain=0.08, scale=260)
    drive = stuff("laufwerk2", "#161618", 0.36, grain=0.14, scale=230)
    ink = stuff("druck2", "#8c8e95", 0.5)
    z = F + SLIDE
    tray(X, Y - 0.005, z - 1.35, z - 0.04, 1.29, plastic)
    box((X - 0.660, X + 0.660), (Y - 0.040, Y + 0.075), (z - 0.05, z - 0.008), drive, 0.007)
    text("COMPACT DISC  ·  DVD  ·  BLU-RAY", X, Y + 0.018, z - 0.008, 0.026, ink, SANS, space=1.2)
