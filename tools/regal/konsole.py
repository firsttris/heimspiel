"""Baut die Konsolen der Vitrine und was in den Schachteln steckt: regal/konsole-<name>.bin, regal/modul-<name>.bin und regal/controller-<name>.bin.

blender -b -P tools/regal/konsole.py -- <Ordner> <Name>|modul/<Name>|controller/<Name> [Raster] [Vorschau.png]

Jede Konsole steht in tools/regal/konsolen/<Name>.py, jedes Modul in tools/regal/module/<Name>.py, jeder Controller in tools/regal/controller/<Name>.py; ihr Gehäuse ist als Abstandsfunktion beschrieben: So sind alle
Kanten rund wie bei gegossenem Kunststoff und die Normalen genau. Eine Einheit sind 10 cm, x nach rechts, y nach oben,
z nach vorn. `parts` liefert je Teil Name, Funktion, Farbe, Rauheit und Narbung. Die Schatten in Fugen und Schächten
rechnet Cycles je Eckpunkt. Für Aufdrucke gibt es nur leere Felder (`PRINTS`), die sich an die Oberfläche schmiegen; was
darauf steht, malt erst das Gerät (src/regal/modelle.ts).
"""
import bpy, sys, os, json, gzip, struct, time, importlib.util, numpy as np, openvdb as vdb

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
args = sys.argv[sys.argv.index("--") + 1:]
OUT, WHAT = os.path.abspath(args[0]), args[1].split("/")[-1]
KIND = args[1].split("/")[0] if "/" in args[1] else "konsole"
FOLDER = {"konsole": "konsolen", "modul": "module", "controller": "controller"}[KIND]
sys.path.insert(0, os.path.join(sys.path[0], FOLDER))
STEP = float(args[2]) if len(args) > 2 else 0.005
SHOT = args[3] if len(args) > 3 else None
# Über den Pfad statt den Namen, denn „gc“ gehört Python selbst.
here = os.path.dirname(os.path.abspath(__file__))
source = importlib.util.spec_from_file_location("konsole_" + WHAT, os.path.join(here, FOLDER, WHAT + ".py"))
console = importlib.util.module_from_spec(source)
source.loader.exec_module(console)
PRINTS = getattr(console, "PRINTS", [])
# Der Raum, in dem gesucht wird, und wie viele Dreiecke ein Teil höchstens bekommt.
BOUNDS = getattr(console, "BOUNDS", ((-1.62, 1.62), (-0.08, 0.86), (-1.32, 1.32)))
FACES = getattr(console, "FACES", 36000)
# So lang darf eine Kante sein, ehe sie geteilt wird.
FAR = getattr(console, "FAR", 0.15)
# Fürs Foto zählt jede Kante, da wird kaum zusammengefasst.
if os.environ.get("NETZ"): FACES *= 10 * (0.003 / STEP) ** 2
# Klappe oder Schublade: `lid` ist der Raum, der mitgeht, `bay` der Schacht dahinter. Aus den Teilen in `split` wird beides
# herausgeschnitten, die in `whole` gehen ganz mit, die in `cut` bekommen nur den Schacht. `turn` klappt um die Querachse durch `pivot` (Grad), `slide` fährt nach vorn.
MOVE = getattr(console, "MOVE", None)

# Aufdrucke: Name, von wo (y oben, z vorn), Mitte, Breite, Höhe, Drehung in Vierteln, dazu Text und Farbe (nur Farbe: der Schriftzug vom Gerät)
def patch(solid, axis, at, w, h, turn, n=28):
    # Schickt aus jedem Punkt des Feldes einen Strahl auf das Gehäuse.
    m = max(4, round(n * h / w))
    u, v = (q.ravel() for q in np.meshgrid(np.linspace(0, 1, n + 1), np.linspace(0, 1, m + 1)))
    a, b = (u - 0.5) * w, (v - 0.5) * h
    if turn:                                           # Die Schrift liest sich hochkant, oben ist rechts.
        a, b = b, -a
    p = np.stack([at[0] + a, np.full_like(a, BOUNDS[1][1] + 0.1), at[1] - b] if axis == "y" else [at[0] + a, at[1] + b, np.full_like(a, BOUNDS[2][1] + 0.1)], -1)
    k = 1 if axis == "y" else 2
    for _ in range(90):
        p[:, k] -= 0.6 * solid(p.T)
    g = slope(solid, p, 0.002)
    g /= np.linalg.norm(g, axis=1, keepdims=True)
    i = np.arange((n + 1) * (m + 1)).reshape(m + 1, n + 1)
    q = np.stack([i[:-1, :-1], i[:-1, 1:], i[1:, 1:], i[1:, :-1]], -1).reshape(-1, 4)
    return p + g * 0.0016, g, np.stack([u, v], -1), np.concatenate([q[:, [0, 1, 2]], q[:, [0, 2, 3]]])

