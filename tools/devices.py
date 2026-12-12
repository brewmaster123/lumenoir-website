"""Builds the two 3D models the site shows: an iPhone-like phone and a watch.

    blender -b --factory-startup --python tools/devices.py

Writes public/models/phone.glb and public/models/watch.glb, plus a check picture of each
next to this script (tools/phone-check.png, tools/watch-check.png). The models are our own
simple shapes, drawn here from numbers; the screens are left blank and get the app's
pictures on the site.
"""
import math
import os

import bmesh
import bpy
from mathutils import Vector

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(os.path.dirname(HERE), 'public', 'models')
os.makedirs(OUT, exist_ok=True)


def material(name, color, rough=.5, metal=0.0, emit=None):
    m = bpy.data.materials.new(name)
    b = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    b.inputs['Base Color'].default_value = (*color, 1)
    b.inputs['Roughness'].default_value = rough
    b.inputs['Metallic'].default_value = metal
    if emit:
        b.inputs['Emission Color'].default_value = (*emit, 1)
        b.inputs['Emission Strength'].default_value = 1
    return m


def outline(w, h, r, n=14):
    pts = []
    for cx, cy, a0 in ((1, 1, 0), (-1, 1, 90), (-1, -1, 180), (1, -1, 270)):
        for k in range(n + 1):
            a = math.radians(a0 + 90 * k / n)
            pts.append((cx * (w / 2 - r) + r * math.cos(a), cy * (h / 2 - r) + r * math.sin(a)))
    return pts


def slab(name, w, h, r, y0, y1, mat, bevel=0.0, uv=False, loc=(0, 0)):
    """A rounded rectangle standing in the XZ plane, from y0 (front, towards the viewer) to y1."""
    bm = bmesh.new()
    front = [bm.verts.new((x + loc[0], y0, z + loc[1])) for x, z in outline(w, h, r)]
    face = bm.faces.new(front)
    if abs(y1 - y0) > 1e-6:
        ext = bmesh.ops.extrude_face_region(bm, geom=[face])
        bmesh.ops.translate(bm, vec=(0, y1 - y0, 0), verts=[v for v in ext['geom'] if isinstance(v, bmesh.types.BMVert)])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    if uv:
        layer = bm.loops.layers.uv.new('UVMap')
        for f in bm.faces:
            for l in f.loops:
                l[layer].uv = ((l.vert.co.x - loc[0]) / w + .5, (l.vert.co.z - loc[1]) / h + .5)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    me.materials.append(mat)
    for p in me.polygons:
        p.use_smooth = True
    o = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(o)
    if bevel:
        b = o.modifiers.new('bevel', 'BEVEL')
        b.width, b.segments, b.limit_method, b.angle_limit = bevel, 5, 'ANGLE', math.radians(40)
        o.modifiers.new('normals', 'WEIGHTED_NORMAL')
    return o


def cylinder(name, r, depth, mat, loc, axis='Y', seg=40):
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=seg, radius1=r, radius2=r, depth=depth)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    me.materials.append(mat)
    for p in me.polygons:
        p.use_smooth = True
    o = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(o)
    o.location = loc
    o.rotation_euler = {'Y': (math.pi / 2, 0, 0), 'X': (0, math.pi / 2, 0), 'Z': (0, 0, 0)}[axis]
    b = o.modifiers.new('bevel', 'BEVEL')
    b.width, b.segments, b.limit_method, b.angle_limit = min(r, depth) * .18, 3, 'ANGLE', math.radians(40)
    o.modifiers.new('normals', 'WEIGHTED_NORMAL')
    return o


def fresh():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    return bpy.context.scene


