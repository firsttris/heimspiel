"""Rechnet das Innere einer aufgeklappten Hülle: Schale mit Mulde und Dorn, Deckel, Halteklammern und den Glanz der Scheibe.

blender -b -P tools/regal/schale.py -- 64 regal schale|deckel|klammer|heft|scheibe|karte dvd|blu|spiel|cd|switch|modul|lose
64: Strahlen je Bildpunkt. Eine Einheit sind 10 cm. Schale und Deckel bekommen je zwei Bilder: Licht (mal Farbe
des Kunststoffs) und Glanz (kommt dazu), damit ein Bild für alle Farben reicht.
"""
import bpy, sys, os, numpy as np
args = sys.argv[sys.argv.index("--") + 1:]
SAMPLES, OUT, WHAT = int(args[0]), os.path.abspath(args[1]), args[2]
# Eine Blu-ray-Hülle ist kleiner, aber im Verhältnis höher; auf dieselbe Breite gebracht passt alles andere.
KIND = args[3] if len(args) > 3 else "dvd"
W, H, PX = 1.32, {"dvd": 1.9, "blu": 1.952, "spiel": 2.04, "cd": 1.32, "switch": 2.117, "modul": 1.9}.get(KIND, 1.9), 1024
R = 0.6
bpy.ops.wm.read_factory_settings(use_empty=True)
s = bpy.context.scene
s.render.engine = "CYCLES"
s.cycles.device = "CPU"
s.render.threads_mode = "FIXED"
s.render.threads = 3
s.cycles.samples = SAMPLES
s.cycles.use_denoising = True
s.view_settings.view_transform = "Standard"
s.render.film_transparent = True
s.render.image_settings.file_format = "WEBP"
s.render.image_settings.quality = 88

ss = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
# Abstand zu einem Rechteck mit runden Ecken, innen negativ
def rect(x, y, w, h, r):
    qx, qy = np.abs(x) - w / 2 + r, np.abs(y) - h / 2 + r
    return np.hypot(np.maximum(qx, 0), np.maximum(qy, 0)) + np.minimum(np.maximum(qx, qy), 0) - r

def field(w, h, step, f):
    nx, ny = int(w / step) + 1, int(h / step) + 1
    x, y = np.meshgrid(np.linspace(-w / 2, w / 2, nx), np.linspace(-h / 2, h / 2, ny))
    z = f(x, y)
    i = np.arange(nx * ny).reshape(ny, nx)
    faces = np.stack([i[:-1, :-1], i[:-1, 1:], i[1:, 1:], i[1:, :-1]], -1).reshape(-1, 4)
    me = bpy.data.meshes.new("feld")
    me.vertices.add(nx * ny)
    me.vertices.foreach_set("co", np.stack([x, y, z], -1).astype(np.float32).ravel())
    me.loops.add(faces.size)
    me.loops.foreach_set("vertex_index", faces.ravel().astype(np.int32))
    me.polygons.add(len(faces))
    me.polygons.foreach_set("loop_start", np.arange(0, faces.size, 4, dtype=np.int32))
    me.update(calc_edges=True)
    me.shade_smooth()
    o = bpy.data.objects.new("feld", me)
    s.collection.objects.link(o)
    return o

E = 0.012  # So weich sind die Kanten gegossen.
def schale(x, y):
    d = np.hypot(x, y)
    a = np.arctan2(y, x)
    z = 0.075 * ss(-0.034 - E, -0.034, rect(x, y, W, H, 0.03))              # Rand der Hülle
    z += 0.05 * ss(0, E, -rect(x, y, W - 0.115, H - 0.115, 0.05))           # Einsatz
    z -= 0.006 * ss(0, 0.006, 0.006 - np.abs(rect(x, y, W - 0.19, H - 0.19, 0.04)))   # feine Rille
    well = ss(0, E * 1.3, 0.622 - d)
    notch = np.zeros_like(x)
    for t in (np.pi / 2, -np.pi / 2):
        notch = np.maximum(notch, ss(0, 0.05, 0.15 - np.hypot(x - 0.6 * np.cos(t), y - 0.6 * np.sin(t))))
    z -= 0.034 * np.maximum(well, 0) + 0.012 * notch * (1 - 0.0 * well) + 0.03 * notch * (1 - well)
    z += 0.012 * ss(0, E, 0.2 - d)                                         # Auflage der Scheibe
    # Dorn aus federnden Zähnen
    slots = ss(0.0, 0.006, np.abs(np.mod(a, np.pi / 4) - np.pi / 8) * d * 1.0 - 0.0055)
    dome = ss(0, 0.014, 0.073 - d) * (0.045 - 0.9 * np.maximum(0, d - 0.045) ** 1.2)
    z += dome * np.where(d > 0.024, slots, 1) - 0.03 * ss(0, 0.006, 0.024 - d)
    # Stege oben und unten, wie sie in jeder Schale stehen
    for k in (-1, 1):
        for j in range(3):
            z += 0.006 * ss(0, 0.008, 0.007 - np.abs(np.abs(y) - 0.72 - j * 0.035)) * (np.abs(x) < 0.4) * (np.sign(y) == k)
    return z

