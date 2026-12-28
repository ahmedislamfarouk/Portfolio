"""Builds the drone, its small copy and the medal. Run: blender -b -P models/build.py -- <out dir>
Blender is Z up with the drone's nose at -Y, which glTF turns into Y up, nose at +Z."""
import bpy, bmesh, math, sys, os
from mathutils import Vector, Matrix
from mathutils.bvhtree import BVHTree

OUT = sys.argv[sys.argv.index('--') + 1]
TAU = math.tau


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def mat(name, color, rough=0.5, metal=0.0, emit=None):
    m = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    m.use_nodes = True
    b = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    h = [int(color[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    lin = [c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4 for c in h]
    b.inputs['Base Color'].default_value = (*lin, 1)
    b.inputs['Roughness'].default_value = rough
    b.inputs['Metallic'].default_value = metal
    if emit:
        b.inputs['Emission Color'].default_value = (*lin, 1)
        b.inputs['Emission Strength'].default_value = emit
    return m


def obj(name, verts, faces, material, smooth=38):
    me = bpy.data.meshes.new(name)
    me.from_pydata(verts, [], faces)
    me.validate()
    bm = bmesh.new()
    bm.from_mesh(me)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me)
    bm.free()
    o = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(o)
    me.materials.append(material)
    shade(o, smooth)
    return o


def shade(o, angle=38):
    o.data.shade_smooth()
    if angle:
        o.data.set_sharp_from_angle(angle=math.radians(angle))


def lathe(name, profile, material, seg=64, at=(0, 0, 0), axis='z', closed=False, smooth=38):
    """profile: list of (radius, height)."""
    v, f, n = [], [], len(profile)
    for s in range(seg):
        a = TAU * s / seg
        for r, h in profile:
            p = (r * math.cos(a), r * math.sin(a), h)
            if axis == 'y':  # points out of the nose
                p = (p[0], -p[2], p[1])
            v.append((p[0] + at[0], p[1] + at[1], p[2] + at[2]))
    for s in range(seg):
        t = (s + 1) % seg
        for i in range(n if closed else n - 1):
            j = (i + 1) % n
            f.append((s * n + i, t * n + i, t * n + j, s * n + j))
    return obj(name, v, f, material, smooth)


def bevel(o, width=0.01, seg=3):
    m = o.modifiers.new('b', 'BEVEL')
    m.width, m.segments, m.limit_method, m.angle_limit = width, seg, 'ANGLE', math.radians(40)
    apply(o)
    shade(o)
    return o


def apply(o):
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(o.evaluated_get(dg))
    o.modifiers.clear()
    o.data = me


def box(name, size, at, material, b=0.01, seg=3):
    x, y, z = (s / 2 for s in size)
    v = [(sx * x + at[0], sy * y + at[1], sz * z + at[2]) for sx in (-1, 1) for sy in (-1, 1) for sz in (-1, 1)]
    f = [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)]
    o = obj(name, v, f, material)
    return bevel(o, b, seg) if b else o


def spow(x, e):
    return math.copysign(abs(x) ** e, x)


def sweep(name, pts, radii, material, seg=20, flat=0.6, square=1.0):
    """Tapered tube through pts; flat squashes it vertically, square below 1 makes the section boxier."""
    pts = [Vector(p) for p in pts]
    v, f = [], []
    for i, p in enumerate(pts):
        d = (pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]).normalized()
        side = d.cross(Vector((0, 0, 1))).normalized()
        up = side.cross(d).normalized()
        for s in range(seg):
            a = TAU * s / seg
            v.append(tuple(p + side * spow(math.cos(a), square) * radii[i] + up * spow(math.sin(a), square) * radii[i] * flat))
    for i in range(len(pts) - 1):
        for s in range(seg):
            t = (s + 1) % seg
            f.append((i * seg + s, i * seg + t, (i + 1) * seg + t, (i + 1) * seg + s))
    f.append(tuple(range(seg)))
    f.append(tuple(range((len(pts) - 1) * seg, len(pts) * seg)))
    return obj(name, v, f, material, 50)


def text(name, body, size, depth, material, at=(0, 0, 0), rot=(0, 0, 0), bev=0.0, spacing=1.0, font=None):
    c = bpy.data.curves.new(name, 'FONT')
    c.body, c.size, c.extrude, c.bevel_depth, c.align_x, c.align_y = body, size, depth, bev, 'CENTER', 'CENTER'
    c.space_character = spacing
    c.resolution_u = 6
    font = font or os.environ.get('FONT')
    if font:
        c.font = bpy.data.fonts.load(font, check_existing=True)
    o = bpy.data.objects.new(name, c)
    bpy.context.scene.collection.objects.link(o)
    o.location, o.rotation_euler = at, rot
    bpy.context.view_layer.update()
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(o.evaluated_get(dg))
    me.transform(o.matrix_world)
    bpy.data.objects.remove(o)
    n = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(n)
    me.materials.clear()
    me.materials.append(material)
    shade(n, 30)
    return n


def join(name, parts, origin=(0, 0, 0)):
    bpy.ops.object.select_all(action='DESELECT')
    for p in parts:
        p.select_set(True)
    bpy.context.view_layer.objects.active = parts[0]
    bpy.ops.object.join()
    o = bpy.context.view_layer.objects.active
    o.name = o.data.name = name
    o.data.transform(Matrix.Translation(-Vector(origin)))
    o.location = origin
    return o