# ---------- Netz ----------
def mesh(f, h, fine=0 if os.environ.get("NETZ") else 0.08):
    """Rechnet nur Würfel nahe der Oberfläche genau aus."""
    B = 8
    lo = np.array([b[0] for b in BOUNDS], np.float32)
    n = [int(np.ceil((b[1] - b[0]) / (h * B))) for b in BOUNDS]
    I = np.stack(np.meshgrid(*[np.arange(k) for k in n], indexing="ij"), -1).reshape(-1, 3)
    mid = lo + (I * B + (B - 1) / 2) * h
    d = f(mid.T.astype(np.float32))
    near = np.abs(d) < h * B * 0.87 * 1.7
    grid = vdb.FloatGrid(h * 4)
    for i in I[(d <= 0) & ~near]:
        a = i * B
        grid.fill(tuple(int(v) for v in a), tuple(int(v) for v in a + B - 1), -h * 4)
    ofs = np.stack(np.meshgrid(*[np.arange(B)] * 3, indexing="ij"), -1).reshape(-1, 3)
    todo = I[near]
    for k in range(0, len(todo), 1500):
        part = todo[k:k + 1500]
        p = lo + (part[:, None] * B + ofs[None]) * h
        v = np.clip(f(p.reshape(-1, 3).T.astype(np.float32)), -h * 4, h * 4).reshape(-1, B, B, B).astype(np.float32)
        for a, q in zip(part, v):
            grid.copyFromArray(q, ijk=tuple(int(x) for x in a * B))
    v, t, q = grid.convertToPolygons(0.0, fine)
    v = v * h + lo
    tri = np.concatenate([t, q[:, [0, 1, 2]], q[:, [0, 2, 3]]]) if len(t) else np.concatenate([q[:, [0, 1, 2]], q[:, [0, 2, 3]]])
    return v.astype(np.float64), tri.astype(np.int64)
def slope(f, v, e):
    g = np.stack([f((v + e * np.eye(3)[k]).T) - f((v - e * np.eye(3)[k]).T) for k in range(3)], -1) / (2 * e)
    return g
def fit(f, v, h):
    """Schiebt die Ecken genau auf die Oberfläche."""
    for _ in range(3):
        g = slope(f, v, h * 0.1)
        s = f(v.T) / np.maximum((g * g).sum(1), 0.25)
        v = v - np.clip(s, -h, h)[:, None] * g
    return v

def thin(v, t, ratio):
    """Fasst zusammen, was in einer Ebene liegt."""
    me = bpy.data.meshes.new("t")
    me.from_pydata(v, [], t.tolist())
    o = bpy.data.objects.new("t", me)
    bpy.context.scene.collection.objects.link(o)
    m = o.modifiers.new("d", "DECIMATE")
    m.ratio = ratio
    e = o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh()
    e.calc_loop_triangles()
    a, b = np.empty(len(e.vertices) * 3, np.float32), np.empty(len(e.loop_triangles) * 3, np.int32)
    e.vertices.foreach_get("co", a)
    e.loop_triangles.foreach_get("vertices", b)
    bpy.data.objects.remove(o)
    return a.reshape(-1, 3).astype(np.float64), b.reshape(-1, 3).astype(np.int64)

def crisp(f, v, t, n):
    """Große flache Dreiecke reichen bis an runde Kanten; ohne das hier zöge sich deren Glanz als Streifen über die Fläche."""
    p = v[t]
    long = np.max([np.linalg.norm(p[:, k] - p[:, k - 1], axis=1) for k in range(3)], axis=0) > 0.06
    i = np.flatnonzero(long)
    if not len(i):
        return v, t, n
    p = p[i]
    face = np.cross(p[:, 1] - p[:, 0], p[:, 2] - p[:, 0])
    face /= np.linalg.norm(face, axis=1, keepdims=True)
    face *= np.sign(np.einsum("ij,ikj->i", face, n[t[i]]))[:, None]
    inside = (p + 0.12 * (p.mean(1, keepdims=True) - p)).reshape(-1, 3)
    m = slope(f, inside, STEP * 0.35)
    m = (m / np.maximum(np.linalg.norm(m, axis=1, keepdims=True), 1e-9)).reshape(-1, 3, 3)
    flat = np.einsum("ij,ikj->ik", face, m) > 0.9998
    off = np.einsum("ikj,ikj->ik", m, n[t[i]]) < 0.9994
    a, k = np.nonzero(flat & off)
    if not len(a):
        return v, t, n
    old, new = t[i[a], k], m[a, k]
    _, first, back = np.unique(np.concatenate([old[:, None], np.round(new * 60)], 1), axis=0, return_index=True, return_inverse=True)
    t = t.copy()
    t[i[a], k] = len(v) + back.ravel()
    return np.concatenate([v, v[old[first]]]), t, np.concatenate([n, new[first]])

