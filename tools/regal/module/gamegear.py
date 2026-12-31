from _sega import sega

# Größer als in echt, damit man es vom Sofa aus erkennt.
BOUNDS, FACES = ((-0.6, 0.6), (-0.55, 0.55), (-0.14, 0.14)), 14000
PRINTS = [("label", "z", (0.0, 0.09), 0.78, 0.54, 0, {"color": "#ffffff"})]
parts = lambda: sega(0.50, 0.455, 0.070, (0.0, 0.09, 0.39, 0.27), bow=0.035, grip=0.24)