def export(path, colours=False):
    bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, path), export_format='GLB', export_apply=True,
                              export_yup=True, export_texcoords=False, export_vertex_color='ACTIVE' if colours else 'NONE', export_animations=False)
    print(path, sum(len(p.vertices) - 2 for o in bpy.data.objects if o.type == 'MESH' for p in o.data.polygons), 'tris')


# ---------------------------------------------------------------- drone

# One row per station from nose (-Y) to tail: y, half width, then heights of top, shoulder, belt, chin and belly
HULL = [(-0.668, 0.07, 0.044, 0.038, 0.012, -0.014, -0.022), (-0.625, 0.128, 0.076, 0.062, 0.014, -0.038, -0.05),
        (-0.5, 0.174, 0.112, 0.09, 0.018, -0.068, -0.086), (-0.32, 0.206, 0.148, 0.114, 0.02, -0.088, -0.108),
        (-0.1, 0.216, 0.172, 0.126, 0.022, -0.094, -0.116), (0.14, 0.204, 0.176, 0.126, 0.022, -0.09, -0.112),
        (0.36, 0.174, 0.158, 0.112, 0.024, -0.076, -0.096), (0.54, 0.132, 0.132, 0.096, 0.03, -0.05, -0.066), (0.7, 0.082, 0.11, 0.084, 0.04, -0.008, -0.018)]


def hull(up, paint, levels=3):
    """The body as a coarse cage with sharp character lines, smoothed. paint(i, j) names the panel each cage face belongs to."""
    v, f, slots, mats, sharp = [], [], [], [], []
    for y, w, top, sh, belt, chin, low in HULL:
        z0, z1 = (top, sh) if up > 0 else (low, chin)
        half = [(w, belt), (w * 0.93, z1), (w * 0.5, z0 - 0.006 * up), (0, z0)]
        v += [(x, y, z) for x, z in half] + [(-x, y, z) for x, z in half[2::-1]]
    def face(q, m):
        f.append(q)
        if m not in mats:
            mats.append(m)
        slots.append(mats.index(m))
    n = len(HULL)
    for i in range(n - 1):
        for j in range(6):
            face((i * 7 + j, i * 7 + j + 1, i * 7 + 8 + j, i * 7 + 7 + j), paint(i, min(j, 5 - j)))
        sharp += [((i * 7 + j, i * 7 + 7 + j), c) for j, c in ((1, 0.75), (5, 0.75), (2, 0.35), (4, 0.35))]
    for e, i in ((0, 0), ((n - 1) * 7, n - 2)):
        face((e, e + 1, e + 5, e + 6), paint(i, 0))
        face((e + 1, e + 2, e + 4, e + 5), paint(i, 1))
        face((e + 2, e + 3, e + 4), paint(i, 2))
        sharp += [((e + j, e + j + 1), 0.55) for j in range(6)]
    me = bpy.data.meshes.new('hull')
    me.from_pydata(v, [], f)
    bm = bmesh.new()
    bm.from_mesh(me)
    bm.verts.ensure_lookup_table()
    crease = bm.edges.layers.float.new('crease_edge')
    for (p, q), c in sharp:
        bm.edges.get((bm.verts[p], bm.verts[q]))[crease] = c
    for fc, m in zip(bm.faces, slots):
        fc.material_index = m
        fc.smooth = True
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    if sum(fc.normal.z * up * fc.calc_area() for fc in bm.faces) < 0:
        bmesh.ops.reverse_faces(bm, faces=bm.faces)
    bm.to_mesh(me)
    bm.free()
    for m in mats:
        me.materials.append(m)
    o = bpy.data.objects.new('hull', me)
    bpy.context.scene.collection.objects.link(o)
    m = o.modifiers.new('s', 'SUBSURF')
    m.levels = levels
    apply(o)
    return o


def panels(o, liner, gap=0.0022, thick=0.006):
    """Cuts a smooth hull into separate panels with real gaps over a dark liner."""
    out = []
    for k, m in enumerate(o.data.materials):
        bm = bmesh.new()
        bm.from_mesh(o.data)
        bmesh.ops.delete(bm, geom=[fc for fc in bm.faces if fc.material_index != k], context='FACES')
        rim = bmesh.ops.inset_region(bm, faces=bm.faces[:], thickness=gap, use_boundary=True, use_even_offset=True)['faces']
        bmesh.ops.delete(bm, geom=rim, context='FACES')
        for fc in bm.faces:
            fc.material_index = 0
        me = bpy.data.meshes.new('panel')
        bm.to_mesh(me)
        bm.free()
        me.materials.append(m)
        q = bpy.data.objects.new('panel', me)
        bpy.context.scene.collection.objects.link(q)
        s = q.modifiers.new('s', 'SOLIDIFY')
        s.thickness, s.offset = thick, -1
        apply(q)
        shade(q, 42)
        out.append(q)
    bm = bmesh.new()
    bm.from_mesh(o.data)
    bmesh.ops.delete(bm, geom=[fc for fc in bm.faces if not -0.625 < fc.calc_center_median().y < 0.665], context='FACES')
    bm.normal_update()
    for vt in bm.verts:
        vt.co -= vt.normal * (thick + 0.001)
    bm.to_mesh(o.data)
    bm.free()
    o.data.materials.clear()
    o.data.materials.append(liner)
    for pl in o.data.polygons:
        pl.material_index = 0
    d = o.modifiers.new('d', 'DECIMATE')
    d.ratio = 0.3
    s = o.modifiers.new('s', 'SOLIDIFY')
    s.thickness, s.offset = 0.003, -1
    apply(o)
    shade(o, 60)
    return [*out, o]


