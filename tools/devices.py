"""Builds the two 3D models the site shows: an iPhone-like phone and a watch.

    blender -b --factory-startup --python tools/devices.py

Writes public/models/phone.glb and public/models/watch.glb. The shapes are our own, drawn here
from numbers, about 1 unit = 100 mm. Every surface is a loft: an outline swept along a profile, with
its normals worked out rather than guessed, so highlights run over the edges without breaks.
Soft contact shadows are traced here and stored with the points (and, for the back of the phone,
in a small picture). How each material looks is decided on the site, in src/scripts/devices.ts,
by the material's name; the screens are left blank and get the app's pictures there.
"""
import math
import os
import tempfile

import bpy
import numpy as np
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.environ.get('DEVICES_OUT') or os.path.join(os.path.dirname(HERE), 'public', 'models')
TMP = tempfile.mkdtemp()
os.makedirs(OUT, exist_ok=True)


# ------------------------------------------------------------------ outlines: closed curves in XZ
def with_normals(pts):
    p = np.array(pts, float)
    t = np.roll(p, -1, 0) - np.roll(p, 1, 0)
    n = np.stack([t[:, 1], -t[:, 0]], 1)
    n /= np.linalg.norm(n, axis=1)[:, None]
    if (n * (p - p.mean(0))).sum() < 0:
        n = -n
    return p, n


def rounded(w, h, r, corner=16, along=(6, 9), n=2.45, marks=()):
    """A rounded rectangle whose corners ease into the sides, the way such devices are cut.
    marks: heights on the long sides where an extra pair of points is wanted."""
    e = min(r * 1.24, w / 2 - 1e-4, h / 2 - 1e-4)
    fine = [(math.cos(a) ** (2 / n), math.sin(a) ** (2 / n)) for a in np.linspace(0, math.pi / 2, 400)]
    fine = np.array(fine) * e
    run = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(fine, axis=0), axis=1))])
    at = np.linspace(0, run[-1], corner + 1)
    arc = np.stack([np.interp(at, run, fine[:, 0]), np.interp(at, run, fine[:, 1])], 1)
    cx, cz = w / 2 - e, h / 2 - e
    zs = sorted(set([*np.linspace(-cz, cz, along[1] + 1)[1:-1], *[m for m in marks if abs(m) < cz]]))
    xs = np.linspace(-cx, cx, along[0] + 1)[1:-1] if cx > 1e-3 else []
    pts = [(w / 2, z) for z in zs] + [(cx + a, cz + b) for a, b in arc]
    pts += [(x, h / 2) for x in reversed(xs)] + [(-cx - a, cz + b) for a, b in arc[::-1]]
    pts += [(-w / 2, z) for z in reversed(zs)] + [(-cx - a, -cz - b) for a, b in arc]
    pts += [(x, -h / 2) for x in xs] + [(cx + a, -cz - b) for a, b in arc[::-1]]
    out = [pts[0]]
    for q in pts[1:]:
        if math.dist(q, out[-1]) > 1e-6:
            out.append(q)
    if math.dist(out[0], out[-1]) < 1e-6:
        out.pop()
    return with_normals(out)


def circle(r, seg=56):
    return with_normals([(r * math.cos(a), r * math.sin(a)) for a in np.linspace(0, 2 * math.pi, seg, endpoint=False)])


def fluted(r, teeth, deep, per=6):
    """The edge of a crown: round ridges with narrow grooves between them."""
    pts = []
    for k in range(teeth * per):
        a = 2 * math.pi * k / (teeth * per)
        rr = r - deep * (0.5 + 0.5 * math.cos(teeth * a)) ** 3
        pts.append((rr * math.cos(a), rr * math.sin(a)))
    return with_normals(pts)


def arc(c, r, a0, a1, n=6, ry=None):
    """Points of a profile: (inset, depth), angles in degrees, inset grows inwards."""
    ry = r if ry is None else ry
    return [(c[0] - r * math.cos(math.radians(a)), c[1] + ry * math.sin(math.radians(a))) for a in np.linspace(a0, a1, n + 1)]


# ------------------------------------------------------------------ lofts
MATS = {}


def mat(name):
    if name not in MATS:
        MATS[name] = bpy.data.materials.new(name)
    return MATS[name]