# Spielkarte der Switch und ihr Platz in der Schale, etwas größer als in echt, damit man sie vom Sofa aus erkennt
CW, CH, CX, CY2 = 0.38, 0.56, 0.0, 0.42
def schale_switch(x, y):
    z = 0.075 * ss(-0.034 - E, -0.034, rect(x, y, W, H, 0.03))
    z += 0.05 * ss(0, E, -rect(x, y, W - 0.115, H - 0.115, 0.05))
    z -= 0.006 * ss(0, 0.006, 0.006 - np.abs(rect(x, y, W - 0.19, H - 0.19, 0.04)))
    u, v = x - CX, y - CY2
    z += 0.022 * ss(0, E, -rect(u, v, CW + 0.13, CH + 0.13, 0.05))          # Rahmen um den Schacht
    slot = ss(0, E * 0.8, -rect(u, v, CW + 0.016, CH + 0.016, 0.03))
    thumb = ss(0, 0.03, 0.11 - np.hypot(u, v + CH / 2 + 0.02))            # Mulde für den Daumen
    z -= 0.05 * np.maximum(slot, 0) + 0.044 * thumb * (1 - slot)
    for k in (-1, 1):                                                   # Nasen, die die Karte halten
        z += 0.05 * ss(0, 0.01, 0.022 - np.hypot(u - k * (CW / 2 + 0.012), (v - 0.1) * 0.45))
    z -= 0.01 * ss(0, E, -rect(x, y + 0.5, W - 0.34, 0.78, 0.05))            # flaches Feld darunter
    for j in range(5):
        z += 0.007 * ss(0, 0.007, 0.007 - np.abs(y + 0.36 + j * 0.07)) * ss(0, 0.02, 0.36 - np.abs(x))
    return z

# Mega Drive und Master System: ein Schacht für das Modul, darüber und darunter Stege
MW, MH, MY = 1.13, 0.72, 0.06
def schale_modul(x, y):
    z = 0.075 * ss(-0.034 - E, -0.034, rect(x, y, W, H, 0.03))
    z += 0.05 * ss(0, E, -rect(x, y, W - 0.085, H - 0.115, 0.05))
    z -= 0.006 * ss(0, 0.006, 0.006 - np.abs(rect(x, y, W - 0.13, H - 0.19, 0.04)))
    v = y - MY
    slot = np.maximum(ss(0, E * 0.8, -rect(x, v, MW + 0.016, MH + 0.016, 0.03)), 0)
    thumb = np.maximum(ss(0, 0.03, 0.15 - np.hypot(x, np.abs(v) - MH / 2 - 0.02)), 0)   # Mulden zum Herausnehmen
    z -= 0.07 * slot + 0.060 * thumb * (1 - slot)
    for k in (-1, 1):                                                   # Haken, die das Modul halten
        z += 0.03 * ss(0, 0.012, 0.030 - np.hypot(x - k * 0.42, (np.abs(v) - MH / 2 - 0.045) * 1.0))
    for j in range(4):
        z += 0.007 * ss(0, 0.007, 0.007 - np.abs(np.abs(y + 0.0) - 0.62 - j * 0.06)) * ss(0, 0.02, 0.46 - np.abs(x))
    return z

def deckel(x, y):
    z = 0.075 * ss(-0.034 - E, -0.034, rect(x, y, W, H, 0.03))
    z += 0.008 * ss(0, E, -rect(x, y, W - 0.13, H - 0.13, 0.03))
    return z

