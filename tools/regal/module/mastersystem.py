from _sega import sega

BOUNDS, FACES = ((-0.62, 0.62), (-0.42, 0.42), (-0.14, 0.14)), 14000
PRINTS = [("label", "z", (0.0, 0.10), 0.88, 0.30, 0, {"color": "#ffffff"})]
parts = lambda: sega(0.54, 0.345, 0.078, (0.0, 0.10, 0.44, 0.15), grip=0.30, shoulder=0.025)