def mesh(name, verts, normals, faces, material, uv=None, place=None, shade=True, slots=None):
    v, n = np.array(verts, float), np.array(normals, float)
    if place is not None:
        m = np.array(place)
        v = v @ m[:3, :3].T + m[:3, 3]
        n = n @ m[:3, :3].T
    n /= np.maximum(np.linalg.norm(n, axis=1), 1e-9)[:, None]
    good = []
    keep = []
    for i, f in enumerate(faces):
        a, b, c = v[f[0]], v[f[1]], v[f[2]]
        g = np.cross(b - a, c - a)
        if len(f) == 4:
            g = g + np.cross(c - a, v[f[3]] - a)
        if np.linalg.norm(g) < 1e-12:
            continue
        good.append(tuple(f) if g @ n[list(f)].sum(0) >= 0 else tuple(reversed(f)))
        keep.append(i)
    me = bpy.data.meshes.new(name)
    me.from_pydata(v.tolist(), [], good)
    for s in (slots[0] if slots else [material]):
        me.materials.append(mat(s))
    if slots:
        for p, i in zip(me.polygons, keep):
            p.material_index = slots[1][i]
    me.shade_smooth()
    if uv is not None:
        layer = me.uv_layers.new(name='UVMap')
        loops = np.zeros(len(me.loops), int)
        me.loops.foreach_get('vertex_index', loops)
        layer.data.foreach_set('uv', np.array(uv, float)[loops].ravel())
    me.normals_split_custom_set_from_vertices(n.tolist())
    o = bpy.data.objects.new(name, me)
    o['shade'] = shade
    bpy.context.collection.objects.link(o)
    return o


def loft(name, outline, profile, material, cap=None, bend=None, uv=None, place=None, shade=True, band=None):
    """Sweeps the outline along the profile. The profile is a list of runs of (inset, depth); inside a run
    the surface is smooth, between runs there is a crease. It is walked from the front of the shape round
    its outside to the back. cap: how the last ring closes, as a list of scales down to the middle.
    bend: leans the normals of a flat cap outwards by this much at its edge, so light slides over it.
    band: (heights, half, material): stretches of the long sides made of another material, flush with the rest."""
    p, n2 = outline
    c = len(p)
    V, N, F, S = [], [], [], []
    for run in profile:
        r = np.array(run, float)
        t = np.gradient(r, axis=0) if len(r) > 2 else np.repeat(r[1:] - r[:1], 2, 0)
        for (d, y), (di, dy) in zip(r, t):
            q = p - n2 * d
            k = math.hypot(di, dy) or 1
            for j in range(c):
                V.append((q[j][0], y, q[j][1]))
                N.append((n2[j][0] * dy / k, di / k, n2[j][1] * dy / k))
        s0 = len(V) // c - len(r)
        for i in range(s0, s0 + len(r) - 1):
            for j in range(c):
                k = (j + 1) % c
                F.append((i * c + j, i * c + k, (i + 1) * c + k, (i + 1) * c + j))
                z = (p[j][1] + p[k][1]) / 2
                S.append(1 if band and abs(n2[j][0]) > .999 and any(abs(z - h) < band[1] for h in band[0]) else 0)
    if cap:
        d, y = profile[-1][-1]
        q = p - n2 * d
        w = np.abs(q).max(0)
        sign = 1 if profile[-1][-1][0] >= profile[-1][0][0] else -1
        first = len(V) // c
        for f in [1, *cap]:
            for j in range(c):
                x, z = q[j] * f
                V.append((x, y, z))
                b = bend or (0, 0)
                N.append((b[0] * x / w[0], sign, b[1] * z / w[1]))
        for i in range(first, first + len(cap)):
            for j in range(c):
                k = (j + 1) % c
                F.append((i * c + j, i * c + k, (i + 1) * c + k, (i + 1) * c + j)); S.append(0)
        V.append((0, y, 0)); N.append((0, sign, 0))
        last = first + len(cap)
        for j in range(c):
            F.append((last * c + j, last * c + (j + 1) % c, len(V) - 1)); S.append(0)
    U = [uv(*v) for v in V] if uv else None
    return mesh(name, V, N, F, material, U, place, shade, ([material, band[2]], S) if band else None)


def flat(name, outline, y, material, uv=None, place=None, facing=-1, inset=0.0, shade=False, bend=None):
    """A thin sheet with the given outline."""
    run = [(inset, y), (inset + 1e-4, y)]
    o = outline
    p = [(x, z) for x, z in (o[0] - o[1] * inset)]
    V = [(x, y, z) for x, z in p] + [(0, y, 0)]
    w = np.abs(np.array(p)).max(0)
    b = bend or (0, 0)
    N = [(b[0] * v[0] / w[0], facing, b[1] * v[2] / w[1]) for v in V]
    c = len(p)
    F = [(j, (j + 1) % c, c) for j in range(c)]
    return mesh(name, V, N, F, material, [uv(*v) for v in V] if uv else None, place, shade)