def material(kind):
    m = bpy.data.materials.new(kind)
    m.use_nodes = True
    t = m.node_tree
    t.nodes.clear()
    out = t.nodes.new("ShaderNodeOutputMaterial")
    if kind == "licht":
        n = t.nodes.new("ShaderNodeBsdfDiffuse")
        n.inputs["Color"].default_value = (0.8, 0.8, 0.8, 1)
    else:
        n = t.nodes.new("ShaderNodeBsdfPrincipled")
        n.inputs["Base Color"].default_value = (0, 0, 0, 1)
        n.inputs["Roughness"].default_value = 0.3
    # Gegossener Kunststoff ist fein genarbt.
    noise = t.nodes.new("ShaderNodeTexNoise")
    noise.inputs["Scale"].default_value = 190
    noise.inputs["Detail"].default_value = 3
    geo = t.nodes.new("ShaderNodeNewGeometry")
    bump = t.nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.14
    bump.inputs["Distance"].default_value = 0.002
    t.links.new(geo.outputs["Position"], noise.inputs["Vector"])
    t.links.new(noise.outputs[0], bump.inputs["Height"])
    t.links.new(bump.outputs["Normal"], n.inputs["Normal"])
    t.links.new(n.outputs[0], out.inputs[0])
    return m

def lamp(at, size, power, aim=(0, 0, 0)):
    from mathutils import Vector
    l = bpy.data.lights.new("l", "AREA")
    l.shape, l.size, l.size_y, l.energy = "RECTANGLE", size[0], size[1], power
    o = bpy.data.objects.new("l", l)
    o.location = at
    o.rotation_euler = (Vector(aim) - Vector(at)).to_track_quat("-Z", "Y").to_euler()
    s.collection.objects.link(o)
def world(v):
    w = bpy.data.worlds.new("w")
    s.world = w
    w.use_nodes = True
    n = next((n for n in w.node_tree.nodes if n.type == "BACKGROUND"), None)
    if not n:
        n = w.node_tree.nodes.new("ShaderNodeBackground")
        w.node_tree.links.new(n.outputs[0], w.node_tree.nodes.new("ShaderNodeOutputWorld").inputs[0])
    n.inputs[0].default_value = (1, 1, 1, 1)
    n.inputs[1].default_value = v

cam = bpy.data.cameras.new("c")
co = bpy.data.objects.new("c", cam)
s.collection.objects.link(co)
s.camera = co
def look(w, h, px, ortho=True):
    s.render.resolution_x, s.render.resolution_y = px, round(px * h / w)
    # Ein bisschen Perspektive, sonst spiegelt jede Fläche überall gleich.
    co.location = (0, 0, 7)
    cam.sensor_fit = "HORIZONTAL" if w >= h else "VERTICAL"
    cam.angle = 2 * np.arctan(max(w, h) / 2 / 7)
def shoot(name):
    s.render.filepath = os.path.join(OUT, name + ".webp")
    bpy.ops.render.render(write_still=True)

# Leuchtleiste oben, großes weiches Licht von links, schwache Aufhellung
lamp((0.3, 1.9, 1.5), (3, 0.25), 26)
lamp((-2.6, 0.9, 2.6), (1.6, 2.4), 38)
lamp((2.8, -1.6, 2.2), (0.5, 2.6), 9)
world(0.22)

if WHAT in ("schale", "deckel"):
    o = field(W, H, 0.0026, deckel if WHAT == "deckel" else {"switch": schale_switch, "modul": schale_modul}.get(KIND, schale))
    if WHAT == "schale" and KIND in ("switch", "modul"):
        bpy.ops.mesh.primitive_cube_add(size=1, location=(CX, CY2, 0.05) if KIND == "switch" else (0, MY, 0.09))
        d = bpy.context.object
        d.scale = (CW, CH, 0.045) if KIND == "switch" else (MW - 0.03, MH - 0.03, 0.13)
        for v in ("camera", "glossy"):
            setattr(d, "visible_" + v, False)
        d.data.materials.append(material("licht"))
    elif WHAT == "schale":
        # Die Scheibe ist selbst nicht zu sehen, wirft aber ihren Schatten in die Mulde.
        bpy.ops.mesh.primitive_cylinder_add(vertices=128, radius=R, depth=0.012, location=(0, 0, 0.055))
        d = bpy.context.object
        for v in ("camera", "glossy"):
            setattr(d, "visible_" + v, False)
        d.data.materials.append(material("licht"))
    look(W, H, PX)
    for kind in ("licht", "glanz"):
        o.data.materials.clear()
        o.data.materials.append(material(kind))
        shoot(f"{WHAT}-{KIND}-{kind}")
