from _hybrid import hybrid, spots

BOUNDS, FACES = ((-1.45, 1.45), (-0.05, 1.35), (-0.5, 0.4)), 14000
PRINTS = spots(1.36, 1.16, 0.07)
parts = lambda: hybrid(1.36, 1.16, 0.07, "#1d1e21", "#1d1e21", "#1d1e21", ("#19a9d8", "#f0543a"))
