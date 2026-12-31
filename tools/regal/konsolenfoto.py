"""Rechnet eine Konsole der Vitrine durch wie ein Foto, so wie sie beim Einlegen steht.

NETZ=<Datei>.npz blender -b -P tools/regal/konsole.py -- /dev/null n64 0.002
blender -b -P tools/regal/konsolenfoto.py -- <Ordner> n64 <Datei>.npz [lange Seite des Bildes] [Strahlen]

Die Form bleibt die aus regal/konsole-<name>.bin, hier wird sie nur feiner gerechnet. Ergebnis: foto-<name>.webp und
foto-<name>.json mit der Abbildung vom Gerät ins Bild; das Regal wirft es darauf (src/regal/geraet.ts).
"""
import bpy, sys, os, json, numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
args = sys.argv[sys.argv.index("--") + 1:]
OUT, WHAT, NET = os.path.abspath(args[0]), args[1], args[2]
PX = int(args[3]) if len(args) > 3 else 2000
RAYS = int(args[4]) if len(args) > 4 else 160
bpy.ops.wm.read_factory_settings(use_empty=True)
import foto                                            # erst jetzt, die Szene ist sonst noch die alte
s = bpy.context.scene

# ---------- Form ----------
q = np.load(NET)
P, N, C, S, T, G = (q[k] for k in "PNCSTG")
turn = lambda a: np.stack([a[:, 0], -a[:, 2], a[:, 1]], -1)
c = C / 255
LOOK = {"farbe": np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4),
        "art": np.stack([S[:, 0] / 255, np.minimum(S[:, 1] / 255, 1), S[:, 0] / 255], -1)}
def solid(group):
    """Was steht (False) oder die Klappe oder Schublade (True)."""
    t = T[G[T[:, 0]] == group]
    used, back = np.unique(t, return_inverse=True)
    me = bpy.data.meshes.new(WHAT)
    me.from_pydata(turn(P[used]), [], back.reshape(-1, 3).tolist())
    me.shade_smooth()
    me.normals_split_custom_set_from_vertices(turn(N[used]))
    for name, a in LOOK.items():
        me.color_attributes.new(name, "FLOAT_COLOR", "POINT").data.foreach_set("color", np.concatenate([a[used], np.ones((len(used), 1))], 1).astype(np.float32).ravel())
    o = bpy.data.objects.new(WHAT, me)
    s.collection.objects.link(o)
    return o
G = G.astype(bool)
groups = {"haus": [solid(False)], "klappe": [solid(True)] if G.any() else []}

# ---------- Kunststoff ----------
m = bpy.data.materials.new("m")
m.use_nodes = True
for g in groups.values():
    for o in g: o.data.materials.append(m)
t = m.node_tree
b = next(n for n in t.nodes if n.type == "BSDF_PRINCIPLED")
new, link = t.nodes.new, t.links.new
def attribute(name):
    n = new("ShaderNodeVertexColor"); n.layer_name = name
    return n.outputs[0]
def noise(size, detail):
    n = new("ShaderNodeTexNoise"); n.inputs["Scale"].default_value, n.inputs["Detail"].default_value = size, detail
    link(new("ShaderNodeNewGeometry").outputs["Position"], n.inputs["Vector"])
    return n.outputs[0]
def span(x, a, b_, c_, d):
    n = new("ShaderNodeMapRange")
    for i, v in enumerate((a, b_, c_, d)): n.inputs[i + 1].default_value = v
    link(x, n.inputs[0])
    return n.outputs[0]
def math(kind, x, y):
    n = new("ShaderNodeMath"); n.operation = kind
    for i, v in enumerate((x, y)):
        if isinstance(v, (int, float)): n.inputs[i].default_value = v
        else: link(v, n.inputs[i])
    return n.outputs[0]
split = new("ShaderNodeSeparateColor"); link(attribute("art"), split.inputs[0])
rough, grain = split.outputs[0], split.outputs[1]
# Wo Finger und Staub waren, ist der Glanz nicht überall gleich; in Kanten wird Kunststoff blank.
wear = span(noise(2.6, 7), 0.35, 0.75, -0.015, 0.025)
edge = new("ShaderNodeNewGeometry").outputs["Pointiness"]
link(math("MAXIMUM", math("ADD", math("ADD", rough, wear), span(edge, 0.505, 0.56, 0, -0.10)), 0.04), b.inputs["Roughness"])
tone = new("ShaderNodeVectorMath"); tone.operation = "SCALE"
link(attribute("farbe"), tone.inputs[0]); link(span(noise(1.7, 5), 0.3, 0.7, 0.97, 1.03), tone.inputs["Scale"])
link(tone.outputs[0], b.inputs["Base Color"])
# Narbung wie aus der Form: unregelmäßige feine Körner
skin = new("ShaderNodeBump"); skin.inputs["Distance"].default_value = 0.0035
link(math("ADD", noise(150, 2), math("MULTIPLY", noise(420, 2), 0.6)), skin.inputs["Height"])
link(math("MULTIPLY", grain, 0.20), skin.inputs["Strength"])
link(skin.outputs[0], b.inputs["Normal"])
# Glas spiegelt das Zimmer nur schwach, sonst steht die Lampe als weißer Fleck im Bildschirm.
link(span(rough, 0.12, 0.2, 0.14, 0.5), b.inputs["Specular IOR Level"])