def bake_shading():
    """Ambient occlusion per part, stored in vertex colours. Parts are baked alone because they come apart on screen."""
    s = bpy.context.scene
    s.render.engine = 'CYCLES'
    s.cycles.device, s.cycles.samples = 'CPU', 48
    s.render.bake.target = 'VERTEX_COLORS'
    s.world = s.world or bpy.data.worlds.new('w')
    s.world.light_settings.distance = 0.16
    meshes = [o for o in bpy.data.objects if o.type == 'MESH' and not o.name.startswith('dc')]
    for o in meshes:
        o.data.color_attributes.new('Color', 'BYTE_COLOR', 'CORNER')
        o.data.color_attributes.active_color_index = 0
        for q in bpy.data.objects:
            q.hide_render = q is not o
        bpy.ops.object.select_all(action='DESELECT')
        o.select_set(True)
        bpy.context.view_layer.objects.active = o
        bpy.ops.object.bake(type='AO')


def drone():
    reset()
    pearl = mat('pearl', '#d9dee6', 0.34)
    graphite = mat('graphite', '#23272f', 0.46, 0.35)
    carbon = mat('carbon', '#1b1f27', 0.38, 0.25)
    rubber = mat('rubber', '#0c0e12', 0.8)
    steel = mat('steel', '#b9c0ca', 0.26, 1.0)
    dark = mat('gunmetal', '#4a505b', 0.34, 1.0)
    red = mat('red', '#d3132f', 0.3)
    pcb = mat('pcb', '#0b3a8a', 0.45)
    gold = mat('gold', '#e8b64a', 0.28, 1.0)
    copper = mat('copper', '#c26a35', 0.35, 1.0)
    glass = mat('glass', '#05070c', 0.05, 0.0)
    coat = mat('coating', '#274a9e', 0.08, 0.6)
    lamp = mat('lamp', '#fff1d6', 0.4, 0, 3)
    lampr = mat('lamp_red', '#ff2a3c', 0.4, 0, 3)

    def paint_top(i, j):
        if i < 2:
            return pearl if j == 2 and i == 1 else glass
        if j == 0:
            return graphite
        if j == 2:
            return graphite
        return red if i == 6 else pearl

    smooth = hull(1, paint_top)
    skin = BVHTree.FromPolygons([v.co.copy() for v in smooth.data.vertices], [tuple(p.vertices) for p in smooth.data.polygons])

    def on_top(x, y):
        return skin.ray_cast(Vector((x, y, 1)), Vector((0, 0, -1)))[0].z

    def stand(o, at, toward):
        """Turns a part built along +Z to face `toward` and sets it down at `at`."""
        o.data.transform(Matrix.Translation(at) @ Vector(toward).to_track_quat('Z', 'Y').to_matrix().to_4x4())
        return o

    def decal(body, size, x, y, material, turn=0.0):
        t = text('dc', body, size, 0, material, rot=(0, 0, turn))
        bm = bmesh.new()
        bm.from_mesh(t.data)
        bmesh.ops.triangulate(bm, faces=bm.faces)
        bmesh.ops.subdivide_edges(bm, edges=[e for e in bm.edges if e.calc_length() > 0.012], cuts=2)
        bmesh.ops.triangulate(bm, faces=bm.faces)
        for vt in bm.verts:
            vt.co.x += x
            vt.co.y += y
            vt.co.z = on_top(vt.co.x, vt.co.y) + 0.0007
        bm.normal_update()
        if sum(fc.normal.z for fc in bm.faces) < 0:
            bmesh.ops.reverse_faces(bm, faces=bm.faces)
        bm.to_mesh(t.data)
        bm.free()
        return t

    decals = [decal('SKYVISION', 0.043, 0, 0.25, pearl), decal('01', 0.07, -0.142, 0.04, graphite, -math.pi / 2), decal('01', 0.07, 0.142, 0.04, graphite, math.pi / 2)]
    extras = []
    for sx in (-1, 1):
        # Two cameras behind the visor glass
        hit, nrm, *_ = skin.ray_cast(Vector((sx * 0.082, -1, 0.04)), Vector((0, 1, 0)))
        extras.append(stand(lathe('ey', [(0.0, 0.003), (0.008, 0.0028), (0.0135, 0.0012), (0.015, 0.002), (0.0185, 0.0026), (0.0205, 0.0014), (0.021, -0.004)], glass, 40), hit, nrm))
        extras.append(stand(lathe('er', [(0.0158, 0.0022), (0.0176, 0.0032), (0.0192, 0.0024)], steel, 40), hit, nrm))
        # Cooling slats in the flank
        for k in range(7):
            y = 0.0 + 0.028 * k
            hit, nrm, *_ = skin.ray_cast(Vector((sx, y, 0.076)), Vector((-sx, 0, 0)))
            sl = box('sl', (0.05, 0.011, 0.008), (0, 0, 0), rubber, 0.003, 2)
            sl.data.transform(Matrix.Translation(hit) @ Vector(nrm).to_track_quat('Z', 'X').to_matrix().to_4x4() @ Matrix.Rotation(math.pi / 2, 4, 'Z'))
            extras.append(sl)
        for x, y in ((0.086, -0.42), (0.168, -0.2), (0.16, 0.24), (0.1, 0.5)):
            hit, nrm, *_ = skin.ray_cast(Vector((sx * x, y, 1)), Vector((0, 0, -1)))
            extras.append(stand(lathe('sc', [(0, 0.0006), (0.0035, 0.0006), (0.004, 0.0018), (0.0068, 0.0018), (0.0075, 0.0008), (0.0078, -0.003)], dark, 18), hit, nrm))
        # Antennas
        extras.append(sweep('an', [(sx * 0.07, 0.6, 0.1), (sx * 0.088, 0.66, 0.19), (sx * 0.112, 0.735, 0.3)], [0.02, 0.016, 0.009], graphite, 18, 0.3))
        extras.append(sweep('at', [(sx * 0.1085, 0.724, 0.284), (sx * 0.1135, 0.74, 0.306)], [0.0108, 0.009], red, 18, 0.34))
        extras.append(sweep('tl', [(sx * 0.02, 0.7065, 0.074), (sx * 0.045, 0.705, 0.073), (sx * 0.062, 0.699, 0.071)], [0.005, 0.005, 0.004], lampr, 10, 0.8))
    # Laser scanner on the spine
    z = on_top(0, -0.14) - 0.006
    extras += [lathe('l0', [(0.088, 0), (0.088, 0.008), (0.08, 0.016), (0.07, 0.018)], graphite, 72, (0, -0.14, z)),
               lathe('l1', [(0.07, 0.016), (0.0715, 0.02), (0.0715, 0.05), (0.07, 0.054)], glass, 72, (0, -0.14, z)),
               lathe('l2', [(0.0722, 0.05), (0.0735, 0.052), (0.0735, 0.057), (0.0722, 0.059)], red, 72, (0, -0.14, z)),
               lathe('l3', [(0.0735, 0.058), (0.0735, 0.068), (0.069, 0.075), (0.05, 0.078), (0.046, 0.074), (0, 0.0745)], dark, 72, (0, -0.14, z))]
    extras += [box('lf', (0.004, 0.142 * math.cos(math.asin(min(0.98, abs(k) * 0.0125 / 0.071))), 0.004), (0.0125 * k, -0.14, z + 0.0772), graphite, 0) for k in range(-3, 4)]
    join('shell_top', [*panels(smooth, rubber), *extras])

    belly = hull(-1, lambda i, j: glass if i < 1 else graphite if j == 0 else carbon, 2)
    under = [lathe('bl', [(0, -0.128), (0.05, -0.128), (0.056, -0.122), (0.056, -0.1)], glass, 40, (0, 0.16, 0)),
             lathe('bl', [(0.058, -0.1), (0.058, -0.124), (0.068, -0.124), (0.074, -0.1)], dark, 40, (0, 0.16, 0))]
    for k in range(6):
        under.append(box('uv', (0.15, 0.01, 0.012), (0, 0.3 + 0.026 * k, -0.1 + 0.006 * k), rubber, 0.004, 2))
    join('shell_bottom', [*panels(belly, rubber), *under])

    # Flight computer
    plate = box('p', (0.33, 0.74, 0.014), (0, 0.02, 0.0), pcb, 0.005, 2)
    sink = [box('h', (0.17, 0.009, 0.055), (0, -0.2 + 0.021 * i, 0.05), steel, 0.002, 2) for i in range(11)]
    base = box('hb', (0.2, 0.25, 0.018), (0, -0.095, 0.016), steel, 0.005, 2)
    chips = [box('c', s, p, rubber, 0.003, 2) for s, p in [
        ((0.085, 0.085, 0.018), (-0.09, 0.13, 0.016)), ((0.05, 0.09, 0.015), (0.015, 0.13, 0.015)),
        ((0.05, 0.09, 0.015), (0.085, 0.13, 0.015)), ((0.05, 0.05, 0.013), (-0.11, 0.25, 0.014)),
        ((0.1, 0.045, 0.028), (0.06, 0.29, 0.021)), ((0.045, 0.045, 0.013), (0.12, -0.28, 0.014)), ((0.045, 0.07, 0.013), (-0.12, -0.28, 0.014))]]
    pads = [box('g', (0.009, 0.026, 0.005), (-0.13 + 0.0165 * i, 0.375, 0.009), gold, 0) for i in range(17)]
    pads += [box('g', (0.016, 0.006, 0.01), (sx * 0.15, -0.2 + 0.03 * i, 0.011), gold, 0) for sx in (-1, 1) for i in range(16)]
    posts = [lathe('s', [(0, -0.05), (0.012, -0.05), (0.012, 0.018), (0.017, 0.018), (0.017, 0.026), (0, 0.026)], gold, 16, (x, y, 0))
             for x in (-0.14, 0.14) for y in (-0.32, 0.36)]
    join('board', [plate, *sink, base, *chips, *pads, *posts])

    pack = box('bt', (0.25, 0.54, 0.066), (0, 0.06, -0.068), rubber, 0.02, 4)
    band = box('bd', (0.254, 0.1, 0.07), (0, -0.08, -0.068), red, 0.02, 4)
    cells = [box('ce', (0.036, 0.01, 0.01), (-0.066 + 0.044 * i, 0.332, -0.055), lamp, 0.003, 2) for i in range(4)]
    join('battery', [pack, band, *cells])

    # Camera on a three-axis gimbal. The lens faces -Y.
    cy, cz, d = -0.74, -0.09, 0.1
    at = (0, cy, cz)
    mount = lathe('mo', [(0, 0.02), (0.05, 0.02), (0.055, 0.012), (0.055, -0.028), (0.05, -0.034), (0, -0.034)], dark, 48, (0, -0.56, -0.07))
    yoke = sweep('y', [(0, -0.55, -0.1), (0.02, -0.545, -0.112), (0.09, -0.56, -0.112), (0.15, -0.61, -0.1), (0.163, -0.68, -0.092), (0.163, cy, cz)],
                 [0.024, 0.026, 0.024, 0.023, 0.025, 0.03], carbon, 18, 0.75)
    house = box('hs', (0.225, 0.19, 0.19), at, graphite, 0.05, 8)
    hinge = lathe('hi', [(0, 0.034), (0.046, 0.034), (0.054, 0.026), (0.054, -0.02), (0.05, -0.024)], dark, 48)
    hinge.data.transform(Matrix.Translation((0.146, cy, cz)) @ Matrix.Rotation(math.pi / 2, 4, 'Y'))
    cap = lathe('hc', [(0, 0.012), (0.05, 0.012), (0.056, 0.004), (0.056, -0.01)], dark, 48)
    cap.data.transform(Matrix.Translation((-0.108, cy, cz)) @ Matrix.Rotation(-math.pi / 2, 4, 'Y'))
    fins = [box('fi', (0.13, 0.006, 0.02), (0, cy + 0.03 + 0.014 * k, cz + 0.098), dark, 0.002, 1) for k in range(4)]
    barrel = lathe('ba', [(0.086, d - 0.03), (0.092, d - 0.022), (0.092, d + 0.002), (0.089, d + 0.004), (0.089, d + 0.026), (0.092, d + 0.028), (0.092, d + 0.05),
                          (0.088, d + 0.058), (0.077, d + 0.058), (0.072, d + 0.05), (0.07, d + 0.02), (0.06, d + 0.016), (0.058, d + 0.03), (0.053, d + 0.03), (0.05, d + 0.01)],
                   carbon, 84, at, 'y')
    grip = []
    for k in range(60):
        g = box('gk', (0.004, 0.02, 0.004), (0.0905, cy - d - 0.015, cz), dark, 0)
        g.data.transform(Matrix.Translation(at) @ Matrix.Rotation(TAU * k / 60, 4, 'Y') @ Matrix.Translation((0, -cy, -cz)))
        grip.append(g)
    ring = lathe('ri', [(0.0925, d + 0.034), (0.0945, d + 0.036), (0.0945, d + 0.042), (0.0925, d + 0.044)], red, 84, at, 'y')
    iris = lathe('ir', [(0.05, d + 0.01), (0.026, d + 0.002), (0.024, d - 0.004)], steel, 72, at, 'y')
    pupil = lathe('pu', [(0.026, d - 0.004), (0, d - 0.004)], glass, 48, at, 'y')
    front = lathe('fg', [(0.07, d + 0.021)] + [(0.07 * math.cos(t), d + 0.021 + 0.022 * math.sin(t)) for t in
                                              [math.pi / 2 * k / 10 for k in range(1, 11)]], coat, 72, at, 'y', smooth=0)
    front.name = front.data.name = 'lens_glass'
    join('camera', [house, mount, yoke, hinge, cap, *fins, barrel, *grip, ring, iris, pupil])

    # Four arms, each with a nacelle, a leg, a motor and a propeller
    R = 0.57
    for name, sx, sy in (('fl', 1, -1), ('fr', -1, -1), ('bl', 1, 1), ('br', -1, 1)):
        mx, my, mz = sx * 0.85, sy * 0.62, 0.085
        light = lampr if sy < 0 else lamp
        root = (sx * 0.15, sy * 0.2 + 0.02, 0.012)
        arm = sweep('a', [root, (sx * 0.255, sy * 0.256, 0.018), (sx * 0.31, sy * 0.289, 0.026), (sx * 0.45, sy * 0.375, 0.042), (sx * 0.66, sy * 0.505, 0.052), (mx, my, 0.05)],
                    [0.064, 0.062, 0.05, 0.043, 0.036, 0.04], carbon, 40, 0.62, 0.55)
        dirn = Vector((sx * 0.6, sy * 0.38, 0)).normalized()
        flat = Matrix.Rotation(math.atan2(dirn.y, dirn.x), 4, 'Z')
        hx, hy = sx * 0.265, sy * 0.262
        joint = [lathe('j', [(0, 0.052), (0.044, 0.052), (0.052, 0.045), (0.052, -0.036), (0.044, -0.043), (0, -0.043)], graphite, 48, (hx, hy, 0.02)),
                 lathe('jr', [(0.0525, 0.018), (0.0545, 0.02), (0.0545, 0.026), (0.0525, 0.028)], red if sy < 0 else steel, 48, (hx, hy, 0.02)),
                 lathe('jb', [(0.012, 0.052), (0.013, 0.057), (0.024, 0.057), (0.026, 0.052)], steel, 32, (hx, hy, 0.02)),
                 lathe('jh', [(0, 0.0535), (0.012, 0.0535)], rubber, 6, (hx, hy, 0.02), smooth=10)]
        # A raised spar with the drone's stripe, and a cable clipped along the arm
        c0, c1 = Vector((sx * 0.4, sy * 0.344, 0.0672)), Vector((sx * 0.7, sy * 0.53, 0.0752))
        spar = sweep('sp', [c0, c0.lerp(c1, 0.04), c0.lerp(c1, 0.96), c1], [0.012, 0.017, 0.0135, 0.009], red if sy < 0 else pearl, 16, 0.26, 0.5)
        edge = dirn.cross(Vector((0, 0, 1)))
        wire = sweep('wi', [Vector((sx * (0.3 + 0.1 * k), sy * (0.283 + 0.0625 * k), 0.026 + 0.0065 * k)) + edge * (0.05 - 0.0022 * k) for k in range(6)], [0.0055] * 6, rubber, 10, 1)
        clips = []
        for k in (1, 3, 5):
            cl = box('cl', (0.014, 0.104 - 0.007 * k, 0.062 - 0.004 * k), (0, 0, 0), graphite, 0.006, 2)
            cl.data.transform(Matrix.Translation((sx * (0.3 + 0.1 * k * 0.95), sy * (0.283 + 0.0625 * k * 0.95), 0.03 + 0.0062 * k * 0.9)) @ flat)
            clips.append(cl)
        pod = lathe('po', [(0, -0.074), (0.03, -0.074), (0.05, -0.066), (0.063, -0.05), (0.071, -0.02), (0.074, 0.0), (0.074, 0.008), (0.066, 0.014), (0, 0.014)], graphite, 56, (mx, my, 0.05))
        led = lathe('le', [(0.0715, -0.022), (0.0765, -0.019), (0.0775, -0.012), (0.0745, -0.006)], light, 56, (mx, my, 0.05))
        leg = sweep('fo', [(mx, my, -0.01), (mx + sx * 0.01, my, -0.09), (mx + sx * 0.03, my, -0.2), (mx + sx * 0.042, my, -0.262)], [0.034, 0.026, 0.017, 0.015], graphite, 24, 0.42, 0.7)
        foot = box('ft', (0.022, 0.07, 0.014), (mx + sx * 0.043, my, -0.266), rubber, 0.006, 3)
        join(f'arm_{name}', [arm, *joint, spar, wire, *clips, pod, led, leg, foot], (mx, my, mz))

        z0 = mz - 0.016
        coil = lathe('co', [(0.03, 0.004), (0.052, 0.006), (0.055, 0.012), (0.055, 0.034), (0.052, 0.04), (0.03, 0.042)], copper, 36, (mx, my, z0))
        bell = lathe('m', [(0.069, 0.038), (0.071, 0.04), (0.071, 0.056), (0.064, 0.066), (0.036, 0.071), (0.016, 0.073), (0.016, 0.098), (0, 0.1)], steel, 56, (mx, my, z0))
        rim = lathe('mr', [(0.06, 0.0), (0.071, 0.0), (0.0725, 0.003), (0.0725, 0.009), (0.071, 0.012), (0.06, 0.012)], steel, 56, (mx, my, z0))
        ribs = []
        for k in range(18):
            r = box('rb', (0.008, 0.0075, 0.032), (0.066, 0, 0.025), steel, 0.0015, 1)
            r.data.transform(Matrix.Translation((mx, my, z0)) @ Matrix.Rotation(TAU * k / 18, 4, 'Z'))
            ribs.append(r)
        join(f'motor_{name}', [coil, bell, rim, *ribs], (mx, my, mz))

        blades = []
        spin = 1 if sx * sy > 0 else -1
        for k in range(3):
            v, f, n, m_ = [], [], 30, 10
            for i in range(n + 1):
                t = i / n
                r = 0.028 + t * (R - 0.028)
                chord = 0.034 + 0.058 * math.sin(math.pi * min(1, t * 1.15 + 0.04)) ** 0.8 * (1 - t * 0.42)
                if t > 0.88:
                    chord *= math.sqrt(max(0.015, 1 - ((t - 0.88) / 0.12) ** 2))
                tw = math.radians(32 - 25 * t) * spin
                back = -0.075 * t * t * spin
                tip = 0.02 * max(0, (t - 0.85) / 0.15) ** 2
                for side in (1, -1):
                    for j in range(m_ + 1):
                        u = j / m_ - 0.5
                        th = 0.0055 * (1 - t * 0.6) * math.sqrt(max(0, 1 - (2 * u) ** 2)) * side
                        y = u * chord
                        a = TAU * k / 3 + 0.3
                        px, py, pz = r, y * math.cos(tw) + back, y * math.sin(tw) + th + 0.008 * (1 - (2 * u) ** 2) + tip
                        v.append((mx + px * math.cos(a) - py * math.sin(a), my + px * math.sin(a) + py * math.cos(a), mz + 0.078 + pz))
            w = 2 * (m_ + 1)
            faces, slots = [], []
            for i in range(n):
                for sd in (0, m_ + 1):
                    for j in range(m_):
                        a0 = i * w + sd + j
                        faces.append((a0, a0 + 1, a0 + w + 1, a0 + w))
            o = obj('bl', v, faces, carbon, 60)
            o.data.materials.append(red if sy < 0 else pearl)
            for p in o.data.polygons:
                if (p.center.xy - Vector((mx, my))).length > R * 0.88:
                    p.material_index = 1
            blades.append(o)
        hub = lathe('hu', [(0, 0.106), (0.012, 0.105), (0.026, 0.098), (0.034, 0.088), (0.036, 0.068), (0.03, 0.062), (0, 0.062)], dark, 40, (mx, my, mz))
        nut = lathe('hn', [(0, 0.118), (0.009, 0.118), (0.012, 0.114), (0.012, 0.1)], steel, 6, (mx, my, mz), smooth=10)
        join(f'prop_{name}', [*blades, hub, nut], (mx, my, mz))
    bake_shading()
    # Lettering goes on afterwards, or its shadow would smear over the panel under it
    for d in decals:
        colours = d.data.color_attributes.new('Color', 'BYTE_COLOR', 'CORNER')
        colours.data.foreach_set('color', [1.0] * 4 * len(colours.data))
    join('shell_top', [bpy.data.objects['shell_top'], *decals])
    export('drone.glb', True)

    # A light copy for the fleet
    reset()
    dk = mat('dark', '#1a1f2a', 0.42, 0.3)
    lt = mat('light', '#e9edf2', 0.35)
    parts = [hull(1, lambda i, j: lt if i > 1 and j == 1 else dk, 2), hull(-1, lambda i, j: dk, 1)]
    for p in parts:
        shade(p, 40)
    parts.append(lathe('li', [(0.075, 0), (0.075, 0.06), (0.06, 0.07), (0, 0.07)], dk, 14, (0, -0.14, 0.165)))
    for sx in (-1, 1):
        for sy in (-1, 1):
            parts.append(sweep('a', [(sx * 0.17, sy * 0.2, 0.01), (sx * 0.85, sy * 0.62, 0.05)], [0.06, 0.042], dk, 8, 0.5))
            parts.append(lathe('n', [(0, -0.1), (0.05, -0.08), (0.074, 0), (0.07, 0.1), (0, 0.13)], dk, 12, (sx * 0.85, sy * 0.62, 0.05)))
            parts.append(sweep('l', [(sx * 0.85, sy * 0.62, -0.03), (sx * 0.88, sy * 0.62, -0.26)], [0.02, 0.014], dk, 6, 1))
    parts.append(box('cm', (0.22, 0.24, 0.19), (0, -0.74, -0.09), lt, 0.05, 2))
    parts.append(lathe('cl', [(0, 0.15), (0.085, 0.15), (0.09, 0.05)], dk, 16, (0, -0.74, -0.09), 'y'))
    join('mini', parts)
    export('mini.glb')


