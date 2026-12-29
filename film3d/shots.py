# Films small dark sets with Blender's path tracer: python shots.py <shot> <first> <last> [width] [samples] [step]
import bpy, sys, math, random, os
from mathutils import Vector, Matrix
shot, first, last = sys.argv[1], int(sys.argv[2]), int(sys.argv[3])
W = int(sys.argv[4]) if len(sys.argv) > 4 else 1920
SPP = int(sys.argv[5]) if len(sys.argv) > 5 else 48
STEP = int(sys.argv[6]) if len(sys.argv) > 6 else 1
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene; random.seed(4)
FPS = 30
world = bpy.data.worlds.new("w"); sc.world = world; world.use_nodes = True
world.node_tree.nodes["Background"].inputs[0].default_value = (0.004, 0.006, 0.012, 1)

def mat(name, color, metal=0.0, rough=0.5, bump=0.0, scale=40, emit=None, power=0, coat=0.0, vary=0.0):
    m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; b = nt.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*color, 1); b.inputs["Metallic"].default_value = metal; b.inputs["Roughness"].default_value = rough
    if coat: b.inputs["Coat Weight"].default_value = coat
    if emit: b.inputs["Emission Color"].default_value = (*emit, 1); b.inputs["Emission Strength"].default_value = power
    if bump or vary:
        co = nt.nodes.new("ShaderNodeTexCoord"); n = nt.nodes.new("ShaderNodeTexNoise"); n.inputs["Scale"].default_value = scale; n.inputs["Detail"].default_value = 8
        nt.links.new(co.outputs["Object"], n.inputs["Vector"])
        if bump:
            bp = nt.nodes.new("ShaderNodeBump"); bp.inputs["Strength"].default_value = bump; bp.inputs["Distance"].default_value = 0.02
            nt.links.new(n.outputs["Fac"], bp.inputs["Height"]); nt.links.new(bp.outputs["Normal"], b.inputs["Normal"])
        if vary:
            r = nt.nodes.new("ShaderNodeMapRange"); r.inputs["To Min"].default_value = max(0.03, rough - vary); r.inputs["To Max"].default_value = min(1, rough + vary); r.inputs["From Min"].default_value = .35; r.inputs["From Max"].default_value = .65
            nt.links.new(n.outputs["Fac"], r.inputs["Value"]); nt.links.new(r.outputs["Result"], b.inputs["Roughness"])
    return m
def use(o, m, bevel=0, smooth=True):
    o.data.materials.clear(); o.data.materials.append(m)
    if bevel: q = o.modifiers.new("b", "BEVEL"); q.width = bevel; q.segments = 3; q.limit_method = "ANGLE"
    if smooth:
        for p in o.data.polygons: p.use_smooth = True
        if bevel: o.modifiers.new("n", "WEIGHTED_NORMAL")
    return o
def cyl(r, d, at=(0, 0, 0), rot=(0, 0, 0), v=96): bpy.ops.mesh.primitive_cylinder_add(radius=r, depth=d, location=at, rotation=rot, vertices=v); return bpy.context.object
def box(size, at=(0, 0, 0), rot=(0, 0, 0)): bpy.ops.mesh.primitive_cube_add(size=1, location=at, rotation=rot); o = bpy.context.object; o.scale = size; bpy.ops.object.transform_apply(location=False, rotation=False, scale=True); return o
def ring(R, r, at=(0, 0, 0), rot=(0, 0, 0)): bpy.ops.mesh.primitive_torus_add(major_radius=R, minor_radius=r, location=at, rotation=rot, major_segments=128, minor_segments=24); return bpy.context.object
def area(at, target, size, power, color=(1, 1, 1), sy=None):
    l = bpy.data.lights.new("a", "AREA"); l.energy = power; l.color = color; l.size = size
    if sy: l.shape = "RECTANGLE"; l.size_y = sy
    o = bpy.data.objects.new("a", l); sc.collection.objects.link(o); o.location = at; o.rotation_euler = (Vector(target) - Vector(at)).to_track_quat("-Z", "Y").to_euler(); return o