def split(v, t, n, others, far=0.15, close=0.02):
    """Teilt lange Kanten. Der Schatten steht nur in den Ecken und liefe sonst über die ganze Fläche.

    Besonders fein, wo eine Fläche hinter einem anderen Teil verschwindet."""
    for _ in range(9):
        e = np.sort(np.stack([t, np.roll(t, -1, 1)], -1), -1)
        size = np.linalg.norm(v[e[..., 0]] - v[e[..., 1]], axis=-1)
        under = lambda p: np.min([f(p.T) for f in others], axis=0) < 0
        hidden = under(v)
        one, two = hidden[e[..., 0]], hidden[e[..., 1]]
        # Auch zwischen zwei Knöpfen: Beide Enden sind verdeckt, die Mitte liegt frei.
        bridge = one & two & (size > close)
        bridge[bridge] = ~under(v[e[bridge]].mean(1))
        long = (size > far) | ((size > close) & (one != two)) | bridge
        if not long.any():
            break
        pair, back = np.unique(e[long], axis=0, return_inverse=True)
        mid = np.full(t.shape, -1)
        mid[long] = len(v) + back.ravel()
        a = n[pair].sum(1)
        v = np.concatenate([v, v[pair].mean(1)])
        n = np.concatenate([n, a / np.linalg.norm(a, axis=1, keepdims=True)])
        out = [t[~long.any(1)]]
        for k in range(3):                             # Jede Ecke einmal nach vorn drehen, dann reichen drei Fälle.
            a, b, c = np.roll(t, -k, 1).T
            x, y, z = np.roll(mid, -k, 1).T
            one = (x >= 0) & (y < 0) & (z < 0)
            two = (x >= 0) & (y >= 0) & (z < 0)
            for m, corners in ((one, ((a, x, c), (x, b, c))), (two, ((x, b, y), (a, x, y), (a, y, c)))):
                out += [np.stack([q[m] for q in tri], -1) for tri in corners]
        m = long.all(1)
        (a, b, c), (x, y, z) = t[m].T, mid[m].T
        out += [np.stack(tri, -1) for tri in ((a, x, z), (x, b, y), (z, y, c), (x, y, z))]
        t = np.concatenate(out)
    return v, t, n

def measured(f, v, t, n):
    """Geteilte Kanten haben nur gemittelte Richtungen; neben Vertiefungen gäbe das Lichtzacken. Wo die Fläche ringsum glatt ist, gilt die Richtung der Form."""
    a, b, c = (v[t[:, k]] for k in range(3))
    face = np.cross(b - a, c - a)
    around = np.stack([sum(np.bincount(t[:, k], face[:, j], len(v)) for k in range(3)) for j in range(3)], -1)
    around /= np.maximum(np.linalg.norm(around, axis=1, keepdims=True), 1e-12)
    real = slope(f, v, STEP * 0.35)
    real /= np.maximum(np.linalg.norm(real, axis=1, keepdims=True), 1e-9)
    smooth = np.einsum("ij,ij->i", around, real) > 0.985
    return np.where(smooth[:, None], real, n)

t0 = time.time()
def swung(p):
    """Punkte (n, 3) der Klappe, ganz geöffnet."""
    at = np.array(MOVE.get("pivot", (0, 0, 0)), float)
    y, z = (p - at)[:, 1], (p - at)[:, 2]
    a = np.radians(MOVE.get("turn", 0))
    return np.stack([p[:, 0], at[1] + y * np.cos(a) - z * np.sin(a), at[2] + y * np.sin(a) + z * np.cos(a) + MOVE.get("slide", 0)], -1)
