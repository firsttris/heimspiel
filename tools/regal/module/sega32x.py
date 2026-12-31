from _sega import sega

BOUNDS, FACES = ((-0.62, 0.62), (-0.46, 0.46), (-0.16, 0.16)), 14000
PRINTS = [("label", "z", (0.0, 0.02), 0.72, 0.44, 0, {"color": "#ffffff"})]
parts = lambda: sega(0.53, 0.385, 0.080, (0.0, 0.02, 0.36, 0.22), bow=0.10, shoulder=0.03, ribs=6, lid=0.018)
