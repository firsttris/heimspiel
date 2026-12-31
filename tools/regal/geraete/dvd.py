"""Ein silberner DVD-Player um 2002: gebürstete Front, Lade über dem Display, Drehknopf rechts."""
SIZE, SLIDE = (3.6, 0.86, 2.3), 1.22
F = 1.15                                               # Vorderkante
X, Y = 0.0, 0.60                                       # Mitte der Lade, Oberkante ihrer Platte

def body():
    alu = stuff("alu", "#c9c6bf", 0.30, 1, brushed="x")
    top = stuff("blech", "#a9a8a4", 0.42, 0.9, grain=0.16, scale=160)
    chrome = stuff("chrom", "#dddbd6", 0.12, 1)
    dark = stuff("schacht", "#0c0c0d", 0.6)
    glass = stuff("glas", "#050507", 0.05, coat=1)
    ink = stuff("druck", "#141417", 0.6)
    rubber = stuff("gummi", "#121213", 0.8)
    lit = stuff("anzeige", "#7be3ff", 0.4, glow=5)
    dim = stuff("anzeige-dunkel", "#12262c", 0.4)
    red = stuff("lampe", "#ff3a22", 0.3, glow=4)
    # Haube mit Schlitzen, dahinter dunkel
    slits = [raw_box((x - 0.018, x + 0.018), (0.7, 1), (-0.75, -0.25)) for x in [-1.2 + 0.075 * i for i in range(33)]]
    joined = join(slits)
    box((-1.785, 1.785), (0.10, 0.84), (-1.15, F - 0.10), top, 0.018, (joined,))
    box((-1.7, 1.7), (0.12, 0.76), (-1.05, F - 0.2), dark, 0)
    for x in (-1.45, 1.45):
        for z in (-0.8, 0.8):
            keep(raw_cyl((x, 0.05, z), 0.16, 0.11, "y"), rubber, 0.01)
            keep(raw_cyl((x, 0.085, z), 0.175, 0.03, "y"), chrome, 0.006)
    # Front mit Öffnungen für Lade und Display
    slot = raw_box((X - 0.665, X + 0.665), (Y - 0.075, Y + 0.075), (0, 2))
    screen = raw_box((X - 0.665, X + 0.665), (0.225, 0.445), (F - 0.012, 2))
    box((-1.8, 1.8), (0.09, 0.86), (F - 0.13, F), alu, 0.012, (slot, screen))
    box((X - 0.66, X + 0.66), (0.23, 0.44), (F - 0.05, F - 0.006), glass, 0.003)
    text("DVD", X - 0.56, 0.38, F - 0.006, 0.035, lit, align="LEFT")
    text("0:00:00", X + 0.12, 0.325, F - 0.006, 0.105, lit, MONO, space=1.05)
    text("TITLE", X - 0.40, 0.38, F - 0.006, 0.022, dim)
    text("CHAPTER", X - 0.40, 0.29, F - 0.006, 0.022, dim)
    for i in range(12):
        box((X - 0.60 + 0.03 * i, X - 0.58 + 0.03 * i), (0.255, 0.262), (F - 0.007, F - 0.0045), lit if i < 4 else dim, 0)
    # Netzschalter, Knöpfe und Suchrad
    knob(-1.52, 0.36, F - 0.02, F + 0.045, 0.105, chrome, 0.014)
    ring(-1.52, 0.36, F + 0.001, 0.125, 0.008, dark)
    knob(-1.52, 0.55, F - 0.02, F + 0.004, 0.013, red, 0.002)
    text("ON / STANDBY", -1.52, 0.20, F, 0.027, ink)
    text("STEREOPHONIC", -1.18, 0.74, F, 0.028, ink, space=1.3)
    for i, name in enumerate(("OPEN/CLOSE", "PLAY", "STILL/PAUSE", "STOP")):
        x = 0.84 + 0.155 * i
        knob(x, 0.60, F - 0.02, F + 0.032, 0.052, chrome, 0.010)
        ring(x, 0.60, F + 0.001, 0.063, 0.005, dark)
        text(name, x, 0.70, F, 0.020, ink)
    for i in range(3):
        x = 0.86 + 0.18 * i
        box((x - 0.065, x + 0.065), (0.335, 0.375), (F - 0.02, F + 0.022), chrome, 0.008)
        text(("|<<", ">>|", "MENU")[i], x, 0.285, F, 0.024, ink)
    knob(1.58, 0.44, F - 0.02, F + 0.05, 0.145, alu, 0.016)
    ring(1.58, 0.44, F + 0.001, 0.165, 0.009, dark)
    knob(1.58, 0.44, F, F + 0.062, 0.062, chrome, 0.012)
    text("DVD VIDEO  /  CD PLAYER", -0.98, 0.155, F, 0.032, ink, align="LEFT")
    text("COMPONENT VIDEO   ·   24 BIT / 96 kHz", 0.80, 0.155, F, 0.026, ink, align="LEFT")

def drawer():
    plastic = stuff("lade", "#1b1b1d", 0.38, grain=0.10, scale=260)
    alu = stuff("alu2", "#c9c6bf", 0.28, 1, brushed="x")
    ink = stuff("druck2", "#3a3a3f", 0.5)
    z = F + SLIDE
    tray(X, Y - 0.005, z - 1.35, z - 0.04, 1.29, plastic)
    box((X - 0.657, X + 0.657), (Y - 0.068, Y + 0.068), (z - 0.05, z + 0.004), alu, 0.010)
    text("DVD", X, Y, z + 0.004, 0.045, ink, slant=0.2)
