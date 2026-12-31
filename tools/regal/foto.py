"""Der Aufbau für die Aufnahmen: Kamera wie beim Einlegen (src/regal/dock.ts), Licht und Zimmer. Für geraet.py und konsolenfoto.py."""
import bpy, math, os, numpy as np
from mathutils import Vector, Matrix

V = lambda x, y, z: Vector((x, -z, y))
s = bpy.context.scene

def stand(size, tilt, yaw, x=-0.53, small=1.0, reach=0.0):
    """Wo die Kamera beim Einlegen steht, vom Gerät aus gesehen (rechts, oben, vorn)."""
    W, H, D = size
    k = min(2 / (W * 0.9 + D * 0.55), 1.45 / W, 1.2 / H) * small
    turn = Matrix.Rotation(tilt, 3, "X") @ Matrix.Rotation(yaw, 3, "Y")
    place = Vector((x, -0.75 + math.sin(tilt) * (D / 2 + reach) * k, 0.85 + D * k / 2))
    return list(turn.transposed() @ (Vector((0, 1.59, 6.822)) - place) / k)

def camera(points, size, px, eye):
    """Stellt die Kamera auf und schneidet so eng wie möglich zu. `points` liefert Ecken in Blenders Achsen; zurück kommt die Abbildung vom Gerät ins Bild."""
    W, H, D = size
    aim = Vector((0, H / 2, D / 2 * 0.4 + 0.2))
    cam = bpy.data.cameras.new("c")
    co = bpy.data.objects.new("c", cam)
    s.collection.objects.link(co)
    s.camera = co
    co.location = V(*eye)
    co.rotation_euler = (V(*aim) - V(*eye)).to_track_quat("-Z", "Y").to_euler()
    bpy.context.view_layer.update()
    into = np.array(co.matrix_world.inverted())
    p = points @ into[:3, :3].T + into[:3, 3]
    u, v = p[:, 0] / -p[:, 2], p[:, 1] / -p[:, 2]
    left, right, low, high = u.min() - 0.004, u.max() + 0.004, v.min() - 0.004, v.max() + 0.004
    wide, tall = right - left, high - low
    big = max(wide, tall)
    s.render.resolution_x, s.render.resolution_y = (round(px * side / big / 4) * 4 for side in (wide, tall))
    cam.sensor_fit = "HORIZONTAL" if wide >= tall else "VERTICAL"
    cam.sensor_width = cam.sensor_height = 1
    cam.lens = 1 / big
    cam.shift_x, cam.shift_y = (left + right) / 2 / big, (low + high) / 2 / big
    cam.clip_start = 0.1
    to = np.array([[1, 0, 0, 0], [0, 0, -1, 0], [0, 1, 0, 0], [0, 0, 0, 1]], float)
    lens = np.array([[1 / wide, 0, left / wide, 0], [0, 1 / tall, low / tall, 0], [0, 0, 0, 0], [0, 0, -1, 0]], float)
    return [float(q) for q in (lens @ into @ to).T.ravel()]

def lamp(at, size, power, aim=(0, 0.3, 0.4), color=(1, 1, 1), seen=True):
    l = bpy.data.lights.new("l", "AREA")
    l.shape, l.size, l.size_y, l.energy, l.color = "RECTANGLE", size[0], size[1], power, color
    o = bpy.data.objects.new("l", l)
    o.location = V(*at)
    o.rotation_euler = (V(*aim) - V(*at)).to_track_quat("-Z", "Y").to_euler()
    o.visible_glossy = seen
    s.collection.objects.link(o)

def room(back=420, front=150, key=3, wall=0.9, mirror=True, tint=(1, 0.98, 0.95)):
    """`mirror`: ob sich das Licht vor der Front darin spiegelt; Metall braucht das, schwarzes Glas wird davon grau."""
    WARM, COOL = (1, 0.93, 0.85), (0.86, 0.93, 1)
    lamp((-1.2, 5.5, -6.5), (7, 1.6), back, color=WARM)          # Lichtleiste hinten: läuft als Verlauf über den Deckel
    lamp((-5.5, 5, 4), (key, key), 420, color=tint)      # großes weiches Licht von links
    lamp((5.5, 2.5, 3.5), (1, 4), 120, color=COOL)              # Kante rechts
    lamp((-2.6, 0.9, 9), (1.3, 3.2), 70, color=(1, 0.97, 0.92)) # spiegelt sich als Fenster in der Front
    # Die Front spiegelt, was tief vor ihr liegt: ein breites Licht mit weichem Rand
    for spread, share in ((9, 0.35), (6.5, 0.35), (4, 0.3)):
        lamp((-0.6, -3.4, 7.6 - 0.02 * spread), (spread, spread * 0.42), front * share, color=(1, 0.98, 0.94), seen=mirror)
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
    bg.inputs[1].default_value = wall

def develop(rays, light=0.0):
    s.render.engine = "CYCLES"
    s.cycles.device = "CPU"
    s.render.threads_mode, s.render.threads = "FIXED", int(os.environ.get("KERNE", 6))
    s.cycles.samples, s.cycles.use_denoising = rays, True
    s.cycles.use_adaptive_sampling, s.cycles.adaptive_threshold = True, 0.015
    s.cycles.sample_clamp_indirect = 6
    s.render.film_transparent = True
    s.view_settings.view_transform = "AgX"
    s.view_settings.look = "AgX - Medium High Contrast"
    s.view_settings.exposure = light
    s.render.image_settings.file_format = "PNG"
    s.render.image_settings.color_mode = "RGBA"

def shoot(path, parts, show, gone=()):
    """Nimmt die Gruppe `show` auf; die in `gone` sind gar nicht da, der Rest wirft nur Schatten und spiegelt sich."""
    for g, objects in parts.items():
        for o in objects:
            o.visible_camera = g == show
            o.hide_render = g in gone
    path += ".png"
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
    im.save_render(path[:-4] + ".webp", scene=s)
    s.view_settings.view_transform, s.view_settings.look, s.view_settings.exposure = look
    s.render.image_settings.file_format, s.render.image_settings.color_mode = "PNG", "RGBA"