cam_d = bpy.data.cameras.new("c"); cam_d.dof.aperture_blades = 0; cam = bpy.data.objects.new("c", cam_d); sc.collection.objects.link(cam); sc.camera = cam
def look(at, target, lens=50, f=None, focus=None, roll=0):
    cam.location = at; q = (Vector(target) - Vector(at)).to_track_quat("-Z", "Y"); cam.rotation_euler = (q.to_matrix() @ Matrix.Rotation(roll, 3, "Z")).to_euler(); cam_d.lens = lens
    if f: cam_d.dof.use_dof = True; cam_d.dof.aperture_fstop = f; cam_d.dof.focus_distance = focus if focus else (Vector(target) - Vector(at)).length
ease = lambda x: (lambda t: t * t * (3 - 2 * t))(max(0, min(1, x)))
STEEL = mat("steel", (0.42, 0.44, 0.47), 1, 0.30, 0.05, 22, vary=0.07); DARK = mat("dark", (0.05, 0.055, 0.065), 0.8, 0.45, 0.15, 30, vary=0.12)
BRASS = mat("brass", (0.80, 0.52, 0.20), 1, 0.26, 0.03, 14, vary=0.05); GOLD = mat("gold", (1.0, 0.70, 0.25), 1, 0.24, 0.0, 9, vary=0.05)

def vault_door(parent=None):
    """A round door that faces the camera along -Y. Its middle is the origin."""
    parts, turn = [], []
    R = (math.pi / 2, 0, 0)
    parts.append(use(cyl(1.5, 0.34, (0, 0.17, 0), R, 160), STEEL, 0.035)); parts.append(use(cyl(1.30, 0.10, (0, -0.03, 0), R, 160), DARK, 0.02)); parts.append(use(cyl(1.02, 0.12, (0, -0.08, 0), R, 160), STEEL, 0.03)); parts.append(use(ring(1.16, 0.022, (0, -0.09, 0), R), BRASS))
    for i in range(20): a = i * math.tau / 20; parts.append(use(cyl(0.052, 0.10, (1.40 * math.cos(a), -0.03, 1.40 * math.sin(a)), R, 24), BRASS, 0.012))
    for i in range(8): a = i * math.tau / 8 + .2; o = use(box((0.62, 0.09, 0.11), (0.72 * math.cos(a), -0.16, 0.72 * math.sin(a)), (0, -a, 0)), DARK, 0.02); parts.append(o)
    parts.append(use(cyl(0.40, 0.16, (0, -0.18, 0), R, 96), STEEL, 0.03))
    hub = bpy.data.objects.new("wheel", None); sc.collection.objects.link(hub); hub.location = (0, -0.42, 0)
    turn += [use(ring(0.52, 0.036, (0, 0, 0), R), BRASS), use(cyl(0.12, 0.20, (0, 0, 0), R, 48), BRASS, 0.02), use(cyl(0.05, 0.4, (0, 0.18, 0), R, 32), STEEL)]
    for i in range(5):
        a = i * math.tau / 5; turn.append(use(cyl(0.028, 0.62, (0.36 * math.cos(a), 0, 0.36 * math.sin(a)), (0, math.pi / 2 - a, 0), 24), BRASS))
        turn.append(use(cyl(0.045, 0.16, (0.70 * math.cos(a), 0, 0.70 * math.sin(a)), (0, math.pi / 2 - a, 0), 24), DARK, 0.012))
    for o in turn: o.parent = hub
    root = bpy.data.objects.new("door", None); sc.collection.objects.link(root); hub.parent = root
    for o in parts: o.parent = root
    return root, hub

