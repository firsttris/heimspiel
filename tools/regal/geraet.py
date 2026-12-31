"""Baut die Geräte, in die beim Start eine Scheibe wandert, und rechnet sie durch wie ein Foto.

blender -b -P tools/regal/geraet.py -- <Ordner> dvd|bluray|uhd|pc [lange Seite des Bildes] [Strahlen]

Das Modell ist nur die Form. Was man sieht, ist ein Bild aus Cycles, gerechnet von dort, wo die Kamera beim Einlegen steht;
das Regal wirft es von derselben Stelle wieder auf die Form (src/regal/geraet.ts). So stimmen Spiegelungen, Kanten und
Schatten. Ergebnis: geraet-<name>.bin (Form), geraet-<name>.webp (Gehäuse), geraet-<name>-lade.webp (Schublade).
Eine Einheit sind 10 cm, x nach rechts, y nach oben, z nach vorn; Boden bei 0.
"""
import bpy, bmesh, sys, os, json, gzip, struct, math, numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

args = sys.argv[sys.argv.index("--") + 1:]
OUT, WHAT = os.path.abspath(args[0]), args[1]
PX = int(args[2]) if len(args) > 2 else 2400
RAYS = int(args[3]) if len(args) > 3 else 256
bpy.ops.wm.read_factory_settings(use_empty=True)
import foto                                            # erst jetzt, die Szene ist sonst noch die alte
from foto import V
s = bpy.context.scene
parts = {"haus": [], "lade": []}
where = "haus"

# ---------- Werkstoffe ----------
def stuff(name, color, rough, metal=0.0, coat=0.0, brushed=None, grain=0.0, glow=0.0, scale=220, spec=0.5):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    t = m.node_tree
    b = next(n for n in t.nodes if n.type == "BSDF_PRINCIPLED")
    lin = lambda c: tuple(((int(c[i:i + 2], 16) / 255 + 0.055) / 1.055) ** 2.4 if int(c[i:i + 2], 16) > 10 else int(c[i:i + 2], 16) / 255 / 12.92 for i in (1, 3, 5)) + (1,)
    b.inputs["Base Color"].default_value = lin(color)
    b.inputs["Roughness"].default_value = rough
    b.inputs["Metallic"].default_value = metal
    b.inputs["Coat Weight"].default_value = coat
    b.inputs["Coat Roughness"].default_value = 0.03
    b.inputs["Specular IOR Level"].default_value = spec
    if glow:
        b.inputs["Emission Color"].default_value = lin(color)
        b.inputs["Emission Strength"].default_value = glow
    new, link = t.nodes.new, t.links.new
    pos = new("ShaderNodeNewGeometry").outputs["Position"]
    def noise(size, detail):
        k = new("ShaderNodeVectorMath"); k.operation = "MULTIPLY"; k.inputs[1].default_value = size
        n = new("ShaderNodeTexNoise"); n.inputs["Scale"].default_value = 1; n.inputs["Detail"].default_value = detail
        link(pos, k.inputs[0]); link(k.outputs[0], n.inputs["Vector"])
        return n.outputs[0]
    def bump(height, strength, dist, before=None):
        n = new("ShaderNodeBump"); n.inputs["Strength"].default_value = strength; n.inputs["Distance"].default_value = dist
        link(height, n.inputs["Height"])
        if before: link(before, n.inputs["Normal"])
        return n.outputs[0]
    if brushed:                                        # Schliff entlang einer Achse
        fine = noise({"x": (2.2, 700, 700), "y": (700, 700, 2.2), "z": (700, 2.2, 700)}[brushed], 4)
        r = new("ShaderNodeMapRange"); r.inputs[3].default_value = rough - 0.07; r.inputs[4].default_value = rough + 0.12
        r.inputs[1].default_value, r.inputs[2].default_value = 0.3, 0.7
        link(fine, r.inputs[0]); link(r.outputs[0], b.inputs["Roughness"])
        link(bump(fine, 0.10, 0.004), b.inputs["Normal"])
        mix = new("ShaderNodeMapRange"); mix.inputs[3].default_value, mix.inputs[4].default_value = 0.86, 1.08
        mix.inputs[1].default_value, mix.inputs[2].default_value = 0.3, 0.7
        link(fine, mix.inputs[0])
        c = new("ShaderNodeVectorMath"); c.operation = "SCALE"; c.inputs[0].default_value = lin(color)[:3]
        link(mix.outputs[0], c.inputs["Scale"]); link(c.outputs[0], b.inputs["Base Color"])
    elif grain:                                        # Pulverlack oder Narbung
        link(bump(noise((scale,) * 3, 2), grain, 0.004), b.inputs["Normal"])
    # Fingerspuren und Staub, die man nur im Glanz sieht
    if not brushed and rough < 0.3 and not glow:
        smear = noise((3.1, 3.7, 4.3), 7)
        r = new("ShaderNodeMapRange"); r.inputs[1].default_value, r.inputs[2].default_value = 0.42, 0.75
        r.inputs[3].default_value, r.inputs[4].default_value = rough, rough + 0.025
        link(smear, r.inputs[0]); link(r.outputs[0], b.inputs["Roughness"])
    return m