# ------------------------------------------------------------------ soft shadows where parts meet
def rays(count=72):
    out = []
    for i in range(count):
        z = math.sqrt((i + .5) / count)
        a = i * 2.399963
        s = math.sqrt(1 - z * z)
        out.append(Vector((s * math.cos(a), s * math.sin(a), z)))
    return out


RAYS = rays()


def scene_tree(skip=('screen', 'cover')):
    V, F = [], []
    for o in bpy.data.objects:
        if o.type == 'MESH' and o.data.materials[0].name not in skip:
            b = len(V)
            V += [o.matrix_world @ v.co for v in o.data.vertices]
            F += [tuple(b + i for i in p.vertices) for p in o.data.polygons]
    return BVHTree.FromPolygons(V, F)


def openness(tree, p, n, reach):
    q = n.to_track_quat('Z', 'Y')
    start = p + n * .0007
    s = 0.0
    for r in RAYS:
        hit = tree.ray_cast(start, q @ r, reach)
        s += 1.0 if hit[0] is None else (hit[3] / reach) ** .8 * .9
    return s / len(RAYS)


def store_shadows(reach):
    tree = scene_tree()
    for o in bpy.data.objects:
        if o.type != 'MESH' or not o.get('shade', True):
            continue
        me = o.data
        nor = np.zeros(len(me.loops) * 3)
        me.corner_normals.foreach_get('vector', nor)
        idx = np.zeros(len(me.loops), int)
        me.loops.foreach_get('vertex_index', idx)
        vn = np.zeros((len(me.vertices), 3))
        vn[idx] = nor.reshape(-1, 3)
        a = me.color_attributes.new('ao', 'BYTE_COLOR', 'POINT')
        for i, v in enumerate(me.vertices):
            k = openness(tree, v.co, Vector(vn[i]), reach)
            a.data[i].color = (k, k, k, 1)
    return tree


# ------------------------------------------------------------------ pictures
def picture(name, rgb, data=False):
    h, w = rgb.shape[:2]
    im = bpy.data.images.new(name, w, h)
    if data:
        im.colorspace_settings.is_data = True
    px = np.ones((h, w, 4), np.float32)
    px[..., :3] = rgb if rgb.ndim == 3 else rgb[..., None]
    im.pixels.foreach_set(px.ravel())
    im.filepath_raw = os.path.join(TMP, name + '.png')
    im.file_format = 'PNG'
    im.save()
    return im


def attach(material, im, normal=False):
    t = mat(material).node_tree
    b = next(n for n in t.nodes if n.type == 'BSDF_PRINCIPLED')
    i = t.nodes.new('ShaderNodeTexImage')
    i.image = im
    if normal:
        m = t.nodes.new('ShaderNodeNormalMap')
        t.links.new(i.outputs['Color'], m.inputs['Color'])
        t.links.new(m.outputs['Normal'], b.inputs['Normal'])
    else:
        t.links.new(i.outputs['Color'], b.inputs['Base Color'])


def blur(a, n):
    for _ in range(n):
        b = np.pad(a, 1, mode='edge')
        a = (b[1:-1, 1:-1] * 4 + (b[:-2, 1:-1] + b[2:, 1:-1] + b[1:-1, :-2] + b[1:-1, 2:]) * 2 + b[:-2, :-2] + b[:-2, 2:] + b[2:, :-2] + b[2:, 2:]) / 16
    return a