# ---------------------------------------------------------------- medal

def star(points, r1, r2, h, z, material, name='star', rot=math.pi / 2):
    v = [(0, 0, z + h)]
    for i in range(points * 2):
        a = rot + math.pi * i / points
        r = r1 if i % 2 == 0 else r2
        v.append((r * math.cos(a), r * math.sin(a), z))
    f = [(0, 1 + i, 1 + (i + 1) % (points * 2)) for i in range(points * 2)]
    return obj(name, v, f, material, 1)


def medal():
    reset()
    gold = mat('gold', '#f6c654', 0.2, 1.0)
    satin = mat('satin', '#dda63a', 0.42, 1.0)
    parts = [lathe('d', [(0, -0.05), (0.88, -0.05), (0.93, -0.075), (0.985, -0.075), (1.0, -0.055), (1.0, 0.055), (0.985, 0.075),
                         (0.93, 0.075), (0.9, 0.05), (0.665, 0.05), (0.65, 0.07), (0.625, 0.07), (0.61, 0.05)], gold, 160),
             lathe('f', [(0.61, 0.05), (0, 0.05)], satin, 96),
             lathe('f2', [(0.9, 0.0505), (0.665, 0.0505)], satin, 128)]
    for i in range(96):  # beaded edge
        a = TAU * i / 96
        bpy.ops.mesh.primitive_uv_sphere_add(segments=8, ring_count=6, radius=0.017, location=(0.955 * math.cos(a), 0.955 * math.sin(a), 0.078))
        b = bpy.context.object
        b.data.materials.append(gold)
        shade(b, 0)
        parts.append(b)
    parts += [star(24, 0.585, 0.3, 0.035, 0.05, gold, 'rays'), star(5, 0.4, 0.165, 0.12, 0.062, gold)]
    # Lettering round the rim, one letter at a time
    def arc(s, centre, r, size, flip=False):
        step = 0.108
        for i, ch in enumerate(s):
            if ch == ' ':
                continue
            o = (i - (len(s) - 1) / 2) * step
            a = centre - o if not flip else centre + o
            parts.append(text('l', ch, size, 0.016, gold, (r * math.cos(a), r * math.sin(a), 0.066),
                              (0, 0, a - math.pi / 2 + (math.pi if flip else 0)), 0.004))
    arc('MEDAL OF EXCELLENCE', math.pi / 2, 0.782, 0.15)
    arc('EGYPT 2024', -math.pi / 2, 0.782, 0.15, True)
    for a in (math.pi * 0.965, math.pi * 0.035):
        s = star(5, 0.05, 0.021, 0.02, 0.05, gold)
        s.data.transform(Matrix.Translation((0.782 * math.cos(a), 0.782 * math.sin(a) - 0.09, 0)))
        parts.append(s)
    # Loop
    loop = [(0.13 + 0.03 * math.cos(t), 0.03 * math.sin(t)) for t in [TAU * k / 14 for k in range(14)]]
    hang = lathe('lo', loop, gold, 48, closed=True, smooth=0)
    hang.data.transform(Matrix.Translation((0, 1.1, 0)))
    bar = box('ba', (0.86, 0.075, 0.075), (0, 1.26, 0), gold, 0.03, 4)
    m = join('medal', [*parts, hang, bar])

    # Ribbon: three woven bands in the flag's colours, folded to a V
    bands = [('ribbon_red', '#c8102e'), ('ribbon_white', '#f4f1ea'), ('ribbon_black', '#15161a')]
    W, L, n, mm = 0.72, 4.6, 60, 6
    for side in (-1, 1):
        for b, (nm, col) in enumerate(bands):
            v, f = [], []
            for i in range(n + 1):
                t = i / n
                for j in range(mm + 1):
                    u = ((b + j / mm) / 3 - 0.5) * W
                    x = u * (1 - 0.0 * t) + side * t * 1.25
                    y = 1.28 + t * L
                    z = side * 0.035 + 0.05 * math.sin(t * 9 + side) * t + 0.03 * math.sin(u * 7 + t * 5) * t
                    v.append((x, y, z))
            for i in range(n):
                for j in range(mm):
                    a = i * (mm + 1) + j
                    f.append((a, a + 1, a + mm + 2, a + mm + 1))
            o = obj(nm, v, f, mat(nm, col, 0.78), 0)
            s = o.modifiers.new('s', 'SOLIDIFY')
            s.thickness = 0.012
            apply(o)
            shade(o, 40)
    ribs = [o for o in bpy.data.objects if o.name.startswith('ribbon')]
    join('ribbon', ribs)
    # Face the camera: +Z in glTF is -Y in Blender
    for o in (bpy.data.objects['medal'], bpy.data.objects['ribbon']):
        o.data.transform(Matrix.Rotation(math.pi / 2, 4, 'X'))
    export('medal.glb')