# ---------- Formen ----------
SANS = next((p for p in ("/usr/share/fonts/google-noto/NotoSans-Medium.ttf",) if os.path.exists(p)), None)
def bpy_apply(o):
    o.select_set(True)
    bpy.context.view_layer.objects.active = o
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    o.select_set(False)
MONO = next((p for p in ("/usr/share/fonts/liberation-mono-fonts/LiberationMono-Bold.ttf", "/usr/share/fonts/google-noto/NotoSansMono-Medium.ttf") if os.path.exists(p)), None)
def keep(o, mat, bevel=0.0, seg=4, cuts=()):
    o.data.materials.append(mat)
    for c, soft in cuts:
        m = o.modifiers.new("cut", "BOOLEAN"); m.object = c; m.solver = "EXACT"
        c.hide_render = True
    if bevel:
        m = o.modifiers.new("bevel", "BEVEL"); m.width = bevel; m.segments = seg; m.limit_method = "ANGLE"; m.angle_limit = math.radians(40)
        m.use_clamp_overlap = True
    bpy.context.view_layer.objects.active = o
    o.select_set(True)
    for m in list(o.modifiers):
        bpy.ops.object.modifier_apply(modifier=m.name)
    bpy.ops.object.shade_smooth_by_angle(angle=math.radians(35))
    # Große Flächen bestimmen die Richtung, sonst knickt das Licht auf ebenem Blech.
    m = o.modifiers.new("flach", "WEIGHTED_NORMAL"); m.keep_sharp, m.weight = True, 100
    bpy.ops.object.modifier_apply(modifier=m.name)
    o.select_set(False)
    parts[where].append(o)
    return o
def raw_box(x, y, z):
    bpy.ops.mesh.primitive_cube_add(size=1, location=V(sum(x) / 2, sum(y) / 2, sum(z) / 2))
    o = bpy.context.object
    o.scale = (x[1] - x[0], z[1] - z[0], y[1] - y[0])
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    o.select_set(False)
    return o
def raw_cyl(at, r, long, axis="z", n=96, r2=None):
    bpy.ops.mesh.primitive_cone_add(vertices=n, radius1=r, radius2=r if r2 is None else r2, depth=long, location=V(*at), rotation=(math.pi / 2, 0, 0) if axis == "z" else (0, 0, 0))
    o = bpy.context.object
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=False)
    o.select_set(False)
    return o
def box(x, y, z, mat, bevel=0.01, cuts=(), seg=4):
    return keep(raw_box(x, y, z), mat, bevel, seg, [(c, 0) for c in cuts])
def knob(x, y, z0, z1, r, mat, bevel=0.008, r2=None):
    return keep(raw_cyl((x, y, (z0 + z1) / 2), r, z1 - z0, n=96, r2=r2), mat, bevel)
def ring(x, y, z, r, wide, mat):
    bpy.ops.mesh.primitive_torus_add(major_radius=r, minor_radius=wide, major_segments=128, minor_segments=16, location=V(x, y, z), rotation=(math.pi / 2, 0, 0))
    o = bpy.context.object
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=False)
    o.select_set(False)
    return keep(o, mat)
FONTS = {}
def join(objects):
    """Mehrere Schnittkörper als einer, das ist beim Ausschneiden viel schneller."""
    for o in objects: o.select_set(True)
    bpy.context.view_layer.objects.active = objects[0]
    bpy.ops.object.join()
    o = bpy.context.object
    o.select_set(False)
    return o
def text(what, x, y, z, high, mat, font=None, align="CENTER", space=1.0, slant=0.0):
    c = bpy.data.curves.new("t", "FONT")
    c.body, c.size, c.align_x, c.align_y, c.space_character, c.shear = what, high / 0.7, align, "CENTER", space, slant
    c.resolution_u = 4
    if font:
        c.font = FONTS.get(font) or FONTS.setdefault(font, bpy.data.fonts.load(font))
    o = bpy.data.objects.new("t", c)
    s.collection.objects.link(o)
    o.location, o.rotation_euler = V(x, y, z + 0.0012), (math.pi / 2, 0, 0)
    bpy.context.view_layer.objects.active = o
    o.select_set(True)
    bpy.ops.object.convert(target="MESH")
    o = bpy.context.object
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=False)
    o.select_set(False)
    if len(o.data.vertices) == 0:
        return
    o.data.materials.append(mat)
    parts[where].append(o)