def check_picture(path, look_at_z=0.0, dist=4.2):
    """A quick lit picture to look at the shape; not used by the site."""
    s = bpy.context.scene
    s.render.engine = 'BLENDER_EEVEE' if 'BLENDER_EEVEE' in [e.identifier for e in bpy.types.RenderSettings.bl_rna.properties['engine'].enum_items] else 'BLENDER_EEVEE_NEXT'
    w = bpy.data.worlds.new('w')
    s.world = w
    next(n for n in w.node_tree.nodes if n.type == 'BACKGROUND').inputs[0].default_value = (.02, .025, .06, 1)
    for loc, power, col in (((-3, -4, 3), 900, (1, .78, .5)), ((4, -3, 1), 500, (.6, .7, 1)), ((0, 4, 2), 500, (1, .8, .6))):
        l = bpy.data.lights.new('l', 'AREA')
        l.energy, l.size, l.color = power, 3, col
        o = bpy.data.objects.new('l', l)
        bpy.context.collection.objects.link(o)
        o.location = loc
        o.rotation_euler = (Vector((0, 0, look_at_z)) - o.location).to_track_quat('-Z', 'Y').to_euler()
    for i, (ang, name) in enumerate(((-28, 'a'), (152, 'b'))):
        cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
        bpy.context.collection.objects.link(cam)
        a = math.radians(ang)
        cam.location = (dist * math.sin(a), -dist * math.cos(a), look_at_z + .25)
        cam.rotation_euler = (Vector((0, 0, look_at_z)) - cam.location).to_track_quat('-Z', 'Y').to_euler()
        cam.data.lens = 70
        s.camera = cam
        s.render.resolution_x, s.render.resolution_y = 700, 900
        s.render.filepath = path.replace('.png', '-%s.png' % name)
        bpy.ops.render.render(write_still=True)


def export(name):
    bpy.ops.object.select_all(action='SELECT')
    bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, name + '.glb'), export_format='GLB', export_apply=True,
                              export_yup=True, export_texcoords=True, export_normals=True, export_materials='EXPORT',
                              export_cameras=False, export_lights=False, export_animations=False)
    print('EXPORTED', name, os.path.getsize(os.path.join(OUT, name + '.glb')))


# ------------------------------------------------------------------ the phone
def disc(name, r, depth, mat, centre, normal=(0, 1, 0), seg=48, bevel=True):
    """A flat round piece lying against a surface: its axis is `normal`."""
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=seg, radius1=r, radius2=r, depth=depth)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    me.materials.append(mat)
    for p in me.polygons:
        p.use_smooth = True
    o = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(o)
    o.location = centre
    o.rotation_euler = Vector(normal).to_track_quat('Z', 'Y').to_euler()
    if bevel:
        b = o.modifiers.new('bevel', 'BEVEL')
        b.width, b.segments, b.limit_method, b.angle_limit = min(r, depth) * .22, 3, 'ANGLE', math.radians(40)
        o.modifiers.new('normals', 'WEIGHTED_NORMAL')
    return o


def lens(x, y, z, big, ti, barrel, glass, iris, glint):
    """One camera: a metal collar, a dark well, the glass, and the small bright things inside it."""
    r = .070 if big else .052
    disc('collar', r, .016, ti, (x, y + .008, z))
    disc('well', r * .86, .004, barrel, (x, y + .0165, z))
    disc('glass', r * .74, .003, glass, (x, y + .0185, z))
    disc('iris', r * .40, .002, iris, (x, y + .0200, z), bevel=False)
    disc('pupil', r * .22, .002, barrel, (x, y + .0206, z), bevel=False)
    disc('glint', r * .07, .001, glint, (x - r * .30, y + .0210, z + r * .30), bevel=False)


