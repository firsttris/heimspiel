from _hybrid import hybrid, spots

BOUNDS, FACES = ((-1.3, 1.3), (-0.05, 1.2), (-0.5, 0.4)), 14000
PRINTS = spots(1.195, 1.02, 0.07)
parts = lambda: hybrid(1.195, 1.02, 0.07, "#0ab0dc", "#f2453d", "#2a2b2f")