def tray(x, y, z0, z1, wide, mat, r=0.61):
    """Die Lade in ihrer offenen Lage; die Scheibe liegt bei z = z1 - 0.63."""
    well = raw_cyl((x, y, z1 - 0.63), r, 0.036, "y", 160)
    small = raw_cyl((x, y - 0.012, z1 - 0.63), 0.42, 0.036, "y", 128)
    hole = raw_cyl((x, y, z1 - 0.63), 0.17, 0.4, "y", 96)
    thumb = raw_box((x - 0.13, x + 0.13), (y - 0.034, y + 0.1), (z1 - 0.05, z1 + 0.1))
    return box((x - wide / 2, x + wide / 2), (y - 0.05, y), (z0, z1), mat, 0.006, (well, small, hole, thumb))

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "geraete"))
import importlib.util
source = importlib.util.spec_from_file_location("geraet_" + WHAT, os.path.join(os.path.dirname(os.path.abspath(__file__)), "geraete", WHAT + ".py"))
kit = importlib.util.module_from_spec(source)
kit.__dict__.update({k: v for k, v in globals().items() if k in ("stuff", "box", "raw_box", "raw_cyl", "keep", "knob", "ring", "text", "tray", "join", "MONO", "SANS", "bpy_apply", "math", "V", "parts")})
source.loader.exec_module(kit)
kit.body()
where = "lade"
kit.drawer()                                           # offen gebaut, um kit.SLIDE herausgefahren
# ---------- Aufnehmen ----------
W, H, D = kit.SIZE
points = np.array([(o.matrix_world @ v.co)[:] for g in parts.values() for o in g for v in o.data.vertices])
eye = foto.stand(kit.SIZE, 0.34, 0.16, small=getattr(kit, "SMALL", 1), reach=kit.SLIDE * 0.85)
seen = foto.camera(points, kit.SIZE, PX, eye)
foto.room(getattr(kit, "BACK", 420), getattr(kit, "FRONT", 150))
foto.develop(RAYS, getattr(kit, "LIGHT", 0.0))
if not os.environ.get("NUR_FORM"):
    foto.shoot(os.path.join(OUT, f"geraet-{WHAT}"), parts, "haus", ("lade",))
    foto.shoot(os.path.join(OUT, f"geraet-{WHAT}-lade"), parts, "lade")
if os.environ.get("GANZ"):
    for g in parts.values():
        for o in g: o.visible_camera, o.hide_render = True, False
    s.render.filepath = os.path.join(OUT, f"ganz-{WHAT}.png")
    bpy.ops.render.render(write_still=True)

# ---------- Form ----------
blobs, counts = [], []
for g in ("haus", "lade"):
    P, T, at = [], [], 0
    for o in parts[g]:
        me = o.data
        me.calc_loop_triangles()
        p = np.array([(o.matrix_world @ q.co)[:] for q in me.vertices], np.float32)
        p = np.stack([p[:, 0], p[:, 2], -p[:, 1]], 1)
        t = np.empty(len(me.loop_triangles) * 3, np.int32)
        me.loop_triangles.foreach_get("vertices", t)
        P.append(p); T.append(t.reshape(-1, 3) + at); at += len(p)
    P, T = np.concatenate(P), np.concatenate(T)
    if g == "lade": P[:, 2] -= kit.SLIDE               # Im Spiel fährt sie von innen heraus.
    # Was nie nach oben, vorn oder zur Seite schaut, sieht niemand.
    n = np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]])
    n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12)
    T = T[~((n[:, 1] < -0.9) | (n[:, 2] < -0.9))]
    blobs += [P.astype("<f4").tobytes(), T.astype("<u4").tobytes()]
    counts.append([len(P), len(T)])
head = json.dumps({"parts": counts, "size": [W, H, D], "slide": kit.SLIDE, "eye": eye, "seen": seen}).encode()
head += b" " * (-len(head) % 4)
with open(os.path.join(OUT, f"geraet-{WHAT}.bin"), "wb") as f:
    f.write(gzip.compress(struct.pack("<I", len(head)) + head + b"".join(blobs), 9, mtime=0))
print("FERTIG", WHAT, counts, s.render.resolution_x, s.render.resolution_y, flush=True)