setup = {}
def frame_vault():
    root, hub = vault_door(); root.location = (0, 0, 1.75)
    wall = box((14, 0.6, 7), (0, 0.65, 3)); use(wall, mat("wall", (0.10, 0.11, 0.13), 0, 0.7, 0.5, 9, vary=0.15), 0)
    use(ring(1.62, 0.10, (0, 0.02, 1.75), (math.pi / 2, 0, 0)), STEEL)
    floor = box((14, 40, 0.2), (0, -16, -0.1)); use(floor, mat("floor", (0.02, 0.022, 0.028), 0, 0.16, 0.10, 3, coat=0.4, vary=0.10), 0)
    rack = mat("rack", (0.012, 0.013, 0.016), 0.6, 0.38); leds = [mat("l%d" % i, (0, 0, 0), 0, .5, emit=c, power=p) for i, (c, p) in enumerate([((0.25, 0.65, 1), 26), ((0.3, 1, 0.55), 18), ((1, 0.35, 0.12), 24)])]
    for side in (-1, 1):
        for k in range(9):
            y = -1.9 - k * 1.42; use(box((1.0, 1.28, 3.3), (side * 2.75, y, 1.65)), rack, 0.02, False)
            for r in range(16):
                z = 0.25 + r * 0.19; use(box((0.012, 1.14, 0.012), (side * 2.243, y, z)), DARK, 0, False)
                for c in range(6):
                    if random.random() < 0.52: use(box((0.008, 0.022, 0.014), (side * 2.24, y - 0.5 + c * 0.055 + (0.55 if random.random() < .3 else 0), z + 0.075)), leds[random.choice([0, 0, 0, 1, 1, 2])], 0, False)
    area((0, -3.2, 4.3), (0, 0, 1.6), 1.4, 210, (1, 0.86, 0.68)); area((-2.0, -1.2, 0.5), (0, 0, 1.8), 0.4, 26, (0.4, 0.65, 1)); area((0, -9, 3.6), (0, -7, 0), 1.2, 60, (0.35, 0.55, 1)); area((0, -13, 3.6), (0, -11, 0), 1.2, 50, (0.35, 0.55, 1))
    def go(f): t = f / 84; look((0.55 - 0.5 * ease(t), -10.4 + 5.3 * (t * 0.7 + 0.3 * ease(t)), 1.25 + 0.4 * t), (0, 0, 1.72 - 0.1 * (1 - t)), 34, 1.6, None, 0.02 * (1 - t)); hub.rotation_euler = (0, 1.6 * t, 0)
    return go
def frame_close():
    root, hub = vault_door()
    pivot = bpy.data.objects.new("hinge", None); sc.collection.objects.link(pivot); pivot.location = (-1.6, 0.1, 1.75); root.parent = pivot; root.location = (1.6, -0.1, 0)
    wall = box((14, 0.6, 8), (0, 0.42, 3)); hole = cyl(1.52, 3, (0, 0.4, 1.75), (math.pi / 2, 0, 0), 160); hole.hide_render = True
    m = wall.modifiers.new("h", "BOOLEAN"); m.object = hole; m.operation = "DIFFERENCE"; use(wall, mat("wall", (0.09, 0.10, 0.12), 0, 0.7, 0.5, 9, vary=0.15), 0, False)
    use(ring(1.62, 0.10, (0, 0.10, 1.75), (math.pi / 2, 0, 0)), STEEL)
    use(box((14, 20, 0.2), (0, -8, -0.1)), mat("floor", (0.02, 0.022, 0.028), 0, 0.2, 0.10, 3, coat=0.4, vary=0.10), 0, False)
    room = box((6, 5, 5), (0, 3.3, 2.2)); room.data.flip_normals(); use(room, mat("in", (0.7, 0.5, 0.25), 0.2, 0.5), 0, False)
    inside = area((0, 5.0, 2.2), (0, 0, 1.6), 3.2, 1500, (1, 0.66, 0.30)); area((1.8, -4.6, 4.2), (0, 0, 1.7), 1.2, 60, (0.55, 0.72, 1)); area((-4.5, -3.5, 2), (0, 0, 1.7), 0.8, 45, (0.5, 0.7, 1))
    def go(f): t = f / 72; a = 1 - ease(min(1, t / 0.78)) ** 1.4; pivot.rotation_euler = (0, 0, -1.35 * a); hub.rotation_euler = (0, 3.4 * ease((t - 0.62) / 0.4), 0); look((0.7 - 0.3 * t, -6.3 + 0.9 * t, 1.55), (-0.05, 0, 1.72), 42, 2.8, 6.0)
    return go