def weave(size=512):
    """A braid seen from above: two sets of round yarns crossing at an angle, two over, two under.
    Four yarns by four make a tile that repeats without a seam. Returns its slopes and its shading."""
    g = (np.arange(size) + .5) / size * 4
    x, y = np.meshgrid(g, g)
    a, b = x + y, x - y
    ia, ib = np.floor(a).astype(int), np.floor(b).astype(int)
    fa, fb = a - ia, b - ib

    def yarn(f):
        return np.sqrt(np.clip(1 - ((f - .5) / .5) ** 2, 0, 1))
    over = ((ia + ib) % 4) < 2
    # how far along its float each yarn is: it dives at both ends
    pa = (((b + ia) % 4)) / 2                                  # yarn A runs along b and is on top while (ia+ib)%4 < 2
    pb = (((a + ib) % 4) - 2) / 2                              # yarn B is on top for the other half
    la = np.where(over, np.sin(np.clip(pa, 0, 1) * math.pi) ** .6, 0)
    lb = np.where(~over, np.sin(np.clip(pb, 0, 1) * math.pi) ** .6, 0)
    ha, hb = yarn(fa) * (.35 + .65 * la), yarn(fb) * (.35 + .65 * lb)
    h = np.where(over, ha, hb)
    # the twist of the fibres inside a yarn
    twist = np.where(over, np.sin((b * 5 + fa * 3) * 2 * math.pi), np.sin((a * 5 + fb * 3) * 2 * math.pi))
    h = h + twist * .022 * np.clip(h, 0, 1)
    k = size / 4
    dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) / 2 * k * .42
    dy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) / 2 * k * .42
    n = np.stack([-dx, -dy, np.ones_like(h)], -1)
    n /= np.linalg.norm(n, axis=-1, keepdims=True)
    shade = np.clip(.16 + .84 * np.clip(h, 0, 1) ** .9, 0, 1)
    # one yarn in four is a little lighter: a quiet fleck, not a pattern
    light = np.where(over, (ia % 4) == 0, (ib % 4) == 2)
    shade = shade * np.where(light, 1.0, .62) + twist * .03 * h
    return n * .5 + .5, np.clip(shade, 0, 1)


# ------------------------------------------------------------------ scenes and files
def fresh():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    MATS.clear()


def join_by_material():
    """One object for every material: fewer things to draw."""
    groups = {}
    for o in [o for o in bpy.data.objects if o.type == 'MESH']:
        groups.setdefault((tuple(m.name for m in o.data.materials), bool(o.data.uv_layers), bool(o.data.color_attributes)), []).append(o)
    for key, obs in groups.items():
        if len(obs) > 1:
            with bpy.context.temp_override(active_object=obs[0], object=obs[0], selected_objects=obs, selected_editable_objects=obs):
                bpy.ops.object.join()
        obs[0].name = key[0][0]


def export(name):
    join_by_material()
    if os.environ.get('DEVICES_BLEND'):
        bpy.ops.wm.save_as_mainfile(filepath=os.path.join(os.environ['DEVICES_BLEND'], name + '.blend'))
    bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, name + '.glb'), export_format='GLB', export_yup=True,
                              export_texcoords=True, export_normals=True, export_materials='EXPORT',
                              export_vertex_color='ACTIVE', export_active_vertex_color_when_no_material=True,
                              export_image_format='WEBP', export_image_quality=88, export_meshopt_compression_enable=True,
                              export_cameras=False, export_lights=False, export_animations=False, export_extras=False)
    v = sum(len(o.data.vertices) for o in bpy.data.objects if o.type == 'MESH')
    print('EXPORTED', name, v, 'points', os.path.getsize(os.path.join(OUT, name + '.glb')), 'bytes')


def on_axis(axis, loc):
    """Where a round part sits: its axis points along `axis` instead of +Y."""
    q = Vector((0, 1, 0)).rotation_difference(Vector(axis))
    return Matrix.Translation(loc) @ q.to_matrix().to_4x4()


# ------------------------------------------------------------------ the phone
def lens(x, y, z, r):
    """One camera, from the outside in: a polished collar, a dark stepped well, the front element with its
    coating, the opening behind it, and a clear cover that only adds reflections."""
    at = Matrix.Translation((x, y, z))
    o = circle(r, 88)
    up = .0185
    loft('collar', o, [[(0, -.002), (0, up - .004)],
                       arc((.004, up - .004), .004, 0, 90, 5),
                       [(.004, up), (.0062, up + .0004), (.0084, up + .0004), (.0105, up - .0002)],
                       [(.0105, up - .0002), (.0125, up - .0025)]], 'collar', place=at)
    steps = []
    d, yy = .0125, up - .0025
    for k in range(4):
        steps += [[(d, yy), (d + .0016, yy - .0022)], [(d + .0016, yy - .0022), (d + .0070, yy - .0026)]]
        d, yy = d + .0070, yy - .0026
    loft('well', o, steps, 'barrel', place=at)
    e = r - d                                                       # the front element: a low dome of coated glass
    loft('element', circle(e, 56), [[(0, yy)] + [(e * (1 - math.cos(q)), yy + .0050 * math.sin(q)) for q in np.linspace(.12, 1.45, 9)]],
         'element', cap=[.5], place=at)
    flat('pupil', circle(e * .40, 40), yy + .00535, 'pupil', place=at, facing=1)
    loft('cover', circle(r - .0118, 56), [[(0, up - .0020), (.001, up - .0016)]], 'cover', cap=[.75, .5, .25], bend=(.42, .42), place=at, shade=False)


