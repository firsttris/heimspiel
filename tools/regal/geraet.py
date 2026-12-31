"""Baut die Geräte, in die beim Start eine Scheibe wandert, und rechnet sie durch wie ein Foto.

blender -b -P tools/regal/geraet.py -- <Ordner> dvd|bluray|uhd|pc [lange Seite des Bildes] [Strahlen]

Das Modell ist nur die Form. Was man sieht, ist ein Bild aus Cycles, gerechnet von dort, wo die Kamera beim Einlegen steht;
das Regal wirft es von derselben Stelle wieder auf die Form (src/regal/geraet.ts). So stimmen Spiegelungen, Kanten und
Schatten. Ergebnis: geraet-<name>.bin (Form), geraet-<name>.webp (Gehäuse), geraet-<name>-lade.webp (Schublade).
Eine Einheit sind 10 cm, x nach rechts, y nach oben, z nach vorn; Boden bei 0.
"""
import bpy, bmesh, sys, os, json, gzip, struct, math, numpy as np
from mathutils import Vector, Matrix

args = sys.argv[sys.argv.index("--") + 1:]
OUT, WHAT = os.path.abspath(args[0]), args[1]
PX = int(args[2]) if len(args) > 2 else 2400
RAYS = int(args[3]) if len(args) > 3 else 256
bpy.ops.wm.read_factory_settings(use_empty=True)
s = bpy.context.scene
V = lambda x, y, z: Vector((x, -z, y))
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
W, H, D = kit.SIZE

# ---------- Kamera wie beim Einlegen (src/regal/dock.ts) ----------
k = min(2 / (W * 0.9 + D * 0.55), 1.45 / W, 1.2 / H) * getattr(kit, "SMALL", 1)
tilt, yaw = 0.34, 0.16
turn = Matrix.Rotation(tilt, 3, "X") @ Matrix.Rotation(yaw, 3, "Y")
place = Vector((-0.53, -0.75 + math.sin(tilt) * (D / 2 + kit.SLIDE * 0.85) * k, 0.85 + D * k / 2))
eye = turn.transposed() @ (Vector((0, 1.59, 6.822)) - place) / k
aim = Vector((0, H / 2, D / 2 * 0.4 + 0.2))
cam = bpy.data.cameras.new("c")
co = bpy.data.objects.new("c", cam)
s.collection.objects.link(co)
s.camera = co
co.location = V(*eye)
co.rotation_euler = (V(*aim) - V(*eye)).to_track_quat("-Z", "Y").to_euler()
bpy.context.view_layer.update()
# So eng wie möglich um alles, was zu sehen ist
local = co.matrix_world.inverted()
pts = [local @ (o.matrix_world @ v.co) for g in parts.values() for o in g for v in o.data.vertices]
u = [p.x / -p.z for p in pts]
v = [p.y / -p.z for p in pts]
left, right, low, high = min(u) - 0.004, max(u) + 0.004, min(v) - 0.004, max(v) + 0.004
wide, tall = right - left, high - low
s.render.resolution_x, s.render.resolution_y = (round(PX * side / max(wide, tall) / 4) * 4 for side in (wide, tall))
big = max(wide, tall)
cam.sensor_fit = "HORIZONTAL" if wide >= tall else "VERTICAL"
cam.sensor_width = cam.sensor_height = 1
cam.lens = 1 / big
cam.shift_x, cam.shift_y = (left + right) / 2 / big, (low + high) / 2 / big
cam.clip_start = 0.1

# ---------- Licht ----------
def lamp(at, size, power, aim=(0, 0.3, 0.4), color=(1, 1, 1), seen=True):
    l = bpy.data.lights.new("l", "AREA")
    l.shape, l.size, l.size_y, l.energy, l.color = "RECTANGLE", size[0], size[1], power, color
    o = bpy.data.objects.new("l", l)
    o.location = V(*at)
    o.rotation_euler = (V(*aim) - V(*at)).to_track_quat("-Z", "Y").to_euler()
    o.visible_glossy = seen
    s.collection.objects.link(o)
WARM, COOL = (1, 0.93, 0.85), (0.86, 0.93, 1)
lamp((-1.2, 5.5, -6.5), (7, 1.6), getattr(kit, "BACK", 420), color=WARM)          # Lichtleiste hinten: läuft als Verlauf über den Deckel
lamp((-5.5, 5, 4), (3, 3), 420, color=(1, 0.98, 0.95))      # großes weiches Licht von links
lamp((5.5, 2.5, 3.5), (1, 4), 120, color=COOL)              # Kante rechts
lamp((-2.6, 0.9, 9), (1.3, 3.2), 70, color=(1, 0.97, 0.92)) # spiegelt sich als Fenster in der Front
# Die Front spiegelt, was tief vor ihr liegt: ein breites Licht mit weichem Rand
front = getattr(kit, "FRONT", 150)
for spread, share in ((9, 0.35), (6.5, 0.35), (4, 0.3)):
    lamp((-0.6, -3.4, 7.6 - 0.02 * spread), (spread, spread * 0.42), front * share, color=(1, 0.98, 0.94))