def coin_mesh(m=GOLD):
    parts = [cyl(0.5, 0.055, v=128)]; use(parts[0], m, 0.008); rim = ring(0.475, 0.022, (0, 0, 0.028)); r2 = ring(0.475, 0.022, (0, 0, -0.028))
    for s in (1, -1):
        for i in range(48): a = i * math.tau / 48; o = cyl(0.012, 0.012, (0.42 * math.cos(a), 0.42 * math.sin(a), 0.03 * s), v=10); parts.append(o)
        st = ring(0.2, 0.024, (0, 0, 0.03 * s)); parts.append(st); parts.append(box((0.46, 0.05, 0.03), (0, 0.05, 0.03 * s), (0, 0, 0.42))); parts.append(box((0.46, 0.05, 0.03), (0, -0.06, 0.03 * s), (0, 0, 0.42)))
    for o in parts[1:] + [rim, r2]: use(o, m)
    bpy.ops.object.select_all(action="DESELECT")
    for o in parts + [rim, r2]: o.select_set(True)
    bpy.context.view_layer.objects.active = parts[0]
    bpy.ops.object.convert(target="MESH"); bpy.ops.object.join(); return bpy.context.object
def frame_coins():
    base = coin_mesh(); base.hide_render = True; coins = []
    for i in range(130):
        o = bpy.data.objects.new("c%d" % i, base.data); sc.collection.objects.link(o); d = random.uniform(-3.2, 9)
        coins.append((o, random.uniform(-1, 1) * (3.0 + 0.42 * (d + 4)), d, random.uniform(-6, 13), [random.uniform(0, 6.28) for _ in range(3)], [random.uniform(-3.4, 3.4) for _ in range(3)], random.uniform(2.1, 3.1)))
    area((-5, -2, 5), (0, 2, 0), 2.5, 900, (1, 0.93, 0.82)); area((6, 5, 3), (0, 2, 0), 2, 1300, (1, 0.72, 0.42)); area((0, 9, -5), (0, 1, 0), 4, 500, (0.4, 0.6, 1)); area((0, -7.5, 5), (0, 2, 0), 3, 240)
    def go(f):
        t = f / FPS; look((0.4 * math.sin(t * .6), -7, 0.2), (0, 2, 0), 50, 0.9, 7.6)
        for o, x, y, z, r0, w, v in coins: zz = z - v * t; zz = (zz + 6.5) % 19 - 6.5; o.location = (x, y, zz); o.rotation_euler = [a + b * t for a, b in zip(r0, w)]
    return go
def note_texture(path):
    from PIL import Image, ImageDraw, ImageFont
    im = Image.new("RGB", (2048, 880), (196, 205, 184)); d = ImageDraw.Draw(im)
    for k in range(46):
        pts = [(x, 440 + (330 - k * 7) * math.sin(x / 2048 * math.tau * (2 + k % 5) + k * 0.31) * 0.95) for x in range(0, 2049, 8)]; d.line(pts, fill=(120, 146, 122), width=2)
    for r in (34, 50, 62): d.rectangle([r, r, 2048 - r, 880 - r], outline=(48, 74, 58), width=6)
    for k in range(60): a = k * math.tau / 60; d.ellipse([1024 + 150 * math.cos(a) - 130, 440 + 150 * math.sin(a) - 130, 1024 + 150 * math.cos(a) + 130, 440 + 150 * math.sin(a) + 130], outline=(58, 88, 68), width=2)
    d.ellipse([1024 - 170, 270, 1024 + 170, 610], fill=(196, 205, 184), outline=(40, 64, 50), width=8)
    try: big = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSerif-Bold.ttf", 170); mid = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSerif-Bold.ttf", 70)
    except OSError: big = mid = ImageFont.load_default(120)
    for x, y in ((300, 230), (1748, 230), (300, 650), (1748, 650)): d.text((x, y), "1000", font=big, fill=(36, 60, 46), anchor="mm")
    d.text((1024, 440), "PLAY", font=mid, fill=(36, 60, 46), anchor="mm"); d.text((1024, 130), "PLAY MONEY", font=mid, fill=(36, 60, 46), anchor="mm"); d.text((1024, 750), "ONE THOUSAND", font=mid, fill=(36, 60, 46), anchor="mm"); im.save(path)