def pill(name, w, h, y0, y1, r, material, place):
    o = rounded(w, h, min(w, h) / 2 * .80, 8, (2, 3), 2.1)
    loft(name, o, [[(0, y0), (0, y1 - r)], arc((r, y1 - r), r, 0, 90, 4)], material, cap=[.6], place=place)


def phone():
    fresh()
    SW = .672
    SH = SW * 1957 / 900
    BEZEL = .0205
    W, H, T = SW + 2 * BEZEL, SH + 2 * BEZEL, .083
    f = T / 2
    R = .122
    seams = (H / 2 - .178, -H / 2 + .178)
    marks = [s + d for s in seams for d in (-.0032, .0032)]
    o = rounded(W, H, R, 20, (6, 10), marks=marks)
    # the titanium band: soft shoulders, sides that are almost flat, and flush antenna seams
    e = .0105
    loft('frame', o, [arc((e, -f + e), e, -90, 0, 7)[:-1] + [(0, -f + e), (-.0006, -.012), (-.0006, .012), (0, f - e)] + arc((e, f - e), e, 0, 90, 7)[1:]],
         'frame', band=(seams, .0032, 'seam'))
    for s in (-1, 1):                                                # a hairline of shadow between metal and glass
        run = [(e, s * f), (e + .0004, s * (f - .0018)), (e + .0024, s * (f - .0018))]
        loft('gasket', o, [run if s > 0 else run[::-1]], 'gasket')
    g = e + .0020
    loft('front glass', o, [arc((g + .0035, -f + .0030), .0035, 0, -90, 5, .0036)[::-1]], 'front', shade=False)
    flat('front face', o, -f - .0006, 'front', inset=g + .0034)
    flat('screen', o, -f - .0009, 'screen', inset=BEZEL, uv=lambda x, y, z: (x / SW + .5, z / SH + .5))
    # the island: simply black, as the real one is, with the faint eye of the camera in it
    iz = SH / 2 - .0545
    at = Matrix.Translation((0, 0, iz))
    flat('island', rounded(.2070, .0605, .03025, 18, (4, 1), 2.02), -f - .0013, 'island', place=at)
    eye = Matrix.Translation((.0715, 0, iz))
    flat('eye ring', circle(.0150, 40), -f - .0021, 'eye ring', place=eye)
    flat('eye', circle(.0092, 32), -f - .0029, 'eye', place=eye)

    # the back: one sheet of frosted glass
    back_uv = lambda x, y, z: (.5 - x / W, z / H + .5)
    y = f + .0008
    loft('back', o, [arc((g + .0060, y - .0060), .0060, 25, 90, 6)], 'back', cap=[.94, .86, .72, .55, .36, .18], bend=(.17, .13), uv=back_uv, shade=False)
    # the camera plateau grows out of the same sheet: a hollow at its foot, a round shoulder above
    P, up = .388, .0185
    PU = P + .02                                                     # the width its picture of shadows covers
    px, pz = W / 2 - .0185 - P / 2 - .004, H / 2 - .0185 - P / 2 - .004
    at = Matrix.Translation((px, .0004, pz))                         # a hair above the sheet, so the two never flicker
    hollow, shoulder = .0065, .0085
    op = rounded(P, P, .104, 18, (5, 5))
    loft('plateau', op, [[(d, yy) for d, yy in [(-hollow + hollow * math.sin(q), y + hollow - hollow * math.cos(q)) for q in np.linspace(0, math.pi / 2, 7)]]
                         + arc((shoulder, y + up - shoulder), shoulder, 0, 90, 8)], 'plateau', cap=[.9, .75, .5, .25], bend=(.09, .09), place=at, uv=lambda x, yy, z: (.5 - x / PU, z / PU + .5), shade=False)
    top = y + up + .0004
    q, r = .0900, .0800                                              # seen from behind: two at the outer edge, one beside them
    for dx, dz in ((q - .004, q), (q - .004, -q), (-q + .004, 0)):
        lens(px + dx, top - .0005, pz + dz, r)
    fx = px - q + .004
    at = Matrix.Translation((fx, top, pz + .131))
    loft('flash rim', circle(.0265, 40), [[(0, -.001), (0, .0006), (.0015, .0014), (.0030, .0010)]], 'collar', place=at)
    rings = []
    for k in range(5):                                               # the flash is a pressed lens: fine rings
        a = .0030 + k * .0042
        rings.append([(a, .0007), (a + .0034, .0015), (a + .0042, .0007)])
    loft('flash', circle(.0265, 40), rings, 'flash', cap=[.4], place=at)
    at = Matrix.Translation((fx, top, pz - .131))
    flat('lidar', circle(.0240, 40), .0005, 'lidar', place=at, facing=1)
    flat('mic', circle(.0042, 16), .0005, 'pupil', place=Matrix.Translation((fx + .060, top, pz + .131)), facing=1)
    # the sign of the app in polished metal, as it is drawn in src/components/Mark.astro
    k = .150 / 412
    pts = []
    a0, a1 = math.atan2(-186.7, 87.06), math.atan2(80.49, 189.62)
    for a in np.linspace(a0, a1 - 2 * math.pi, 72):
        pts.append((206 * math.cos(a), 206 * math.sin(a)))
    c = (97.41, -37.39)
    b0, b1 = math.atan2(80.49 - c[1], 189.62 - c[0]), math.atan2(-186.7 - c[1], 87.06 - c[0])
    for b in np.linspace(b0, b1 + 2 * math.pi, 72)[1:-1]:
        pts.append((c[0] + 149.66 * math.cos(b), c[1] + 149.66 * math.sin(b)))
    n = 72
    inner = [pts[0]] + pts[72:][::-1] + [pts[71]]                    # both edges from tip to tip
    outer = pts[:72]
    V = [(-x * k, y + .0004, -z * k) for x, z in outer] + [(-x * k, y + .0004, -z * k) for x, z in inner]
    N = [(v[0] * 2.2, 1, v[2] * 2.2) for v in V]
    mesh('sign', V, N, [(i, i + 1, n + i + 1, n + i) for i in range(n - 1)], 'sign', shade=False)

    # buttons stand a little proud of the band, each in its own thin gap
    side = lambda s, z: Matrix.Translation((s * W / 2, 0, z)) @ Matrix(((0, s, 0, 0), (s, 0, 0, 0), (0, 0, 1, 0), (0, 0, 0, 1)))
    for s, z, h in ((1, .205, .205), (-1, .462, .068), (-1, .318, .122), (-1, .168, .122)):
        place = Matrix.Translation((s * W / 2, 0, z)) @ Matrix(((0, s, 0, 0), (1, 0, 0, 0), (0, 0, 1, 0), (0, 0, 0, 1)))
        flat('gap', rounded(.0345, h + .005, .0165, 8, (2, 3), 2.1), .0012, 'gasket', place=place, facing=1)
        pill('button', .0295, h, -.002, .0062, .0028, 'frame button', place)
    # the bottom edge
    down = lambda x: Matrix.Translation((x, 0, -H / 2)) @ Matrix(((1, 0, 0, 0), (0, 0, 1, 0), (0, -1, 0, 0), (0, 0, 0, 1)))
    flat('port', rounded(.088, .027, .0134, 8, (2, 1), 2.05), .0010, 'barrel', place=down(0), facing=1)
    for i in range(6):
        for s in (-1, 1):
            flat('hole', circle(.0070, 16), .0010, 'barrel', place=down(s * (.098 + i * .0255)), facing=1)

    tree = store_shadows(.055)
    # the shadow of the plateau on the back is a small picture: the sheet itself has few points
    w, h = 160, 336
    img = np.ones((h, w), np.float32)
    for j in range(h):
        z = ((j + .5) / h - .5) * H
        if z < pz - P / 2 - .07:
            continue
        for i in range(w):
            x = (.5 - (i + .5) / w) * W
            if abs(x - px) < P / 2 + .07:
                img[j, i] = openness(tree, Vector((x, y, z)), Vector((0, 1, 0)), .055)
    attach('back', picture('back-shadow', blur(img, 2), True))
    # and so are the shadows of the cameras on the plateau
    n = 224
    img = np.ones((n, n), np.float32)
    for j in range(n):
        for i in range(n):
            x, z = (.5 - (i + .5) / n) * PU, ((j + .5) / n - .5) * PU
            img[j, i] = openness(tree, Vector((px + x, top, pz + z)), Vector((0, 1, 0)), .055)
    attach('plateau', picture('plateau-shadow', blur(img, 2), True))
    export('phone')