elif WHAT == "heft":
    # Mehrere Seiten übereinander, rechts der Knick; links halten es die Klammern.
    LOOSE = "lose" in args
    PW, PH, CY = 1.188, 1.777 if not LOOSE else 1.65, 0.27 * 1.9
    rng = np.random.default_rng(4)
    waves = [(rng.uniform(1.5, 5), rng.uniform(1.5, 5), rng.uniform(0, 6.3), rng.uniform(0.3, 1)) for _ in range(9)]
    def heft(x, y):
        left, bottom, top, right = x + PW / 2, y + PH / 2, PH / 2 - y, PW / 2 - x
        z = 0.03 + 0.022 * np.sin(np.clip(left / PW, 0, 1) * np.pi) ** 0.8    # bauscht sich
        z -= 0.075 * (1 - ss(0, 0.2, right)) ** 1.7                           # fällt in den Knick
        z += 0.0034 * sum(a * np.sin(u * x * 2.2 + v * y * 1.6 + p) for u, v, p, a in waves)
        for cy in () if LOOSE else (CY, -CY):                                 # eingedrückt
            z -= 0.02 * np.exp(-((left / 0.17) ** 2 + ((y - cy) / 0.2) ** 2))
        z += 0.075 * ss(0, 0.34, 0.34 - (left + bottom) * 0.72)                  # Ecke steht hoch
        z += 0.018 * ss(0, 0.22, 0.22 - (left + top) * 0.75)
        for k in range(1, 4):                                                 # Kanten der Seiten darunter
            z -= 0.011 * ss(0, 0.002, 0.0065 * k - left) + 0.011 * ss(0, 0.002, 0.0055 * k - bottom)
        return z
    o = field(PW, PH, 0.0023, heft)
    # Die Klammern sieht man hier nicht, nur ihren Schatten. In einer Pappschachtel liegt das Heft lose.
    for cy in () if LOOSE else (CY, -CY):
        bpy.ops.mesh.primitive_uv_sphere_add(segments=48, ring_count=24, radius=1, location=(-PW / 2 - 0.02, cy, 0.062))
        c = bpy.context.object
        c.scale = (0.125, 0.125, 0.016)
        for v in ("camera", "glossy"):
            setattr(c, "visible_" + v, False)
        c.data.materials.append(material("licht"))
    # Flaches Licht von links macht die Wellen im Papier sichtbar.
    lamp((-3.4, 0.4, 0.55), (0.6, 2.2), 30)
    look(PW, PH, 1100)
    s.view_settings.exposure = 0.12
    for kind in ("licht", "glanz"):
        m = material(kind)
        t = m.node_tree
        n = next(n for n in t.nodes if n.type == "TEX_NOISE")
        n.inputs["Scale"].default_value = 45
        n.inputs["Detail"].default_value = 8
        next(n for n in t.nodes if n.type == "BUMP").inputs["Strength"].default_value = 0.22
        if kind == "glanz":
            next(n for n in t.nodes if n.type == "BSDF_PRINCIPLED").inputs["Roughness"].default_value = 0.42
            s.view_settings.exposure = 0
        o.data.materials.clear()
        o.data.materials.append(m)
        shoot(f"heft-lose-{kind}" if LOOSE else f"heft-{kind}")
elif WHAT == "karte":
    # Oben das vertiefte Feld für den Aufkleber, unten der Griff mit Rillen.
    def karte(x, y):
        edge = -rect(x, y, CW, CH, 0.022)
        z = 0.03 * np.sqrt(np.clip(ss(0, 0.014, edge), 0, 1))
        z -= 0.005 * ss(0, 0.004, -rect(x, y - 0.045, CW * 0.88, CH * 0.76, 0.015))
        for j in range(3):
            z -= 0.006 * ss(0, 0.004, 0.0045 - np.abs(y + CH * 0.4 + 0.02 - j * 0.018)) * (np.abs(x) < CW * 0.24)
        return np.where(edge > 0, z, -9)
    o = field(CW, CH, 0.0012, karte)
    import bmesh
    b = bmesh.new()
    b.from_mesh(o.data)
    bmesh.ops.delete(b, geom=[v for v in b.verts if v.co.z < -1], context="VERTS")
    b.to_mesh(o.data)
    look(CW, CH, 512)
    for kind in ("licht", "glanz"):
        o.data.materials.clear()
        o.data.materials.append(material(kind))
        shoot(f"karte-{kind}")