def apart(parts):
    """Teilt das Gehäuse in das, was steht, und das, was sich öffnet; das Bewegliche steht am Ende."""
    lid, bay = MOVE["lid"], MOVE["bay"]
    stay, go = [], []
    for name, f, *look in parts:
        if name in MOVE.get("whole", ()):
            go.append((name, f, *look))
        elif name in MOVE.get("split", ()) or name in MOVE.get("cut", ()):
            stay.append((name, lambda p, f=f: cut(f(p), bay(p), 0.004), *look))
        else:
            stay.append((name, f, *look))
        if name in MOVE.get("split", ()):
            go.append((name + "-klappe", lambda p, f=f: both(f(p), lid(p), 0.004), *look))
    return stay + go, len(stay)
parts = console.parts()
STAY = len(parts)
if MOVE:
    from formen import both, cut
    parts, STAY = apart(parts)
P, N, C, S, T_, G = [], [], [], [], [], []
count = 0
def srgb(c):
    return [int(c[i:i + 2], 16) for i in (1, 3, 5)]
for i, (name, f, color, rough, grain) in enumerate(parts):
    v, t = mesh(f, STEP)
    v = fit(f, v, STEP)
    v, t = thin(v, t, max(0.2, min(1, FACES / len(t))))
    v = fit(f, v, STEP * 0.3)
    n = slope(f, v, STEP * 0.35)
    n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)
    a, b, c = (v[t[:, k]] for k in range(3))
    face = np.cross(b - a, c - a)
    keep = np.linalg.norm(face, axis=1) > 1e-10
    t, face = t[keep], face[keep]
    if (np.einsum("ij,ij->i", face, n[t[:, 0]]) < 0).mean() > 0.5:
        t = t[:, ::-1]
    v, t, n = split(*crisp(f, v, t, n), [g for _, g, *_ in parts if g is not f], FAR)
    n = measured(f, v, t, n)
    G.append(np.full(len(v), i >= STAY))
    P.append(v); N.append(n); T_.append(t + count)
    C.append(np.tile(srgb(color), (len(v), 1))); S.append(np.tile([round(rough * 255), grain * 255], (len(v), 1)))
    count += len(v)
    print("TEIL", name, len(v), len(t), round(time.time() - t0, 1), flush=True)
P, N, C, S, T_, G = (np.concatenate(x) for x in (P, N, C, S, T_, G))

# Für konsolenfoto.py reicht das Netz, dafür in voller Genauigkeit und ohne den Halter. Dessen Punkte zählen weiter zur Größe.
if os.environ.get("NETZ"):
    np.savez(os.environ["NETZ"], P=P, N=N, C=C, S=S, T=T_[T_[:, 0] < len(P) - len(v)] if parts[-1][0] == "holder" else T_, G=G)
    print("NETZ", len(P), len(T_), flush=True)
    os._exit(0)

# ---------- Schatten in den Fugen ----------
bpy.ops.wm.read_factory_settings(use_empty=True)
s = bpy.context.scene
s.render.engine = "CYCLES"
s.cycles.device = "CPU"
s.render.threads_mode = "FIXED"
s.render.threads = 3
s.cycles.samples = 48
w = bpy.data.worlds.new("w")
s.world = w
w.light_settings.distance = 0.7
mat = bpy.data.materials.new("m")
mat.use_nodes = True
def shade(P, N, T_):
    me = bpy.data.meshes.new(WHAT)
    me.from_pydata(np.stack([P[:, 0], -P[:, 2], P[:, 1]], -1), [], T_.tolist())
    o = bpy.data.objects.new(WHAT, me)
    s.collection.objects.link(o)
    me.materials.append(mat)
    me.shade_smooth()
    me.normals_split_custom_set_from_vertices(np.stack([N[:, 0], -N[:, 2], N[:, 1]], -1))
    layer = me.color_attributes.new("ao", "FLOAT_COLOR", "POINT")
    me.color_attributes.active_color = layer
    bpy.ops.object.select_all(action="DESELECT")
    o.select_set(True)
    bpy.context.view_layer.objects.active = o
    bpy.ops.object.bake(type="AO", target="VERTEX_COLORS")
    ao = np.empty(len(P) * 4, np.float32)
    me.color_attributes["ao"].data.foreach_get("color", ao)
    return np.clip(ao.reshape(-1, 4)[:, 0], 0, 1), o