# ------------------------------------------------------------------ the watch
def wrist(n=96):
    """The way of the band round the wrist, from inside the case, over the top and back to the case."""
    cy, sy, sz, p = .272, .280, .322, 3.0
    pts = []
    for a in np.linspace(0, 2 * math.pi, 6000):
        c, s = math.cos(a), math.sin(a)
        pts.append((cy - sy * math.copysign(abs(c) ** (2 / p), c), sz * math.copysign(abs(s) ** (2 / p), s)))
    pts = np.array(pts)
    front = (pts[:, 0] < .12) & (np.abs(pts[:, 1]) < .188)          # the stretch that the case takes
    keep = pts[~front]
    run = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(keep, axis=0), axis=1))])
    at = np.linspace(0, run[-1], n)
    q = np.stack([np.interp(at, run, keep[:, 0]), np.interp(at, run, keep[:, 1])], 1)
    for _ in range(6):
        q[1:-1] = (q[:-2] + q[1:-1] * 2 + q[2:]) / 4
    return q, np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(q, axis=0), axis=1))])


def band(H):
    line, run = wrist(150)
    total = run[-1]
    t = np.gradient(line, axis=0)
    t /= np.linalg.norm(t, axis=1)[:, None]
    out = np.stack([t[:, 1], -t[:, 0]], 1)                           # away from the wrist (y, z)
    mid = line.mean(0)
    if ((line - mid) * out).sum() < 0:
        out = -out
    around = 44

    def section(w, th):
        pts = []
        for j in range(around):
            a = 2 * math.pi * j / around
            c, s = math.cos(a), math.sin(a)
            pts.append((w * math.copysign(abs(c) ** .34, c), th * math.copysign(abs(s) ** .72, s)))
        return with_normals(pts)

    def at(s):
        """The point of the way at the distance s, and the direction away from the wrist there."""
        f = lambda a: np.interp(s, run, a)
        o = np.array([f(out[:, 0]), f(out[:, 1])])
        return np.array([f(line[:, 0]), f(line[:, 1])]), o / np.linalg.norm(o)

    def width(s):
        k = min(1, max(0, (s - .02) / .20))
        return .1480 - .0260 * k * k * (3 - 2 * k)

    def piece(name, rows, uv):
        V, N, U, F = [], [], [], []
        for s, w, th, lean in rows:                                  # lean: how far the normal tips along the way (a lip)
            p, n = section(w, th)
            side = np.r_[0, np.cumsum(np.linalg.norm(np.diff(np.r_[p, p[:1]], axis=0), axis=1))]
            q, o = at(s)
            along = np.array([-o[1], o[0]])
            if along @ np.array([np.interp(s, run, t[:, 0]), np.interp(s, run, t[:, 1])]) < 0:
                along = -along
            c, e = math.cos(lean), math.sin(lean)
            for j in range(around + 1):
                a = j % around
                y, z = q + o * p[a][1]
                V.append((p[a][0], y, z))
                N.append((n[a][0] * c, *(o * n[a][1] * c + along * e)))
                U.append((side[j] / .060, s / .060))
        m = around + 1
        for i in range(len(rows) - 1):
            F += [(i * m + j, i * m + j + 1, (i + 1) * m + j + 1, (i + 1) * m + j) for j in range(around)]
        mesh(name, V, N, F, name, U if uv else None)

    # the smooth tip that slides into the case ends in a round lip; the cloth comes out from under it
    L, C = .0560, .0530
    tip = [(s, width(s) + .0012, .0130, 0) for s in np.linspace(0, L - .0022, 7)]
    for q in (30, 55, 75, 90):
        k = math.radians(q)
        tip.append((L - .0022 + .0022 * math.sin(k), width(L) + .0012 - .0040 * (1 - math.cos(k)), .0130 - .0055 * (1 - math.cos(k)), k * .95))
    piece('lug', tip, False)
    piece('lug', [(total - s, w, th, -k) for s, w, th, k in reversed(tip)], False)
    cloth = []
    near = [0, .002, .004, .006, .0085, .0115, .016, .022]
    for s in [C + d for d in near] + list(np.linspace(C + .032, total - C - .032, 118)) + [total - C - d for d in reversed(near)]:
        e = min(s, total - s)
        g = min(1, (e - C) / .0135)
        rise = math.sqrt(max(0, 1 - (1 - g) ** 2))
        lean = (1 - g) * .7 * (-1 if s < total / 2 else 1)
        cloth.append((s, width(e) - .0030 * (1 - rise), .0070 + .0090 * rise, lean))
    piece('band', cloth, True)