def cart():
    """The golf cart, shown as a hologram, so only its shape matters. The front is -Y."""
    reset()
    m = mat('cart', '#ffffff')
    parts = [box('floor', (1.12, 2.3, 0.1), (0, 0, 0.34), m, 0.04, 2), box('nose', (1.02, 0.5, 0.42), (0, -0.98, 0.56), m, 0.14, 5), box('dash', (1.0, 0.1, 0.22), (0, -0.66, 0.86), m, 0.04, 2),
             box('seat', (1.0, 0.46, 0.14), (0, 0.12, 0.74), m, 0.05, 3), box('base', (1.0, 0.5, 0.32), (0, 0.14, 0.52), m, 0.04, 2), box('back', (1.0, 0.1, 0.46), (0, 0.4, 1.04), m, 0.045, 3),
             box('rear', (1.02, 0.6, 0.36), (0, 0.84, 0.6), m, 0.08, 4), box('roof', (1.2, 1.85, 0.06), (0, 0.02, 1.86), m, 0.03, 3), box('zed', (0.36, 0.06, 0.06), (0, -0.92, 1.8), m, 0.02, 2),
             sweep('col', [(-0.24, -0.66, 0.84), (-0.24, -0.42, 1.02)], [0.018, 0.018], m, 10, 1)]
    ring = lathe('wheel', [(0.16 + 0.014 * math.cos(TAU * k / 8), 0.014 * math.sin(TAU * k / 8)) for k in range(8)], m, 32, closed=True, smooth=0)
    ring.data.transform(Matrix.Translation((-0.24, -0.42, 1.02)) @ Vector((0, 0.24, 0.18)).to_track_quat('Z', 'Y').to_matrix().to_4x4())
    parts.append(ring)
    for sx in (-1, 1):
        parts.append(sweep('p', [(sx * 0.5, -0.76, 0.78), (sx * 0.54, -0.8, 1.84)], [0.022, 0.022], m, 10, 1))
        parts.append(sweep('p', [(sx * 0.5, 0.72, 0.76), (sx * 0.54, 0.84, 1.84)], [0.022, 0.022], m, 10, 1))
        for y in (-0.82, 0.8):
            w = lathe('w', [(0, -0.07), (0.13, -0.075), (0.15, -0.09), (0.22, -0.095), (0.25, -0.07), (0.255, 0), (0.25, 0.07), (0.22, 0.095), (0.15, 0.09), (0.13, 0.075), (0, 0.07)], m, 36)
            w.data.transform(Matrix.Translation((sx * 0.52, y, 0.255)) @ Matrix.Rotation(math.pi / 2, 4, 'Y'))
            parts.append(w)
    join('cart', parts)
    export('cart.glb')


for make in sys.argv[sys.argv.index('--') + 2:] or ['drone', 'medal', 'cart']:
    globals()[make]()
