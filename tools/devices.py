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
def phone():
    fresh()
    W, H, T, R = .716, 1.514, .086, .125
    ti = material('titanium', (.46, .44, .43), .34, 1)
    black = material('black glass', (.004, .004, .006), .08)
    back = material('back glass', (.085, .09, .12), .42, .1)
    lens = material('lens', (.006, .007, .012), .04)
    screen = material('screen', (0, 0, 0), .12, 0, (.5, .5, .5))
    slab('body', W, H, R, -T / 2, T / 2, ti, .014)
    slab('front glass', W - .020, H - .020, R - .010, -T / 2 - .0018, -T / 2 + .004, black)
    sw = .672
    sh = sw * 1957 / 900
    slab('screen', sw, sh, .098, -T / 2 - .0026, -T / 2 - .0026, screen, uv=True)
    slab('island', .205, .058, .029, -T / 2 - .0034, -T / 2 - .0034, black, loc=(0, sh / 2 - .068))
    slab('back', W - .022, H - .022, R - .011, T / 2 - .004, T / 2 + .0018, back)
    # the camera plateau, upper left as seen from the back (so +X here)
    px, pz = W / 2 - .215, H / 2 - .215
    slab('plateau', .335, .335, .092, T / 2 + .0018, T / 2 + .016, back, .006, loc=(px, pz))
    for dx, dz in ((-.078, .078), (-.078, -.078), (.078, 0)):
        cylinder('lens ring', .066, .012, ti, (px + dx, T / 2 + .021, pz + dz))
        cylinder('lens', .050, .004, lens, (px + dx, T / 2 + .0275, pz + dz))
    cylinder('flash', .020, .004, material('flash', (.9, .86, .7), .5), (px + .085, T / 2 + .018, pz + .095))
    # buttons: power on the right (as seen from the front), action and volume on the left
    for x, z, h in ((W / 2 + .003, .215, .205), (-W / 2 - .003, .46, .062), (-W / 2 - .003, .305, .125), (-W / 2 - .003, .145, .125)):
        o = slab('button', .030, h, .012, -.009, .009, ti, .003, loc=(0, 0))
        o.rotation_euler = (0, 0, math.pi / 2)
        o.location = (x, 0, z)
    check_picture(os.path.join(HERE, 'phone-check.png'))
    for o in list(bpy.data.objects):
        if o.type in ('LIGHT', 'CAMERA'):
            bpy.data.objects.remove(o)
    export('phone')


# ------------------------------------------------------------------ the watch
def watch():
    fresh()
    W, H, T, R = .402, .486, .104, .112
    steel = material('titanium', (.30, .30, .32), .30, 1)
    black = material('black glass', (.004, .004, .006), .06)
    band = material('band', (.035, .037, .05), .78)
    screen = material('screen', (0, 0, 0), .10, 0, (.5, .5, .5))
    slab('case', W, H, R, -T / 2 + .012, T / 2, steel, .020)
    slab('glass', W - .014, H - .014, R - .007, -T / 2, -T / 2 + .016, black, .012)
    sw = .352
    sh = sw * 1455 / 1188
    slab('screen', sw, sh, .078, -T / 2 - .0012, -T / 2 - .0012, screen, uv=True)
    slab('sensor', .30, .30, .15, T / 2, T / 2 + .012, black, .008)
    cylinder('crown', .040, .036, steel, (W / 2 + .016, -.004, .085), 'X')
    o = slab('side button', .020, .105, .009, -.012, .012, steel, .003)
    o.rotation_euler = (0, 0, math.pi / 2)
    o.location = (W / 2 + .003, -.004, -.075)
    # two ends of the band, bending away behind the case
    for s in (1, -1):
        bm = bmesh.new()
        n, half, thick = 26, .168, .028
        rows = []
        for k in range(n + 1):
            u = k / n
            a = u * 1.25
            z = s * (H / 2 - .020 + .30 * math.sin(a) / 1.0)
            y = .012 + .30 * (1 - math.cos(a))
            w = half * (1 - .10 * u)
            rows.append([bm.verts.new((x, y + dy, z)) for x, dy in ((-w, -thick / 2), (w, -thick / 2), (w, thick / 2), (-w, thick / 2))])
        for a_, b_ in zip(rows[:-1], rows[1:]):
            for i in range(4):
                j = (i + 1) % 4
                bm.faces.new((a_[i], a_[j], b_[j], b_[i]))
        bm.faces.new(rows[0]); bm.faces.new(rows[-1])
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        me = bpy.data.meshes.new('band')
        bm.to_mesh(me); bm.free()
        me.materials.append(band)
        for p in me.polygons:
            p.use_smooth = True
        ob = bpy.data.objects.new('band', me)
        bpy.context.collection.objects.link(ob)
        bv = ob.modifiers.new('bevel', 'BEVEL')
        bv.width, bv.segments, bv.limit_method, bv.angle_limit = .011, 4, 'ANGLE', math.radians(50)
        ob.modifiers.new('normals', 'WEIGHTED_NORMAL')
    check_picture(os.path.join(HERE, 'watch-check.png'), 0, 2.2)
    for o in list(bpy.data.objects):
        if o.type in ('LIGHT', 'CAMERA'):
            bpy.data.objects.remove(o)
    export('watch')


phone()
watch()