def frame_still():
    p = os.path.abspath("note.png"); note_texture(p); img = bpy.data.images.load(p)
    m = bpy.data.materials.new("note"); m.use_nodes = True; nt = m.node_tree; b = nt.nodes["Principled BSDF"]; b.inputs["Roughness"].default_value = 0.75; tx = nt.nodes.new("ShaderNodeTexImage"); tx.image = img; nt.links.new(tx.outputs[0], b.inputs["Base Color"])
    paper = mat("paper", (0.62, 0.66, 0.58), 0, 0.85); band = mat("band", (0.75, 0.16, 0.06), 0, 0.6, 0.05, 40)
    for layer in range(34):
        bpy.ops.mesh.primitive_grid_add(x_subdivisions=28, y_subdivisions=8, size=1); o = bpy.context.object; o.scale = (2.33 + random.uniform(-.012, .012), 1.0 + random.uniform(-.01, .01), 1); o.location = (random.uniform(-.014, .014), random.uniform(-.014, .014), 0.012 + layer * 0.0135); o.rotation_euler = (0, 0, random.uniform(-.008, .008))
        for v in o.data.vertices: e = max(0, abs(v.co.x) - 0.33); v.co.z = e * e * (0.55 + 0.2 * random.random()) * (layer / 34) * (1 if v.co.x > 0 else .7) + random.uniform(-.0012, .0012)
        s = o.modifiers.new("s", "SOLIDIFY"); s.thickness = 0.006; use(o, m if layer == 33 else paper)
        if layer == 33 and not o.data.uv_layers: o.data.uv_layers.new()
    use(box((0.42, 1.05, 0.50), (0, 0, 0.24)), band, 0.012)
    use(box((30, 30, 0.2), (0, 0, -0.1)), mat("table", (0.022, 0.02, 0.02), 0, 0.42, 0.35, 14, vary=0.16), 0, False)
    area((-1.2, 1.6, 5.2), (0, 0, 0.2), 0.5, 230, (1, 0.90, 0.74)); area((3.5, 2.5, 1.0), (0, 0, 0.3), 0.8, 34, (0.4, 0.62, 1)); area((-2.5, -5.5, 1.3), (0, 0, 0.2), 1.6, 42, (1, 0.86, 0.7))
    def go(f): t = f / 120; a = -1.95 + 0.42 * t; r = 5.0 - 0.5 * t; look((r * math.cos(a), r * math.sin(a), 1.75 - 0.15 * t), (0, 0, 0.26), 62, 1.4, r - 0.35)
    return go
def frame_key():
    k = []; R = ring(0.36, 0.085, (-1.35, 0, 0.09)); R.scale = (1, 1.12, .8); k += [R, cyl(0.085, 1.9, (-0.06, 0, 0.09), (0, math.pi / 2, 0), 48), ring(0.10, 0.035, (-0.86, 0, 0.09), (0, math.pi / 2, 0)), ring(0.10, 0.03, (-0.72, 0, 0.09), (0, math.pi / 2, 0)), ring(0.095, 0.028, (0.50, 0, 0.09), (0, math.pi / 2, 0))]
    k += [box((0.13, 0.42, 0.075), (0.80, 0.24, 0.09)), box((0.10, 0.26, 0.075), (0.62, 0.18, 0.09)), box((0.05, 0.12, 0.075), (0.80, 0.50, 0.09))]
    for o in k: use(o, BRASS, 0.012 if len(o.data.vertices) < 20 else 0)
    use(box((40, 40, 0.2), (0, 0, -0.1)), mat("table", (0.012, 0.012, 0.014), 0, 0.22, 0.12, 9, coat=0.5, vary=0.10), 0, False)
    area((1.2, 2.6, 1.9), (0, 0, 0), 0.9, 95, (1, 0.80, 0.55)); area((-3.2, 0.6, 1.5), (0, 0, 0.1), 0.5, 60, (0.42, 0.66, 1)); area((0.4, -1.4, 3.6), (0, 0, 0), 1.2, 46, (1, 0.93, 0.85))
    def go(f): t = f / 84; look((-1.5 + 1.5 * t, -3.3 + 0.35 * t, 1.75 - 0.25 * t), (-0.36 + 0.22 * t, 0.06, 0.06), 52, 0.9, None, 0.16 - 0.10 * t)
    return go
