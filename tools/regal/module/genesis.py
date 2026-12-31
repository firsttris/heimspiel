from _sega import sega

BOUNDS, FACES = ((-0.6, 0.6), (-0.42, 0.42), (-0.14, 0.14)), 14000
PRINTS = [("label", "z", (0.0, 0.055), 0.76, 0.44, 0, {"color": "#ffffff"})]
parts = lambda: sega(0.52, 0.34, 0.082, (0.0, 0.055, 0.38, 0.22), bow=0.06, shoulder=0.03, ribs=7)