# ---------- Prägungen ----------
import importlib.util
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree
sys.path.insert(0, os.path.join(HERE, "konsolen"))
source = importlib.util.spec_from_file_location("konsole_" + WHAT, os.path.join(HERE, "konsolen", WHAT + ".py"))
kit = importlib.util.module_from_spec(source)
source.loader.exec_module(kit)
tree = BVHTree.FromPolygons(turn(P).tolist(), T.tolist())
font = next((p for p in ("/usr/share/fonts/google-noto/NotoSans-SemiBold.ttf", "/usr/share/fonts/google-noto/NotoSans-Bold.ttf") if os.path.exists(p)), None)
raised = m.copy()
x = next(n for n in raised.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
for name in ("Normal", "Roughness"):
    for k in list(x.inputs[name].links): raised.node_tree.links.remove(k)
x.inputs["Roughness"].default_value = 0.22
for what, axis, at, high in getattr(kit, "LETTERS", []):
    c = bpy.data.curves.new("t", "FONT")
    c.body, c.size, c.align_x, c.align_y, c.space_character = what, high / 0.7, "CENTER", "CENTER", 1.1
    if font: c.font = bpy.data.fonts.load(font, check_existing=True)
    c.extrude, c.bevel_depth, c.resolution_u = 0.0034, 0.0010, 6
    w = bpy.data.objects.new("t", c)
    s.collection.objects.link(w)
    mesh = bpy.data.meshes.new_from_object(w.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    bpy.data.objects.remove(w)
    tone_ = mesh.color_attributes.new("farbe", "FLOAT_COLOR", "POINT")
    group = "haus"
    for i, v in enumerate(mesh.vertices):              # Jede Ecke legt sich auf die Fläche darunter.
        a, b_, up = v.co
        start, way = (Vector((at[0] + a, b_ - at[1], 3)), Vector((0, 0, -1))) if axis == "y" else (Vector((at[0] + a, -3, at[1] + b_)), Vector((0, 1, 0)))
        spot, normal, face, _ = tree.ray_cast(start, way)
        if spot is None: continue
        v.co = spot + normal * (up + 0.0006)
        tone_.data[i].color = (*LOOK["farbe"][T[face][0]], 1)
        group = "klappe" if G[T[face][0]] else "haus"
    mesh.materials.clear(); mesh.materials.append(raised)
    mesh.shade_smooth()
    w = bpy.data.objects.new("t", mesh)
    s.collection.objects.link(w)
    groups[group].append(w)

# ---------- Aufnehmen ----------
# Im Regal gemessen: wo die Kamera steht, wenn die Konsole vorn angekommen ist
eye = json.load(open(os.path.join(HERE, "blick.json")))[WHAT]
size = [float(np.ptp(P[:, k])) for k in range(3)]
MOVE = getattr(kit, "MOVE", None)
if MOVE:
    # Wie `swung` in konsole.py: um die Querachse klappen und nach vorn schieben
    x, y, z = MOVE.get("pivot", (0, 0, 0))
    there = Matrix.Translation((x, -z - MOVE.get("slide", 0), y)) @ Matrix.Rotation(np.radians(MOVE.get("turn", 0)), 4, "X") @ Matrix.Translation((-x, z, -y))
points = turn(P)
if MOVE:                                               # Alle Bilder zeigen denselben Ausschnitt, zu wie offen.
    k = np.array(there)
    points = np.concatenate([points, points[G] @ k[:3, :3].T + k[:3, 3]])
seen = foto.camera(points, size, PX, eye)
# Dunkle Geräte brauchen weniger Licht von hinten, sonst wird ihr Deckel grau.
bright = float(np.median(C.max(1))) / 255
foto.room(back=90 + 120 * bright, front=70 + 60 * bright, key=1.1, wall=0.45, mirror=False, tint=(1, 0.93, 0.84))
foto.develop(RAYS, 0.95 - 0.5 * bright)
name = os.path.join(OUT, f"foto-{WHAT}")
foto.shoot(name, groups, "haus", ("klappe",))
if MOVE:
    if MOVE.get("turn"):                               # Von außen sieht man die Klappe zu, von innen offen.
        foto.shoot(name + "-zu", groups, "klappe")
    for o in groups["klappe"]: o.matrix_world = there @ o.matrix_world
    # Offen steht ihr Rand genau im Streiflicht; ohne Spiegelung der Lampen gibt das keine hellen Punkte.
    for o in s.objects:
        if o.type == "LIGHT": o.visible_glossy = False
    foto.shoot(name + "-offen", groups, "klappe")
with open(os.path.join(OUT, f"foto-{WHAT}.json"), "w") as f:
    json.dump({"eye": [round(x, 5) for x in eye], "seen": [round(x, 6) for x in seen]}, f)
print("FERTIG", WHAT, s.render.resolution_x, s.render.resolution_y, flush=True)