elif WHAT == "klammer":
    # Halbmond, unter den das Heft geschoben wird; der gerade Rand sitzt links an der Hülle.
    def tab(x, y):
        d = np.hypot((x + 0.1) / 0.17, y / 0.13)
        return np.where(d < 1, 0.02 + 0.03 * np.sqrt(np.clip(1 - d ** 4, 0, 1)), -9)
    o = field(0.2, 0.3, 0.001, tab)
    import bmesh
    b = bmesh.new()
    b.from_mesh(o.data)
    bmesh.ops.delete(b, geom=[v for v in b.verts if v.co.z < -1], context="VERTS")
    b.to_mesh(o.data)
    look(0.2, 0.3, 200)
    for kind in ("licht", "glanz"):
        o.data.materials.clear()
        o.data.materials.append(material(kind))
        shoot(f"klammer-{kind}")
else:
    # Nur was auf der Scheibe glänzt: Druck unter Lack, Spiegelring, klare Mitte.
    def disc(x, y):
        d = np.hypot(x, y)
        z = 0.012 * ss(0, 0.012, R - d)
        z += 0.004 * ss(0, 0.004, 0.005 - np.abs(d - 0.172))   # Stapelring
        z -= 0.0025 * ss(0, 0.003, 0.0025 - np.abs(d - 0.232))
        z -= 0.02 * ss(0, 0.006, 0.079 - d)
        return z
    o = field(R * 2, R * 2, 0.002, lambda x, y: np.where(np.hypot(x, y) < R, disc(x, y), -9))
    import bmesh
    b = bmesh.new()
    b.from_mesh(o.data)
    bmesh.ops.delete(b, geom=[v for v in b.verts if v.co.z < -1], context="VERTS")
    b.to_mesh(o.data)
    # Schmale Lichter nah an der Blickachse: Nur so ziehen sich Strahlen über die Rillen.
    lamp((1.0, 1.7, 5), (0.5, 0.2), 150)
    lamp((-1.6, 1.0, 5), (0.25, 0.6), 110)
    lamp((-0.5, -1.9, 5), (0.7, 0.15), 60)
    m = bpy.data.materials.new("scheibe")
    m.use_nodes = True
    t = m.node_tree
    t.nodes.clear()
    N = lambda kind, **k: (lambda n: ([setattr(n, a, b) for a, b in k.items()], n)[1])(t.nodes.new(kind))
    L = lambda a, b: t.links.new(a, b)
    geo = N("ShaderNodeNewGeometry")
    length = N("ShaderNodeVectorMath", operation="LENGTH")
    sep = N("ShaderNodeSeparateXYZ")
    L(geo.outputs["Position"], sep.inputs[0])
    flat = N("ShaderNodeCombineXYZ")
    L(sep.outputs[0], flat.inputs[0])
    L(sep.outputs[1], flat.inputs[1])
    L(flat.outputs[0], length.inputs[0])
    radius = length.outputs["Value"]
    def step(at, less=False):
        n = N("ShaderNodeMath", operation="LESS_THAN" if less else "GREATER_THAN")
        L(radius, n.inputs[0])
        n.inputs[1].default_value = at
        return n.outputs[0]
    # Rillen laufen im Kreis, darum strahlt das Licht wie auf jeder CD sternförmig.
    cross = N("ShaderNodeVectorMath", operation="CROSS_PRODUCT")
    cross.inputs[0].default_value = (0, 0, 1)
    L(flat.outputs[0], cross.inputs[1])
    norm = N("ShaderNodeVectorMath", operation="NORMALIZE")
    L(cross.outputs[0], norm.inputs[0])
    def gloss(color, rough, aniso, metal):
        n = N("ShaderNodeBsdfPrincipled")
        n.inputs["Base Color"].default_value = (*color, 1)
        n.inputs["Roughness"].default_value = rough
        n.inputs["Anisotropic"].default_value = aniso
        n.inputs["Metallic"].default_value = metal
        L(norm.outputs[0], n.inputs["Tangent"])
        return n.outputs[0]
    printed = gloss((0, 0, 0), 0.36, 0.9, 0)
    metal = gloss((0.86, 0.87, 0.9), 0.24, 0.85, 1)
    clear = gloss((0.02, 0.02, 0.02), 0.12, 0, 0)
    def pick(fac, a, b):
        n = N("ShaderNodeMixShader")
        L(fac, n.inputs[0]); L(a, n.inputs[1]); L(b, n.inputs[2])
        return n.outputs[0]
    x = pick(step(0.18), clear, metal)
    x = pick(step(0.232), x, printed)
    x = pick(step(0.588), x, metal)
    out = N("ShaderNodeOutputMaterial")
    L(x, out.inputs[0])
    o.data.materials.append(m)
    look(R * 2, R * 2, 900)
    shoot("scheibe-glanz")