w = bpy.data.worlds.new("w")
s.world = w
w.use_nodes = True
t = w.node_tree
bg = next((n for n in t.nodes if n.type == "BACKGROUND"), None) or t.nodes.new("ShaderNodeBackground")
out = next((n for n in t.nodes if n.type == "OUTPUT_WORLD"), None) or t.nodes.new("ShaderNodeOutputWorld")
t.links.new(bg.outputs[0], out.inputs[0])
# Ein Zimmer: unten dunkles Holz, oben hellere Wand
co_ = t.nodes.new("ShaderNodeTexCoord"); sep = t.nodes.new("ShaderNodeSeparateXYZ"); ramp = t.nodes.new("ShaderNodeValToRGB")
t.links.new(co_.outputs["Generated"], sep.inputs[0])
r = t.nodes.new("ShaderNodeMapRange"); r.inputs[1].default_value, r.inputs[2].default_value = -1, 1
t.links.new(sep.outputs[2], r.inputs[0]); t.links.new(r.outputs[0], ramp.inputs[0]); t.links.new(ramp.outputs[0], bg.inputs[0])
e = ramp.color_ramp.elements
e[0].position, e[0].color = 0.30, (0.016, 0.012, 0.009, 1)
e[1].position, e[1].color = 0.75, (0.25, 0.235, 0.22, 1)
n = ramp.color_ramp.elements.new(0.47); n.color = (0.060, 0.046, 0.035, 1)
bg.inputs[1].default_value = 0.9

# ---------- Rechnen ----------
s.render.engine = "CYCLES"
s.cycles.device = "CPU"
s.render.threads_mode, s.render.threads = "FIXED", 8
s.cycles.samples, s.cycles.use_denoising = RAYS, True
s.cycles.use_adaptive_sampling, s.cycles.adaptive_threshold = True, 0.015
s.cycles.sample_clamp_indirect = 6
s.render.film_transparent = True
s.view_settings.view_transform = "AgX"
s.view_settings.look = "AgX - Medium High Contrast"
s.view_settings.exposure = getattr(kit, "LIGHT", 0.0)
s.render.image_settings.file_format = "PNG"
s.render.image_settings.color_mode = "RGBA"
def shoot(name, show, gone=()):
    for g, objects in parts.items():
        for o in objects:
            o.visible_camera = g == show
            o.hide_render = g in gone
    path = os.path.join(OUT, name + ".png")
    s.render.filepath = path
    bpy.ops.render.render(write_still=True)
    im = bpy.data.images.load(path)
    a = np.empty(len(im.pixels), np.float32)
    im.pixels.foreach_get(a)
    a = a.reshape(im.size[1], im.size[0], 4)
    # Ränder nach außen verlängern, sonst scheint an den Kanten Schwarz durch.
    full = a[..., 3] > 0.98
    c = a[..., :3] * full[..., None]
    n = full.astype(np.float32)
    for step in (1, 1, 2, 2, 4, 8, 16, 32):
        sc, sn = np.zeros_like(c), np.zeros_like(n)
        for dy, dx in ((0, step), (0, -step), (step, 0), (-step, 0), (step, step), (-step, -step), (step, -step), (-step, step)):
            sc += np.roll(c, (dy, dx), (0, 1)); sn += np.roll(n, (dy, dx), (0, 1))
        new = (n == 0) & (sn > 0)
        c[new] = sc[new] / sn[new][:, None]
        n[new] = 1
    a[..., :3], a[..., 3] = c, 1
    im.pixels.foreach_set(a.ravel())
    im.update()
    s.render.image_settings.file_format, s.render.image_settings.quality, s.render.image_settings.color_mode = "WEBP", 90, "RGB"
    # Das Bild ist schon fertig entwickelt.
    look = s.view_settings.view_transform, s.view_settings.look, s.view_settings.exposure
    s.view_settings.look, s.view_settings.view_transform, s.view_settings.exposure = "None", "Standard", 0
    im.save_render(os.path.join(OUT, name + ".webp"), scene=s)
    s.view_settings.view_transform, s.view_settings.look, s.view_settings.exposure = look
    s.render.image_settings.file_format, s.render.image_settings.color_mode = "PNG", "RGBA"
if not os.environ.get("NUR_FORM"):
    shoot(f"geraet-{WHAT}", "haus", ("lade",))
    shoot(f"geraet-{WHAT}-lade", "lade")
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
# Von einem Punkt des Geräts zur Stelle im Bild
to = np.array([[1, 0, 0, 0], [0, 0, -1, 0], [0, 1, 0, 0], [0, 0, 0, 1]], float)
lens = np.array([[1 / wide, 0, left / wide, 0], [0, 1 / tall, low / tall, 0], [0, 0, 0, 0], [0, 0, -1, 0]], float)
seen = lens @ np.array(co.matrix_world.inverted()) @ to
head = json.dumps({"parts": counts, "size": [W, H, D], "slide": kit.SLIDE, "eye": list(eye), "seen": [float(x) for x in seen.T.ravel()]}).encode()
head += b" " * (-len(head) % 4)
with open(os.path.join(OUT, f"geraet-{WHAT}.bin"), "wb") as f:
    f.write(gzip.compress(struct.pack("<I", len(head)) + head + b"".join(blobs), 9, mtime=0))
print("FERTIG", WHAT, counts, s.render.resolution_x, s.render.resolution_y, flush=True)