ao, o = shade(P, N, T_)
# Der Halter bleibt zurück, wenn das Gerät vom Brett nach vorn kommt: Das wird also ohne ihn gerechnet.
HOLDER = parts[-1][0] == "holder"
if HOLDER:
    first = len(P) - len(v)
    body = T_[T_[:, 0] < first]
    bpy.data.objects.remove(o)
    alone, o = shade(P[:first], N[:first], body)
    ao[:first] = alone
if MOVE:
    # Was erst offen zu sehen ist, bekommt auch den Schatten von dort.
    bpy.data.objects.remove(o)
    at = P.copy()
    at[G] = swung(P[G])
    n = N.copy()
    n[G] = swung(P[G] + N[G]) - at[G]
    wide, o = shade(at, n, T_)
    inner = np.where(G, N[:, 1] < 0.5 if MOVE.get("turn") else False, MOVE["bay"](P.T) < 0.03)
    ao = np.where((ao < 0.05) | inner, np.maximum(ao, wide), ao)
print("AO", ao.min(), ao.mean(), round(time.time() - t0, 1), flush=True)

# Neben einer Fuge liegen oft lange flache Dreiecke; ohne das hier zöge sich der Schatten der Fuge als Zacke hinein.
E_ = np.concatenate([T_[:, [0, 1]], T_[:, [1, 2]], T_[:, [2, 0]]])
E_ = np.concatenate([E_, E_[:, ::-1]])
E_ = E_[(np.linalg.norm(P[E_[:, 0]] - P[E_[:, 1]], axis=1) > 0.022) & (np.einsum("ij,ij->i", N[E_[:, 0]], N[E_[:, 1]]) > 0.99) & (ao[E_[:, 0]] > 0.3)]
open_ = ao.copy()
np.maximum.at(open_, E_[:, 0], 0.97 * ao[E_[:, 1]])
ao = open_
# Was nie Licht sieht, liegt im Inneren und fällt weg.
T_ = T_[(ao[T_] > 0).any(1)]
used = np.unique(T_)
index = np.full(len(P), -1)
index[used] = np.arange(len(used))
T_ = index[T_]
P, N, C, S, ao, G = (x[used] for x in (P, N, C, S, ao, G))
T_ = T_[np.argsort(G[T_[:, 0]], kind="stable")]
held = {"holder": int((used[T_[:, 0]] >= first).sum())} if HOLDER else {}
os.makedirs(OUT, exist_ok=True)
half = float(np.abs(P).max())
size = [float(P[:, k].max() - P[:, k].min()) for k in range(3)]
solid = lambda p: np.min([f(p) for _, f, *_ in parts], axis=0)
prints, blobs = [], []
for name, axis, at, pw, ph, turn, *ink in PRINTS:
    p, n, uv, t = patch(solid, axis, at, pw, ph, turn)
    moves = {"moves": True} if MOVE and MOVE["lid"](p.mean(0)[:, None])[0] < 0.01 else {}
    blobs.append(np.concatenate([p, n, uv], 1).astype("<f4").tobytes() + t.astype("<u4").tobytes())
    prints.append({"name": name, "points": len(p), "faces": len(t), "ratio": pw / ph, **moves, **(ink[0] if ink else {})})
move = {"move": {"faces": int(G[T_[:, 0]].sum()), "pivot": MOVE.get("pivot", (0, 0, 0)), "turn": np.radians(MOVE.get("turn", 0)), "slide": MOVE.get("slide", 0)}} if MOVE else {}
head = json.dumps({"points": len(P), "faces": len(T_), "half": half, "size": size, "prints": prints, **held, **move}).encode()
head += b" " * (-len(head) % 4)
raw = [struct.pack("<I", len(head)), head,
       np.concatenate([np.round(P / half * 32767), np.zeros((len(P), 1))], 1).astype("<i2").tobytes(),
       np.concatenate([np.round(N * 127), np.zeros((len(P), 1))], 1).astype("i1").tobytes(),
       np.concatenate([C, np.round(ao[:, None] * 255)], 1).astype("u1").tobytes(),
       np.concatenate([S, np.zeros((len(P), 2))], 1).astype("u1").tobytes(),
       T_.astype("<u4").tobytes(), *blobs]
# Gepackt; das Regal packt es selbst aus.
with open(os.path.join(OUT, f"{KIND}-{WHAT}.bin"), "wb") as out:
    out.write(gzip.compress(b"".join(raw), 9, mtime=0))
print("FERTIG", WHAT, len(P), len(T_), [round(x, 2) for x in size], round(time.time() - t0, 1), flush=True)