def frame_screens():
    from PIL import Image, ImageDraw
    def chart(seed, w=960, h=560):
        rr = random.Random(seed); im = Image.new("RGB", (w, h), (3, 6, 10)); d = ImageDraw.Draw(im)
        for i in range(8): d.line([0, 40 + i * 66, w, 40 + i * 66], fill=(14, 24, 34))
        v = rr.uniform(.45, .7) * h; crash = seed % 3 == 0
        for i in range(56):
            o = v; v += rr.uniform(-20, 19) + (26 if crash and i > 40 else 0); v = max(50, min(h - 50, v)); x = 18 + i * 16.6; col = (232, 66, 44) if v > o else (40, 200, 130)
            d.line([x + 5, min(o, v) - rr.uniform(4, 24), x + 5, max(o, v) + rr.uniform(4, 24)], fill=col, width=2); d.rectangle([x, min(o, v), x + 10, max(o, v) + 2], fill=col)
        for i in range(12): d.rectangle([w - 90, 30 + i * 42, w - 90 + rr.uniform(20, 76), 44 + i * 42], fill=(60, 120, 170))
        return im
    n = 0
    for row in range(3):
        for col in range(5):
            p = os.path.abspath("s%d.png" % n); chart(n).save(p); m = bpy.data.materials.new("s"); m.use_nodes = True; nt = m.node_tree; b = nt.nodes["Principled BSDF"]; b.inputs["Base Color"].default_value = (0, 0, 0, 1); b.inputs["Roughness"].default_value = .2; tx = nt.nodes.new("ShaderNodeTexImage"); tx.image = bpy.data.images.load(p); nt.links.new(tx.outputs[0], b.inputs["Emission Color"]); b.inputs["Emission Strength"].default_value = 3.2
            a = (col - 2) * 0.30; x, y = 5.2 * math.sin(a), 5.2 * math.cos(a) - 5.2; z = 0.75 + row * 0.98
            bpy.ops.mesh.primitive_plane_add(size=1, location=(x, y - 0.03, z), rotation=(math.pi / 2, 0, -a)); s = bpy.context.object; s.scale = (1.44, 0.84, 1); use(s, m, 0, False)
            use(box((1.52, 0.05, 0.92), (x, y + 0.012, z), (0, 0, -a)), DARK, 0.012, False); n += 1
    use(box((9, 3, 0.1), (0, -1.9, 0.12)), mat("desk", (0.015, 0.015, 0.018), 0, 0.14, 0.06, 6, coat=0.6, vary=0.06), 0.01, False)
    for i in range(3): use(box((0.95, 0.34, 0.03), (-1.6 + i * 1.6, -2.1, 0.19)), DARK, 0.01, False)
    area((0, -4, 4), (0, -1, 0.5), 2, 16, (0.5, 0.7, 1))
    def go(f): t = f / 84; look((-2.4 + 2.5 * t, -4.6 + 0.5 * t, 1.15 + 0.15 * t), (0.1 + 0.5 * t, 0, 1.55), 42, 0.7, 4.3 - 0.4 * t, -0.03)
    return go