def phone():
    fresh()
    W, H, T, R = .716, 1.514, .086, .125
    ti = material('titanium', (.46, .44, .43), .34, 1)
    black = material('black glass', (.004, .004, .006), .08)
    back = material('back glass', (.050, .058, .085), .46, .35)          # frosted, deep blue-grey
    plate = material('camera plate', (.060, .068, .098), .16, .45)        # the same glass, polished
    barrel = material('barrel', (.004, .004, .005), .55)
    glass = material('lens glass', (.012, .016, .034), .03, .2)
    iris = material('iris', (.07, .08, .14), .18, .9)
    glint = material('glint', (1, 1, 1), .2, 0, (1, .96, .9))
    seam = material('antenna', (.20, .19, .19), .55, .2)
    screen = material('screen', (0, 0, 0), .12, 0, (.5, .5, .5))
    slab('body', W, H, R, -T / 2, T / 2, ti, .014)
    slab('front glass', W - .020, H - .020, R - .010, -T / 2 - .0018, -T / 2 + .004, black)
    sw = .672
    sh = sw * 1957 / 900
    slab('screen', sw, sh, .098, -T / 2 - .0026, -T / 2 - .0026, screen, uv=True)
    slab('island', .205, .058, .029, -T / 2 - .0034, -T / 2 - .0034, black, loc=(0, sh / 2 - .068))
    slab('back', W - .022, H - .022, R - .011, T / 2 - .004, T / 2 + .0018, back, .0015)
    # the camera plate, upper left as seen from the back (so +X here): raised, with a soft shoulder
    px, pz = W / 2 - .212, H / 2 - .212
    slab('plateau', .350, .350, .104, T / 2 + .0016, T / 2 + .0125, plate, .0075, loc=(px, pz))
    y = T / 2 + .0125
    lens(px - .082, y, pz + .082, True, ti, barrel, glass, iris, glint)
    lens(px - .082, y, pz - .082, True, ti, barrel, glass, iris, glint)
    lens(px + .074, y, pz, True, ti, barrel, glass, iris, glint)
    disc('flash rim', .026, .004, ti, (px + .092, y + .002, pz + .100))
    disc('flash', .020, .003, material('flash', (.95, .88, .66), .35, 0, (.5, .44, .3)), (px + .092, y + .0045, pz + .100), bevel=False)
    disc('lidar', .022, .003, barrel, (px + .092, y + .0015, pz - .100), bevel=False)
    disc('mic', .0055, .002, barrel, (px + .010, y + .001, pz + .118), bevel=False)
    # buttons: power on the right (as seen from the front), action and volume on the left
    for x, z, h in ((W / 2 + .003, .215, .205), (-W / 2 - .003, .46, .062), (-W / 2 - .003, .305, .125), (-W / 2 - .003, .145, .125)):
        o = slab('button', .030, h, .012, -.009, .009, ti, .003, loc=(0, 0))
        o.rotation_euler = (0, 0, math.pi / 2)
        o.location = (x, 0, z)
    # the thin seams of the antenna in the band, and what is on the bottom edge
    for sx in (-1, 1):
        for z in (H / 2 - .185, -H / 2 + .185):
            o = slab('seam', T + .003, .010, .001, -.0009, .0009, seam)
            o.rotation_euler = (0, 0, math.pi / 2)
            o.location = (sx * (W / 2 + .0002), 0, z)
    port = slab('port', .090, .028, .0135, -.001, .001, barrel)
    port.rotation_euler = (math.pi / 2, 0, 0)
    port.location = (0, 0, -H / 2 - .0003)
    for k in range(5):
        for sx in (-1, 1):
            disc('grille', .0075, .002, barrel, (sx * (.105 + k * .030), 0, -H / 2 - .0003), (0, 0, -1), 16, False)
    check_picture(os.path.join(HERE, 'phone-check.png'))
    for o in list(bpy.data.objects):
        if o.type in ('LIGHT', 'CAMERA'):
            bpy.data.objects.remove(o)
    export('phone')