if SHOT:
    from mathutils import Vector
    me = bpy.data.meshes.new("fertig")
    me.from_pydata(np.stack([P[:, 0], -P[:, 2], P[:, 1]], -1), [], T_.tolist())
    me.shade_smooth()
    me.normals_split_custom_set_from_vertices(np.stack([N[:, 0], -N[:, 2], N[:, 1]], -1))
    me.materials.append(mat)
    o.data = me
    col = me.color_attributes.new("farbe", "FLOAT_COLOR", "POINT")
    lin = np.where(C / 255 <= 0.04045, C / 255 / 12.92, ((C / 255 + 0.055) / 1.055) ** 2.4)
    col.data.foreach_set("color", np.concatenate([lin, np.ones((len(P), 1))], 1).astype(np.float32).ravel())
    r = me.color_attributes.new("rau", "FLOAT_COLOR", "POINT")
    r.data.foreach_set("color", np.repeat(S[:, :1] / 255, 4, 1).astype(np.float32).ravel())
    t = mat.node_tree
    b = next(n for n in t.nodes if n.type == "BSDF_PRINCIPLED")
    for a, k in (("farbe", "Base Color"), ("rau", "Roughness")):
        n = t.nodes.new("ShaderNodeVertexColor"); n.layer_name = a
        t.links.new(n.outputs[0], b.inputs[k])
    w.use_nodes = True
    bg = next((n for n in w.node_tree.nodes if n.type == "BACKGROUND"), None)
    if bg: bg.inputs[0].default_value = (0.8, 0.85, 1, 1); bg.inputs[1].default_value = 0.3
    for at, size_, e in (((-3, -3, 5), 2.5, 130), ((3.5, 1, 4), 1.2, 90)):
        l = bpy.data.lights.new("l", "AREA"); l.size = size_; l.energy = e
        lo = bpy.data.objects.new("l", l); lo.location = at
        lo.rotation_euler = (-Vector(at)).to_track_quat("-Z", "Y").to_euler(); s.collection.objects.link(lo)
    cam = bpy.data.cameras.new("c"); co = bpy.data.objects.new("c", cam); s.collection.objects.link(co); s.camera = co
    cam.angle = 0.42
    s.render.resolution_x, s.render.resolution_y = 1100, 760
    s.cycles.samples, s.cycles.use_denoising = 40, True
    s.view_settings.view_transform = "Standard"
    # Aufdrucke nur andeuten: Hier geht es um ihren Platz.
    for (name, *_, ink), b in ((x, y) for x, y in zip(PRINTS, blobs) if len(x) > 6):
        n = prints[[x["name"] for x in prints].index(name)]
        v = np.frombuffer(b, "<f4", n["points"] * 8).reshape(-1, 8)
        m = bpy.data.meshes.new(name)
        m.from_pydata(np.stack([v[:, 0], -v[:, 2], v[:, 1]], -1), [], np.frombuffer(b, "<u4", offset=n["points"] * 32).reshape(-1, 3).tolist())
        k = bpy.data.materials.new(name)
        k.use_nodes = True
        rgb = [((x / 255 + 0.055) / 1.055) ** 2.4 for x in srgb(ink["color"])]
        next(x for x in k.node_tree.nodes if x.type == "BSDF_PRINCIPLED").inputs["Base Color"].default_value = (*rgb, 1)
        m.materials.append(k)
        s.collection.objects.link(bpy.data.objects.new(name, m))
    far = 0.12 + half / 1.75
    for k, at in (("a", (-3.4 * far, -6.6 * far, 5.0 * far)), ("b", (1.2 * far, -8 * far, 2.2 * far))):
        co.location = at
        if MOVE and k == "b":
            q = P.copy()
            q[G] = swung(P[G])
            m = N.copy()
            m[G] = swung(P[G] + N[G]) - q[G]
            me.vertices.foreach_set("co", np.stack([q[:, 0], -q[:, 2], q[:, 1]], -1).astype(np.float32).ravel())
            me.normals_split_custom_set_from_vertices(np.stack([m[:, 0], -m[:, 2], m[:, 1]], -1))
            co.location = at = (2.2 * far, -7 * far, 5.2 * far)
        co.rotation_euler = (Vector((0, 0, size[1] / 2 if KIND != "modul" else 0)) - Vector(at)).to_track_quat("-Z", "Y").to_euler()
        s.render.filepath = SHOT.replace(".png", f"-{k}.png")
        bpy.ops.render.render(write_still=True)
