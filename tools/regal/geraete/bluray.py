"""Ein flacher schwarzer Blu-ray-Player: Klavierlack oben, die ganze Front aus dunklem Glas."""
SIZE, SLIDE = (3.6, 0.56, 2.1), 1.22
F, FRONT, LIGHT, BACK = 1.05, 34, 0.35, 60
X, Y = -0.62, 0.375

def body():
    top = stuff("blech", "#08080a", 0.27, 0.0, grain=0.06, scale=240)
    glass = stuff("glas", "#040405", 0.035, coat=1)
    base = stuff("sockel", "#1a1a1c", 0.30, 0.9, brushed="x")
    edge = stuff("kante", "#8d8f95", 0.16, 1)
    dark = stuff("schacht", "#060607", 0.7)
    ink = stuff("druck", "#b9bbc2", 0.4)
    faint = stuff("druck-leise", "#6d7078", 0.4)
    lit = stuff("anzeige", "#d8f1ff", 0.4, glow=6)
    blue = stuff("blau", "#2f7dff", 0.3, glow=9)
    rubber = stuff("gummi", "#0b0b0c", 0.8)
    dots = join([raw_cyl((x, 0.55, z), 0.013, 0.3, "y", 16) for x in [0.55 + 0.05 * i for i in range(20)] for z in (-0.72, -0.67, -0.62, -0.57, -0.52)])
    box((-1.78, 1.78), (0.09, 0.535), (-1.05, F - 0.08), top, 0.022, (dots,))
    box((-1.70, 1.70), (0.11, 0.47), (-1.0, F - 0.2), dark, 0)
    box((-1.79, 1.79), (0.525, 0.548), (F - 0.16, F - 0.02), glass, 0.010)
    slot = raw_box((X - 0.665, X + 0.665), (Y - 0.062, Y + 0.062), (0, 2))
    box((-1.8, 1.8), (0.215, 0.54), (F - 0.08, F), glass, 0.010, (slot,))
    box((-1.8, 1.8), (0.196, 0.212), (F - 0.07, F + 0.002), edge, 0.004)
    box((-1.8, 1.8), (0.075, 0.193), (F - 0.08, F - 0.006), base, 0.008)
    for x in (-1.5, 1.5):
        for z in (-0.8, 0.75):
            keep(raw_cyl((x, 0.04, z), 0.13, 0.08, "y"), rubber, 0.01)
    text("Blu-ray", -1.555, 0.375, F, 0.085, ink, SANS, slant=0.22)
    text("DISC PLAYER", -1.555, 0.285, F, 0.024, faint, SANS, space=1.35)
    text("0:00:00", 0.72, 0.375, F - 0.001, 0.105, lit, MONO, space=1.08)
    box((0.42, 0.428), (0.33, 0.42), (F - 0.002, F + 0.0004), lit, 0)
    text("BD", 0.335, 0.40, F, 0.030, lit, SANS)
    text("1080p", 0.335, 0.35, F, 0.024, lit, SANS)
    for i, x in enumerate((1.22, 1.37, 1.52)):
        ring(x, 0.375, F + 0.0005, 0.042, 0.0022, faint)
        [lambda x: box((x - 0.012, x + 0.012), (0.363, 0.387), (F - 0.002, F + 0.0008), ink, 0),
         lambda x: text(">", x + 0.002, 0.377, F, 0.036, ink, SANS),
         lambda x: (text("^", x, 0.366, F, 0.036, ink, SANS), box((x - 0.013, x + 0.013), (0.357, 0.361), (F - 0.002, F + 0.0008), ink, 0))][i](x)
    knob(1.69, 0.375, F - 0.01, F + 0.003, 0.020, blue, 0.002)
    ring(1.69, 0.375, F + 0.002, 0.032, 0.004, edge)
    text("FULL HD  1080p        HDMI        USB", 1.30, 0.135, F - 0.006, 0.022, faint, SANS, space=1.1)

def drawer():
    plastic = stuff("lade", "#0f0f10", 0.32, grain=0.08, scale=260)
    glass = stuff("glas2", "#040405", 0.035, coat=1)
    ink = stuff("druck2", "#9a9ca4", 0.4)
    z = F + SLIDE
    tray(X, Y - 0.005, z - 1.35, z - 0.04, 1.29, plastic)
    box((X - 0.660, X + 0.660), (Y - 0.057, Y + 0.057), (z - 0.05, z), glass, 0.006)