# ------------------------------------------------------------------ the watch
def strap(sign, H, mat, dark, holes):
    """One half of a soft band: it leaves the case, then bends away behind the wrist."""
    n, L0, Rb, A = 56, .045, .30, math.radians(118)
    half, thick = .176, .0125
    base = H / 2 - .020
    total = L0 + Rb * A
    line = []
    for k in range(n + 1):
        s = total * k / n
        if s < L0:
            y, z, ty, tz = .010, s, 0.0, 1.0
        else:
            a = (s - L0) / Rb
            y, z, ty, tz = .010 + Rb * (1 - math.cos(a)), L0 + Rb * math.sin(a), math.sin(a), math.cos(a)
        line.append((y, z, ty, tz, s))
    bm = bmesh.new()
    rows = []
    for y, z, ty, tz, s in line:
        u = s / total
        w = half * (1 - .10 * u)
        row = []
        for j in range(28):
            q = 2 * math.pi * j / 28
            c, d = math.cos(q), math.sin(q)
            x = w * math.copysign(abs(c) ** .22, c)                    # nearly flat faces, round edges
            off = thick * math.copysign(abs(d) ** .85, d) * (1 - .22 * (abs(x) / w) ** 6)
            row.append(bm.verts.new((x, y - tz * off, sign * (base + z + ty * off))))
        rows.append(row)
    for a_, b_ in zip(rows[:-1], rows[1:]):
        for j in range(28):
            bm.faces.new((a_[j], a_[(j + 1) % 28], b_[(j + 1) % 28], b_[j]))
    bm.faces.new(rows[0]); bm.faces.new(rows[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new('band')
    bm.to_mesh(me); bm.free()
    me.materials.append(mat)
    for p in me.polygons:
        p.use_smooth = True
    bpy.context.collection.objects.link(bpy.data.objects.new('band', me))
    if holes:
        for k in range(6):
            s = .105 + k * .043
            y, z, ty, tz, _ = min(line, key=lambda v: abs(v[4] - s))
            disc('hole', .0125, .003, dark, (0, y - tz * (thick + .0002), sign * (base + z + ty * (thick + .0002))), (0, -tz, sign * ty), 20, False)
    else:
        y, z, ty, tz, _ = min(line, key=lambda v: abs(v[4] - .11))
        disc('pin', .017, .008, material('pin', (.62, .62, .64), .28, 1), (0, y - tz * (thick + .003), sign * (base + z + ty * (thick + .003))), (0, -tz, sign * ty), 24)


def watch():
    fresh()
    W, H, T, R = .402, .486, .108, .118
    steel = material('titanium', (.56, .55, .54), .30, 1)
    dark_steel = material('dark titanium', (.16, .16, .17), .4, 1)
    black = material('black glass', (.004, .004, .006), .05)
    band = material('band', (.045, .05, .075), .86)                     # midnight fluoroelastomer
    hole = material('hole', (.004, .004, .006), .9)
    ceramic = material('ceramic', (.02, .02, .025), .12)
    screen = material('screen', (0, 0, 0), .10, 0, (.5, .5, .5))
    slab('case', W, H, R, -T / 2 + .014, T / 2 - .006, steel, .026)
    slab('glass', W - .012, H - .012, R - .006, -T / 2 - .002, -T / 2 + .018, black, .016)
    sw = .340
    sh = sw * 1455 / 1188
    slab('screen', sw, sh, .074, -T / 2 - .0032, -T / 2 - .0032, screen, uv=True)
    # the back: a ceramic dome with the rings of the sensors
    disc('dome', .168, .016, ceramic, (0, T / 2 - .002, 0), (0, 1, 0), 64)
    disc('sensor ring', .118, .003, dark_steel, (0, T / 2 + .0068, 0), (0, 1, 0), 64, False)
    disc('sensor', .100, .003, black, (0, T / 2 + .0075, 0), (0, 1, 0), 64, False)
    for a in range(4):
        q = math.pi / 4 + a * math.pi / 2
        disc('diode', .020, .002, material('diode', (.10, .02, .02), .2), (.052 * math.cos(q), T / 2 + .0086, .052 * math.sin(q)), (0, 1, 0), 24, False)
    # the crown with its fine ridges, a dark ring at its root and a cap
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=72, radius1=.043, radius2=.043, depth=.034)
    for v in bm.verts:
        ang = math.atan2(v.co.y, v.co.x)
        if round(ang / (2 * math.pi / 72)) % 2:
            v.co.x *= .93; v.co.y *= .93
    me = bpy.data.meshes.new('crown')
    bm.to_mesh(me); bm.free()
    me.materials.append(steel)
    crown = bpy.data.objects.new('crown', me)
    bpy.context.collection.objects.link(crown)
    crown.location, crown.rotation_euler = (W / 2 + .019, -.002, .088), (0, math.pi / 2, 0)
    disc('crown root', .036, .008, dark_steel, (W / 2 + .003, -.002, .088), (1, 0, 0), 48, False)
    disc('crown cap', .034, .004, steel, (W / 2 + .037, -.002, .088), (1, 0, 0), 48)
    disc('crown mark', .012, .002, material('crown mark', (.75, .32, .10), .4), (W / 2 + .0395, -.002, .088), (1, 0, 0), 24, False)
    o = slab('side button', .020, .112, .009, -.012, .012, steel, .003)
    o.rotation_euler = (0, 0, math.pi / 2)
    o.location = (W / 2 + .0035, -.002, -.078)
    # speaker slots and the microphone on the other side
    for z in (.060, -.010):
        o = slab('slot', .012, .070, .005, -.001, .001, hole)
        o.rotation_euler = (0, 0, math.pi / 2)
        o.location = (-W / 2 - .0006, -.002, z)
    disc('mic', .005, .002, hole, (-W / 2 - .0006, -.002, -.085), (-1, 0, 0), 12, False)
    # where the band slides into the case
    for sgn in (1, -1):
        slab('lug', .36, .030, .012, -.006, .030, dark_steel, .004, loc=(0, sgn * (H / 2 - .012)))
    strap(1, H, band, hole, False)
    strap(-1, H, band, hole, True)
    check_picture(os.path.join(HERE, 'watch-check.png'), 0, 2.6)
    for o in list(bpy.data.objects):
        if o.type in ('LIGHT', 'CAMERA'):
            bpy.data.objects.remove(o)
    export('watch')


phone()
watch()