def frame_chair():
    leather = mat("leather", (0.016, 0.013, 0.012), 0, 0.36, 0.35, 26, coat=0.25, vary=0.08)
    def pad(size, at, rot=(0, 0, 0), b=0.09): o = box(size, at, rot); use(o, leather); o.modifiers.clear(); q = o.modifiers.new("b", "BEVEL"); q.width = b; q.segments = 6; s = o.modifiers.new("s", "SUBSURF"); s.render_levels = 2; return o
    pad((1.06, 0.26, 1.35), (0, 0, 1.35), (0.10, 0, 0)); pad((0.92, 0.22, 0.40), (0, 0.07, 2.12), (0.12, 0, 0)); pad((1.1, 1.0, 0.24), (0, 0.55, 0.72))
    for s in (-1, 1): pad((0.17, 0.85, 0.13), (s * 0.66, 0.5, 1.10), b=0.05); use(box((0.06, 0.08, 0.42), (s * 0.66, 0.5, 0.86)), STEEL, 0.01)
    use(cyl(0.05, 0.6, (0, 0.5, 0.34), v=32), STEEL)
    swivel = bpy.data.objects.new("sw", None); sc.collection.objects.link(swivel); swivel.location = (0, 0.5, 0)
    for o in [q for q in sc.objects if q.type == "MESH"]: o.parent = swivel; o.location.y -= 0.5
    swivel.rotation_euler = (0, 0, 0.5)
    use(box((30, 30, 0.2), (0, 0, -0.1)), mat("floor", (0.02, 0.018, 0.018), 0, 0.14, 0.05, 5, coat=0.5, vary=0.06), 0, False)
    use(box((5.0, 1.3, 0.09), (0, 2.6, 1.02)), mat("desk", (0.05, 0.024, 0.012), 0, 0.22, 0.05, 8, coat=0.5), 0.02, False)
    for x in (-3.4, 0, 3.4): use(box((0.10, 0.12, 6), (x, 5.2, 3)), DARK, 0, False)
    glass = [mat("b%d" % i, (0, 0, 0), 0, .5, emit=c, power=p) for i, (c, p) in enumerate([((1, 0.66, 0.30), 170), ((1, 0.84, 0.56), 150), ((0.40, 0.64, 1), 160), ((1, 0.26, 0.10), 170)])]
    for b in range(26):
        x, y, w, h = random.uniform(-26, 26), random.uniform(26, 62), random.uniform(2.5, 5), random.uniform(5, 21); use(box((w, 2, h), (x, y, h / 2 - 5)), mat("bl%d" % b, (0.006, 0.008, 0.012), 0, .6), 0, False)
        for _ in range(int(h * 2.2)): use(box((0.10, 0.02, 0.13), (x + random.uniform(-.45, .45) * w, y - 1.03, random.uniform(0, 1) * h - 5)), random.choice(glass[:3] + glass[:2] + glass[:1] + [glass[3]] if random.random() < .3 else glass[:2]), 0, False)
    area((-4, 4.4, 4.2), (0, 0, 1.4), 2.4, 130, (0.45, 0.65, 1)); area((3.0, 1.8, 2.6), (0, 0.3, 1.6), 0.8, 150, (1, 0.62, 0.30)); area((-3.2, -1.2, 3.2), (0, 0.2, 1.5), 1.2, 60, (0.45, 0.65, 1)); area((0, -5, 4.5), (0, 0, 1), 2, 40)
    def go(f): t = f / 90; look((-1.15 + 1.0 * t, -4.8 + 0.8 * t, 1.55), (0.0, 0.4, 1.62), 45, 0.8, 4.7 - 0.8 * t)
    return go
go = {"vault": frame_vault, "close": frame_close, "coins": frame_coins, "still": frame_still, "key": frame_key, "screens": frame_screens, "chair": frame_chair}[shot]()
sc.render.engine = "CYCLES"; cy = sc.cycles; cy.device = "CPU"; cy.samples = SPP; cy.use_adaptive_sampling = True; cy.adaptive_threshold = 0.04; cy.use_denoising = True; cy.denoiser = "OPENIMAGEDENOISE"; cy.max_bounces = 6; cy.diffuse_bounces = 2; cy.glossy_bounces = 4; cy.transmission_bounces = 2; cy.sample_clamp_indirect = 6; cy.caustics_reflective = False; cy.caustics_refractive = False
sc.render.resolution_x = W; sc.render.resolution_y = W * 9 // 16; sc.render.use_persistent_data = True; sc.render.image_settings.file_format = "JPEG"; sc.render.image_settings.quality = 95
sc.view_settings.view_transform = "AgX"; sc.view_settings.look = "AgX - Medium High Contrast"
os.makedirs("out/" + shot, exist_ok=True)
import time
for f in range(first, last, STEP):
    t = time.time(); go(f); sc.frame_set(1); sc.render.filepath = os.path.abspath(f"out/{shot}/{f:04d}.jpg"); bpy.ops.render.render(write_still=True); print("FRAME", shot, f, round(time.time() - t, 1), flush=True)