def watch():
    fresh()
    SW = .340
    SH = SW * 1455 / 1188
    B = .0275
    W, H = SW + 2 * B, SH + 2 * B
    o = rounded(W, H, .118, 22, (6, 6), 2.35)
    # the case: a soft pebble of metal, widest in the middle, drawn in under the wrist side
    y0, y1 = -.0290, .0480
    loft('case', o, [arc((.0065, y0 + .0040), .0040, -90, 0, 4)[:-1] + [(.0025 - .0025 * math.sin(q), y0 + .0040 + .016 * q / (math.pi / 2)) for q in np.linspace(0, math.pi / 2, 5)]
                     + [(0, .004)] + arc((.052, .008), .052, 8, 88, 12, y1 - .008)], 'case', cap=[.7])
    loft('gasket', o, [[(.0115, y0 - .0012), (.0064, y0 - .0012)], [(.0064, y0 - .0012), (.0064, y0 + .001)]], 'gasket')
    # the crystal flows over the edge and down to the metal
    top, rim, e = -.0475, y0 - .0010, .0068
    deep, wide = rim - top, .0240
    loft('crystal', o, [[(e + wide * (1 - math.sin(q) ** 1.0), top + deep * (1 - math.cos(q))) for q in np.linspace(.0, math.pi / 2, 14)]], 'front', shade=False)
    flat('crystal face', o, top, 'front', inset=e + wide)
    flat('screen', rounded(SW, SH, .071, 20, (6, 6), 2.2), top - .0004, 'screen', uv=lambda x, y, z: (x / SW + .5, z / SH + .5))
    # the side that rests on the skin
    loft('dome', circle(.150, 64), [[(0, y1 - .002)] + [(.150 * (1 - math.cos(q)), y1 + .013 * math.sin(q)) for q in np.linspace(.1, 1.3, 8)]], 'front', cap=[.5])

    # the crown: fine ridges, a smooth cap with a hollow in it, a dark ring at its root
    right = lambda x, z: Matrix.Translation((x, -.0015, z)) @ Matrix(((0, 1, 0, 0), (1, 0, 0, 0), (0, 0, 1, 0), (0, 0, 0, 1)))
    at, r = right(W / 2 - .0022, .0930), .0345
    loft('crown well', circle(r + .0035, 56), [[(0, -.002), (0, .0028)], [(0, .0028), (.006, .0024)]], 'gasket', place=at)
    up = .0215
    loft('crown', fluted(r, 56, .0020), [[(.0016, .0035), (.0004, .0050)], [(.0004, .0050), (0, .0060), (0, up - .0035), (.0007, up - .0015)]], 'crown', place=at)
    loft('crown cap', circle(r - .0012, 72), [arc((.0030, up - .0030), .0030, 0, 90, 5), [(.0030, up), (.0072, up)], [(.0072, up), (.0086, up - .0012)], [(.0086, up - .0012), (.0100, up - .0012)]],
         'crown', cap=[.8, .5, .25], bend=(-.24, -.24), place=at)
    # the side button, nearly flush
    at = right(W / 2 - .0006, -.0720)
    flat('gap', rounded(.0265, .1185, .0128, 10, (2, 3), 2.05), .0010, 'gasket', place=at, facing=1)
    pill('side button', .0220, .1140, -.002, .0042, .0022, 'case', at)
    # speaker and microphone on the other side
    left = lambda z: Matrix.Translation((-W / 2, -.0015, z)) @ Matrix(((0, -1, 0, 0), (1, 0, 0, 0), (0, 0, 1, 0), (0, 0, 0, 1)))
    for z, h in ((.052, .060), (-.024, .060)):
        flat('slot', rounded(.0068, h, .0033, 6, (1, 3), 2.0), .0007, 'gasket', place=left(z), facing=1)
    flat('mic', circle(.0034, 14), .0007, 'gasket', place=left(-.078), facing=1)
    band(H)

    store_shadows(.060)
    slope, shade = weave()
    attach('band', picture('weave', shade, False))
    attach('band', picture('weave-slope', slope, True), True)
    export('watch')


if __name__ == '__main__':
    phone()
    watch()
