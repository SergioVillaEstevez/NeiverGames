"""Builds every 3D asset of the NeiverGames world from code.

blender -b -P tools/world/build_models.py -- out.glb [preview_dir]
Front of every object is -Y here, which the glTF exporter turns into +Z.
"""
import bpy, bmesh, math, random, sys
from mathutils import Vector, Matrix

args = sys.argv[sys.argv.index('--') + 1:]
OUT = args[0]
PREVIEW = args[1] if len(args) > 1 else None
random.seed(7)
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene

# ---------------------------------------------------------------- materials
MATS = {}
def mat(name, color, metal=0.0, rough=0.4, emit=None, strength=1.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    c = tuple(((int(color[i:i+2], 16) / 255) ** 2.2) for i in (1, 3, 5)) + (1,)
    b.inputs['Base Color'].default_value = c
    b.inputs['Metallic'].default_value = metal
    b.inputs['Roughness'].default_value = rough
    if emit:
        e = tuple(((int(emit[i:i+2], 16) / 255) ** 2.2) for i in (1, 3, 5)) + (1,)
        b.inputs['Emission Color'].default_value = e
        b.inputs['Emission Strength'].default_value = strength
    MATS[name] = m
mat('steel_dark', '#2a3238', 0.9, 0.42)
mat('steel', '#b9c4c9', 1.0, 0.22)
mat('gold', '#e0a23a', 1.0, 0.24)
mat('cream', '#f6ead2', 0.0, 0.28)
mat('red', '#e2381b', 0.05, 0.25)
mat('teal', '#0c8f93', 0.1, 0.22)
mat('yellow', '#f7b512', 0.05, 0.25)
mat('rubber', '#15181a', 0.0, 0.85)
mat('glass', '#0a1a20', 0.6, 0.06)
mat('leather', '#5a2c18', 0.0, 0.7)
mat('scale', '#12433f', 0.55, 0.34)
mat('scale_dark', '#0c2524', 0.4, 0.5)
mat('bone', '#e9d9b4', 0.0, 0.45)
mat('mouth', '#7c1414', 0.0, 0.4)
mat('rock', '#6d6259', 0.0, 0.9)
mat('glow_hot', '#000000', 0, 1, '#ff6a1c', 6)
mat('glow_cyan', '#000000', 0, 1, '#58e6ff', 6)
mat('glow_white', '#000000', 0, 1, '#fff1cf', 6)

# ---------------------------------------------------------------- helpers
def new_obj(name, bm, material):
    me = bpy.data.meshes.new(name)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new(name, me)
    scene.collection.objects.link(o)
    me.materials.append(MATS[material])
    return o

def apply_mods(o):
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(o.evaluated_get(dg))
    o.modifiers.clear()
    o.data = me
    return o

def bevel(o, w=0.05, seg=2, angle=35):
    m = o.modifiers.new('b', 'BEVEL'); m.width = w; m.segments = seg
    m.limit_method = 'ANGLE'; m.angle_limit = math.radians(angle); m.harden_normals = False
    return apply_mods(o)

def subsurf(o, lv=2):
    m = o.modifiers.new('s', 'SUBSURF'); m.levels = lv; m.render_levels = lv
    return apply_mods(o)

def xf(o, loc=(0, 0, 0), rot=(0, 0, 0), sc=(1, 1, 1)):
    from mathutils import Euler
    m = Matrix.Translation(loc) @ Euler([math.radians(r) for r in rot]).to_matrix().to_4x4() @ Matrix.Diagonal((*sc, 1))
    o.data.transform(m)
    if m.determinant() < 0: o.data.flip_normals()
    return o

def dup(o):
    c = bpy.data.objects.new(o.name, o.data.copy()); scene.collection.objects.link(c); return c

def mirror(o):
    return [o, xf(dup(o), sc=(-1, 1, 1))]

def box(sx, sy, sz, material, b=0.05, seg=2):
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1)
    bmesh.ops.scale(bm, vec=(sx, sy, sz), verts=bm.verts)
    o = new_obj('box', bm, material)
    return bevel(o, b, seg) if b else o

def cyl(r, h, material, seg=24, r2=None, b=0.04, axis='Z'):
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=seg, radius1=r, radius2=r if r2 is None else r2, depth=h)
    o = new_obj('cyl', bm, material)
    if b: bevel(o, b, 2)
    if axis == 'Y': xf(o, rot=(90, 0, 0))
    if axis == 'X': xf(o, rot=(0, 90, 0))
    return o

def sphere(r, material, seg=20, ring=12):
    bm = bmesh.new(); bmesh.ops.create_uvsphere(bm, u_segments=seg, v_segments=ring, radius=r)
    return new_obj('sph', bm, material)

def lathe(profile, material, seg=32, axis='Z'):
    """profile: list of (radius, height)."""
    bm = bmesh.new(); rings = []
    for r, h in profile:
        rings.append([bm.verts.new((r * math.cos(2*math.pi*i/seg), r * math.sin(2*math.pi*i/seg), h)) for i in range(seg)] if r > 1e-4 else [bm.verts.new((0, 0, h))])
    for a, b in zip(rings, rings[1:]):
        for i in range(seg):
            j = (i + 1) % seg
            vs = []
            for v in (a[i % len(a)], a[j % len(a)], b[j % len(b)], b[i % len(b)]):
                if v not in vs: vs.append(v)
            if len(vs) > 2: bm.faces.new(vs)
    o = new_obj('lathe', bm, material)
    if axis == 'X': xf(o, rot=(0, 90, 0))
    if axis == 'Y': xf(o, rot=(90, 0, 0))
    return o

def loft(sections, material, cap=True):
    bm = bmesh.new()
    rings = [[bm.verts.new(p) for p in s] for s in sections]
    n = len(rings[0])
    for a, b in zip(rings, rings[1:]):
        for i in range(n):
            bm.faces.new((a[i], a[(i+1) % n], b[(i+1) % n], b[i]))
    if cap:
        bm.faces.new(rings[0]); bm.faces.new(rings[-1])
    return new_obj('loft', bm, material)

def sup(y, w, top, bot, z=0, n=3.0, k=16, x=0):
    """superellipse section in the XZ plane"""
    pts = []
    for i in range(k):
        a = 2 * math.pi * (i + 0.5) / k
        c, s = math.cos(a), math.sin(a)
        h = top if s > 0 else bot
        pts.append((x + w * math.copysign(abs(c) ** (2/n), c), y, z + h * math.copysign(abs(s) ** (2/n), s)))
    return pts

def plate(points, thick, material, b=0.06, seg=2):
    """flat polygon in XY extruded along Z, centred"""
    bm = bmesh.new()
    f = bm.faces.new([bm.verts.new((x, y, -thick/2)) for x, y in points])
    r = bmesh.ops.extrude_face_region(bm, geom=[f])
    bmesh.ops.translate(bm, vec=(0, 0, thick), verts=[v for v in r['geom'] if isinstance(v, bmesh.types.BMVert)])
    o = new_obj('plate', bm, material)
    return bevel(o, b, seg) if b else o

def sweep(pts, radii, material, sides=10, flat=1.0):
    pts = [Vector(p) for p in pts]; bm = bmesh.new(); rings = []
    up = Vector((0, 0, 1))
    for i, p in enumerate(pts):
        t = (pts[min(i+1, len(pts)-1)] - pts[max(i-1, 0)]).normalized()
        s = t.cross(up); s = s.normalized() if s.length > 1e-3 else Vector((1, 0, 0))
        u = s.cross(t)
        rings.append([bm.verts.new(p + (s * math.cos(a) * flat + u * math.sin(a)) * radii[i]) for a in [2*math.pi*k/sides for k in range(sides)]])
    for a, b in zip(rings, rings[1:]):
        for i in range(sides):
            bm.faces.new((a[i], a[(i+1) % sides], b[(i+1) % sides], b[i]))
    bm.faces.new(rings[0]); bm.faces.new(rings[-1])
    return new_obj('sweep', bm, material)

def bez(p0, p1, p2, p3, n):
    p0, p1, p2, p3 = map(Vector, (p0, p1, p2, p3))
    return [(1-t)**3*p0 + 3*(1-t)**2*t*p1 + 3*(1-t)*t*t*p2 + t**3*p3 for t in [i/n for i in range(n+1)]]

def join(name, objs, smooth=38):
    flat = []
    for o in objs: flat += o if isinstance(o, list) else [o]
    bpy.ops.object.select_all(action='DESELECT')
    for o in flat: o.select_set(True)
    bpy.context.view_layer.objects.active = flat[0]
    bpy.ops.object.join()
    o = bpy.context.view_layer.objects.active
    o.name = name; o.data.name = name
    bpy.ops.object.shade_smooth_by_angle(angle=math.radians(smooth))
    apply_mods(o)
    return o

# ---------------------------------------------------------------- letters
# Own letterforms: heavy, chamfered, with slanted terminals. Height is 10.
GLYPHS = {
 'N': [[(0,0),(2.8,0),(2.8,5.3),(5.7,0),(7.4,0),(8.6,1.2),(8.6,10),(5.8,10),(5.8,4.7),(2.9,10),(1.2,10),(0,8.8)]],
 'E': [[(0,1.2),(1.2,0),(7.9,0),(7.3,2.6),(2.9,2.6),(2.9,3.75),(6.5,3.75),(6.1,6.15),(2.9,6.15),(2.9,7.4),(7.3,7.4),(7.9,10),(0,10)]],
 'I': [[(0,0),(2.1,0),(3.1,1),(3.1,10),(1,10),(0,9)]],
 'V': [[(0,10),(3.1,10),(4.5,4.3),(5.9,10),(9,10),(6.3,0),(2.7,0)]],
 'R': [[(0,0),(2.9,0),(2.9,3),(3.5,3),(5.1,0),(8.5,0),(6.7,3.5),(8.2,5),(8.2,8.5),(6.7,10),(0,10)],[(2.9,5.3),(5.3,5.3),(5.3,7.5),(2.9,7.5)]],
 'G': [[(1.5,0),(8.2,0),(8.2,5.7),(4.3,5.7),(4.3,3.7),(5.4,3.7),(5.4,2.6),(2.9,2.6),(2.9,7.4),(7.6,7.4),(8.2,10),(1.5,10),(0,8.5),(0,1.5)]],
 'A': [[(0,0),(3,0),(3.45,1.8),(5.55,1.8),(6,0),(9,0),(6.4,10),(2.6,10)],[(3.85,4),(5.15,4),(4.5,7)]],
 'M': [[(0,0),(2.8,0),(2.8,5),(5.1,1.5),(7.4,5),(7.4,0),(10.2,0),(10.2,10),(7.7,10),(5.1,5.9),(2.5,10),(0,10)]],
 'S': [[(0,0),(6.5,0),(8,1.5),(8,4.9),(6.7,6.2),(2.9,6.2),(2.9,7.4),(7.4,7.4),(8,10),(1.5,10),(0,8.5),(0,5.1),(1.3,3.8),(5.1,3.8),(5.1,2.6),(0.6,2.6)]],
}
def glyph_mesh(loops, w, offset, extrude, bev, z, material, res=2):
    cu = bpy.data.curves.new('g', 'CURVE'); cu.dimensions = '2D'; cu.fill_mode = 'BOTH'
    for loop in loops:
        sp = cu.splines.new('POLY'); sp.points.add(len(loop) - 1); sp.use_cyclic_u = True
        for p, (x, y) in zip(sp.points, loop): p.co = (x - w/2, y, 0, 1)
    cu.extrude = extrude; cu.bevel_depth = bev; cu.bevel_resolution = res; cu.offset = offset - bev
    o = bpy.data.objects.new('g', cu); scene.collection.objects.link(o)
    bpy.context.view_layer.update()
    me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    m = bpy.data.objects.new('g', me); scene.collection.objects.link(m)
    bpy.data.objects.remove(o)
    me.materials.clear(); me.materials.append(MATS[material])
    bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(me); bm.free()
    return xf(xf(m, loc=(0, 0, z)), rot=(90, 0, 0))

def letter(ch, face):
    loops = GLYPHS[ch]; w = max(x for x, _ in loops[0])
    parts = [glyph_mesh(loops, w, 0, 2.3, 0.22, 0, 'steel_dark')]
    parts.append(glyph_mesh(loops, w, 0.0, 0.28, 0.12, 2.75, 'gold'))
    parts.append(glyph_mesh(loops, w, -0.34, 0.1, 0.03, 3.1, 'glow_hot', 0))
    parts.append(glyph_mesh(loops, w, -0.46, 0.32, 0.17, 3.2, face, 3))
    for z in (-1.7, -0.55, 0.6, 1.75):
        parts.append(glyph_mesh(loops, w, 0.16, 0.3, 0.07, z, 'steel_dark', 1))
    parts.append(glyph_mesh(loops, w, 0.06, 0.07, 0.01, 1.18, 'glow_hot', 0))
    return join(f'L_{ch}_{face}', parts, 30)

assets = []
for ch in 'NEIVR': assets.append(letter(ch, 'cream'))
for ch in 'GAMES': assets.append(letter(ch, 'red'))

# ---------------------------------------------------------------- ship
def build_ship():
    p = []
    S = [(-8,.06,.05,.05,-.12),(-7.2,.3,.16,.16,-.1),(-5.5,.66,.36,.32,-.05),(-3.5,1.0,.6,.45,0),(-1,1.35,.85,.6,0),(1.5,1.6,.95,.7,0),(3.6,1.45,.85,.65,0),(5,1.05,.62,.5,0)]
    p.append(subsurf(loft([sup(y, w, t, b, z, 3.2, 12) for y, w, t, b, z in S], 'cream'), 2))
    p.append(subsurf(loft([sup(y, w*1.02, t*1.03, b*1.03, z, 3.2, 12) for y, w, t, b, z in [(1.1,1.57,.94,.69,0),(1.15,1.58,.94,.69,0),(1.9,1.61,.95,.7,0),(1.95,1.61,.95,.7,0)]], 'red'), 2))
    p.append(subsurf(loft([sup(y, w, t, .2, z, 2.4, 10) for y, w, t, z in [(-4.6,.1,.05,.36),(-4,.38,.3,.38),(-2.9,.56,.62,.45),(-1.5,.6,.68,.6),(-.2,.42,.42,.72),(.5,.12,.1,.8)]], 'glass'), 2))
    p.append(xf(box(.5, 3.6, .5, 'steel_dark', .1), loc=(0, 2.6, .95)))
    for i in range(6): p.append(xf(box(.75, .22, .25, 'steel', .05), loc=(0, 1.3 + i*.5, 1.15)))
    wing = [(1.0,-1.6),(3.2,-.2),(8.2,4.6),(8.4,6.2),(7.4,6.0),(5.2,4.4),(1.0,4.2)]
    w1 = xf(plate(wing, .26, 'cream', .1), rot=(0, 7, 0), loc=(0, 0, -.05))
    p += mirror(w1)
    p += mirror(xf(plate([(6.1,2.9),(8.2,4.75),(8.35,6.1),(7.5,5.9),(6.1,4.95)], .36, 'red', .08), rot=(0, 7, 0), loc=(0, 0, -.05)))
    p += mirror(xf(plate([(2.6,1.0),(4.8,2.6),(4.8,3.6),(2.6,3.4)], .36, 'steel_dark', .08), rot=(0, 7, 0), loc=(0, 0, -.05)))
    p += mirror(xf(plate([(.6,-6.1),(2.4,-4.7),(2.4,-4.2),(.7,-4.6)], .14, 'red', .05), loc=(0, 0, -.05)))
    nac = lathe([(0,-2.6),(.5,-2.6),(.72,-2.3),(.78,-1.2),(.82,-1.1),(.82,-.8),(.78,-.7),(.8,1.4),(.9,1.5),(.9,1.9),(.74,2.1),(.66,2.8),(.56,2.8),(.5,2.2),(0,2.2)], 'steel_dark', 28, 'Y')
    xf(nac, rot=(180, 0, 0)); p += mirror(xf(nac, loc=(2.15, 3, .42)))
    p += mirror(xf(lathe([(0,0),(.5,0)], 'glow_cyan', 24, 'Y'), loc=(2.15, 5.3, .42)))
    p += mirror(xf(lathe([(.79,0),(.86,.05),(.86,.55),(.79,.6)], 'cream', 28, 'Y'), loc=(2.15, 2.6, .42)))
    p += mirror(xf(lathe([(0,0),(.46,0)], 'glow_hot', 20, 'Y'), loc=(2.15, .38, .42)))
    fin = plate([(0,0),(2.5,0),(3.1,2.4),(2.3,2.5)], .16, 'cream', .06)
    xf(fin, rot=(90, 0, 90)); p += mirror(xf(fin, rot=(0, 18, 0), loc=(2.3, 2.9, 1.0)))
    p += mirror(xf(cyl(.11, 4.2, 'steel_dark', 10, axis='Y'), loc=(8.25, 3.6, -1.05)))
    p += mirror(xf(cyl(.2, 1.6, 'steel', 12, axis='Y'), loc=(8.25, 5, -1.05)))
    p += mirror(xf(cyl(.09, 3.2, 'steel', 10, axis='Y'), loc=(.75, -5.2, -.3)))
    for _ in range(34):
        s = random.choice((-1, 1)); y = random.uniform(-1, 4)
        p.append(xf(box(random.uniform(.1,.4), random.uniform(.15,.7), .12, 'steel_dark', .02, 1), loc=(s*random.uniform(.4,1.0), y, .78), rot=(0, s*18, 0)))
    return join('ship', p)
assets.append(build_ship())

# ---------------------------------------------------------------- rally car
def build_car():
    p = []
    S = [(-4.7,1.3,.28,.3,.95),(-4.3,1.75,.4,.42,.98),(-3,1.9,.52,.5,1.05),(-1.4,1.92,.66,.5,1.1),(.4,1.95,.72,.5,1.12),(2.4,1.95,.8,.45,1.15),(4,1.8,.72,.3,1.22),(4.5,1.6,.5,.2,1.25)]
    p.append(subsurf(loft([sup(y, w, t, b, z, 4.5, 16) for y, w, t, b, z in S], 'teal'), 2))
    C = [(-1.9,1.35,.05,1.6),(-1.0,1.42,.62,1.62),(-.1,1.42,1.12,1.65),(1.4,1.4,1.16,1.65),(2.5,1.3,.75,1.7),(3.4,1.15,.1,1.75)]
    p.append(subsurf(loft([sup(y, w, t, .2, z, 3.4, 14) for y, w, t, z in C], 'glass'), 2))
    p.append(xf(box(2.35, 1.95, .16, 'cream', .07), loc=(0, .65, 2.82)))
    for sx in (-1, 1):
        p.append(sweep([(sx*1.5,-1.75,1.72),(sx*1.38,-.9,2.3),(sx*1.2,-.2,2.78)], [.1]*3, 'teal', 8))
        p.append(sweep([(sx*1.2,1.6,2.8),(sx*1.25,2.5,2.4),(sx*1.3,3.4,1.9)], [.12]*3, 'teal', 8))
        p.append(sweep([(sx*1.44,.75,1.7),(sx*1.26,.75,2.8)], [.11]*2, 'teal', 8))
    p.append(xf(box(.5, 3.3, .07, 'cream', .03), loc=(-.35, -3.05, 1.56), rot=(3.6, 0, 0)))
    p.append(xf(box(.18, 3.3, .07, 'red', .03), loc=(.1, -3.05, 1.56), rot=(3.6, 0, 0)))
    for y in (-2.9, 2.75):
        for s in (-1, 1):
            arc = []
            for i in range(11):
                a = math.radians(-12 + 204 * i / 10)
                arc.append([(s*1.35, y - 1.5*math.cos(a), .95 + 1.5*math.sin(a)), (s*2.45, y - 1.42*math.cos(a), .95 + 1.42*math.sin(a)), (s*2.5, y - 1.62*math.cos(a), .95 + 1.6*math.sin(a)), (s*1.35, y - 1.72*math.cos(a), .95 + 1.72*math.sin(a))])
            p.append(bevel(loft(arc, 'teal'), .06, 2, 50))
    p.append(xf(box(3.5, .4, .5, 'steel_dark', .12), loc=(0, -4.75, .78)))
    p.append(xf(box(3.0, .7, .12, 'steel', .04), loc=(0, -4.8, .42), rot=(18, 0, 0)))
    p += mirror(xf(box(.35, 4.2, .35, 'steel_dark', .1), loc=(1.95, 0, .62)))
    p += mirror(xf(cyl(.33, .25, 'glow_white', 20, axis='Y'), loc=(1.25, -4.68, 1.2)))
    p += mirror(xf(cyl(.4, .2, 'steel_dark', 20, axis='Y'), loc=(1.25, -4.62, 1.2)))
    for i in range(4):
        x = -.9 + i*.6
        p.append(xf(cyl(.24, .3, 'steel_dark', 16, axis='Y'), loc=(x, -.4, 3.12)))
        p.append(xf(cyl(.19, .06, 'glow_white', 16, axis='Y'), loc=(x, -.57, 3.12)))
    p.append(xf(box(4.2, .9, .12, 'red', .05), loc=(0, 4.55, 3.0), rot=(-9, 0, 0)))
    p += mirror(xf(box(.12, 1.3, .8, 'red', .05), loc=(2.1, 4.5, 3.0)))
    p += mirror(xf(box(.12, .5, 1.2, 'steel_dark', .04), loc=(1.1, 4.3, 2.4), rot=(-12, 0, 0)))
    p += mirror(xf(box(.9, .1, .22, 'glow_hot', .03), loc=(1.1, 4.62, 1.4)))
    p += mirror(xf(cyl(.17, .7, 'steel', 14, axis='Y'), loc=(.6, 4.6, .7)))
    p.append(xf(cyl(.9, .3, 'rubber', 24, axis='Y', b=.1), loc=(0, 4.55, 1.9)))
    return join('car', p)
assets.append(build_car())

def build_wheel():
    p = [lathe([(.62,-.52),(.98,-.5),(1.1,-.4),(1.14,-.2),(1.14,.2),(1.1,.4),(.98,.5),(.62,.52)], 'rubber', 36, 'X')]
    for i in range(20):
        a = 360*i/20
        for s in (-1, 1):
            p.append(xf(xf(box(.46, .2, .14, 'rubber', .03, 1), rot=(0, 0, s*18), loc=(s*.26, 0, 1.17)), rot=(a + (9 if s > 0 else 0), 0, 0)))
    p.append(lathe([(.64,-.5),(.66,-.4),(.5,-.1),(.5,.1),(.66,.4),(.64,.5),(.58,.5),(.44,.15),(.2,.18),(.2,.35),(0,.36)], 'steel', 28, 'X'))
    p.append(lathe([(.58,-.5),(.44,-.15),(.2,-.18),(.2,-.35),(0,-.36)], 'steel', 28, 'X'))
    for i in range(5):
        for s in (-1, 1): p.append(xf(xf(box(.12, .17, .5, 'gold', .03), loc=(s*.3, 0, .38)), rot=(72*i, 0, 0)))
    return join('wheel', p)
assets.append(build_wheel())

# ---------------------------------------------------------------- gamepad
def build_pad():
    base = []
    base.append(xf(box(7.4, 4.2, 1.7, 'yellow', .6, 4), loc=(0, .5, 0)))
    for s in (-1, 1):
        base.append(xf(lathe([(0,-.95),(2.0,-.95),(2.5,-.55),(2.6,0),(2.5,.55),(2.0,.95),(0,.95)], 'yellow', 40), loc=(s*3.5, .5, 0)))
        pts = bez((s*4.0,-.2,-.05),(s*5.0,-1.8,-.1),(s*5.5,-3.4,-.4),(s*5.0,-5.2,-.8), 10)
        base.append(sweep(pts, [1.5,1.5,1.48,1.42,1.36,1.3,1.24,1.18,1.1,.95,.5], 'yellow', 20, 1.1))
    body = join('padbody', base)
    m = body.modifiers.new('r', 'REMESH'); m.mode = 'VOXEL'; m.voxel_size = .11; apply_mods(body)
    m = body.modifiers.new('s', 'SMOOTH'); m.iterations = 14; m.factor = .6; apply_mods(body)
    m = body.modifiers.new('d', 'DECIMATE'); m.ratio = .16; apply_mods(body)
    body.data.materials.clear(); body.data.materials.append(MATS['yellow'])
    for f in body.data.polygons: f.material_index = 0
    p = [body]
    p.append(xf(box(3.0, 1.5, .3, 'glass', .14, 3), loc=(0, 1.25, .78)))
    p.append(xf(box(2.3, .09, .34, 'glow_cyan', .02), loc=(0, .78, .8)))
    dp = plate([(-.45,-1.35),(.45,-1.35),(.45,-.45),(1.35,-.45),(1.35,.45),(.45,.45),(.45,1.35),(-.45,1.35),(-.45,.45),(-1.35,.45),(-1.35,-.45),(-.45,-.45)], .5, 'steel_dark', .1, 3)
    p.append(xf(cyl(1.75, .3, 'rubber', 36, b=.1), loc=(-3.5, .9, .86)))
    p.append(xf(dp, loc=(-3.5, .9, 1.12)))
    p.append(xf(cyl(1.75, .3, 'rubber', 36, b=.1), loc=(3.5, .9, .86)))
    for (x, y), m2 in zip(((0,1),(1,0),(0,-1),(-1,0)), ('red','glow_cyan','cream','teal')):
        p.append(xf(lathe([(0,-.3),(.5,-.3),(.5,.12),(.42,.24),(0,.28)], m2, 24), loc=(3.5 + x*.92, .9 + y*.92, 1.12)))
    for s in (-1, 1):
        p.append(xf(cyl(1.12, .3, 'steel', 36, b=.08), loc=(s*1.75, -1.35, .78)))
        p.append(xf(lathe([(0,-.3),(.5,-.3),(.42,.3),(.5,.5),(.86,.62),(.94,.78),(.9,.95),(.74,.9),(.5,.8),(0,.78)], 'rubber', 32), loc=(s*1.75, -1.35, 1.0), rot=(s*7, 9, 0)))
        p.append(xf(box(2.7, .8, .75, 'steel_dark', .25, 3), loc=(s*3.5, 3.0, .12), rot=(0, 0, -s*12)))
        p.append(xf(box(.5, .2, .2, 'cream', .08), loc=(s*.9, .1, .88)))
    return xf(join('pad', p), rot=(90, 0, 0))
assets.append(build_pad())

# ---------------------------------------------------------------- sword
def build_sword():
    p = []
    def sec(z, w, t, f):
        h = w*.36
        return [(-w,0,z),(-h-.05,-t,z),(-h,-t*f,z),(h,-t*f,z),(h+.05,-t,z),(w,0,z),(h+.05,t,z),(h,t*f,z),(-h,t*f,z),(-h-.05,t,z)]
    p.append(loft([sec(0,1.05,.34,.45), sec(-2,1.2,.34,.45), sec(-10,1.0,.3,.45), sec(-11,.98,.28,.9), sec(-13,.75,.22,1), sec(-15.2,.03,.02,1)], 'steel'))
    for s in (-1, 1):
        for i in range(7):
            z = -1.6 - i*1.2
            shapes = [(0,0,.09,.7),(.14*(-1)**i,.2,.3,.09),(-.1*(-1)**i,-.22,.24,.09)]
            for x, dz, w, h in shapes: p.append(xf(box(w, .05, h, 'glow_cyan', 0), loc=(x, s*.17, z+dz)))
    guard = []
    for s in (-1, 1):
        pts = bez((0,0,.25),(s*1.6,0,.5),(s*2.8,0,.2),(s*3.9,0,-1.3), 12)
        guard.append(sweep(pts, [.52,.52,.5,.48,.45,.42,.4,.36,.33,.28,.22,.14,.03], 'gold', 12, .8))
        guard.append(xf(sphere(.3, 'glow_hot', 14, 8), loc=(s*2.1, -.34, .3)))
    p += guard
    p.append(xf(box(1.5, 1.0, 1.1, 'gold', .2, 3), loc=(0, 0, .25)))
    p.append(xf(lathe([(0,-.62),(.42,-.56),(.5,0),(.42,.56),(0,.62)], 'glow_cyan', 6, 'Y'), loc=(0, 0, .25)))
    p.append(xf(cyl(.34, 3.6, 'leather', 16), loc=(0, 0, 2.5)))
    for i in range(11): p.append(xf(lathe([(.33,-.1),(.43,-.05),(.43,.05),(.33,.1)], 'leather' if i % 5 else 'gold', 16), loc=(0, 0, .95 + i*.31), rot=(8, 0, 0)))
    p.append(xf(lathe([(0,-.7),(.5,-.5),(.85,0),(.5,.5),(0,.75)], 'gold', 8), loc=(0, 0, 4.9)))
    p.append(xf(lathe([(0,-.2),(.5,0),(0,.2)], 'glow_cyan', 8, 'Y'), loc=(0, -.62, 4.9)))
    return join('sword', p, 28)
assets.append(build_sword())

# ---------------------------------------------------------------- armoured wyrm
def build_segment():
    """One vertebra. Radius 1, length about 1, head side is -Y."""
    p = []
    p.append(lathe([(.72,-.62),(.8,-.2),(.8,.2),(.72,.62)], 'scale_dark', 20, 'Y'))
    p.append(lathe([(.815,-.06),(.83,0),(.815,.06)], 'glow_hot', 20, 'Y'))
    def shell(a0, a1, r0, r1, y0, y1, material, n, thick=.09):
        secs = []
        for i in range(n+1):
            a = math.radians(a0 + (a1-a0)*i/n); c, s = math.sin(a), math.cos(a)
            secs.append([(c*r, y, s*r) for r, y in ((r0,y0),(r1,y1),(r1-thick,y1),(r0-thick,y0))])
        return bevel(loft(secs, material), .03, 1, 40)
    p.append(shell(-28, 28, .86, 1.12, -.5, .62, 'scale', 4, .12))
    for s in (-1, 1):
        p.append(shell(s*32, s*72, .86, 1.08, -.5, .56, 'scale', 4, .1))
        p.append(shell(s*76, s*116, .84, 1.04, -.5, .5, 'scale', 4, .1))
        p.append(xf(loft([[(-.09,-.2,0),(.09,-.2,0),(.09,.3,0),(-.09,.3,0)],[(-.05,.1,.3),(.05,.1,.3),(.05,.42,.3),(-.05,.42,.3)],[(-.01,.55,.62),(.01,.55,.62),(.01,.6,.62),(-.01,.6,.62)]], 'bone'), loc=(0,0,.95), rot=(0, s*74, 0)))
    p.append(shell(122, 238, .84, .93, -.5, .52, 'bone', 7, .08))
    p.append(xf(loft([[(-.16,-.35,0),(.16,-.35,0),(.16,.4,0),(-.16,.4,0)],[(-.09,.0,.5),(.09,.0,.5),(.09,.5,.5),(-.09,.5,.5)],[(-.01,.72,1.25),(.01,.72,1.25),(.01,.78,1.25),(-.01,.78,1.25)]], 'bone'), loc=(0,0,.92)))
    return join('segment', p, 35)
assets.append(build_segment())

def tooth(l, r): return lathe([(0,0),(r,0),(r*.8,l*.4),(r*.35,l*.8),(0,l)], 'bone', 8)

def build_head():
    p = []
    S = [(1.3,.95,.95,.7,0),(.3,1.2,1.1,.55,.05),(-.8,1.3,1.05,.3,.08),(-1.8,1.05,.72,.2,.05),(-2.9,.78,.5,.18,0),(-3.9,.66,.48,.2,-.02),(-4.5,.42,.32,.16,-.06)]
    p.append(subsurf(loft([sup(y, w, t, b, z, 2.7, 14) for y, w, t, b, z in S], 'scale'), 2))
    p.append(subsurf(loft([sup(y, w, .12, .06, z, 2.5, 10) for y, w, z in [(.6,.8,-.38),(-1,.95,-.26),(-2.9,.6,-.2),(-4.1,.45,-.18)]], 'mouth'), 1))
    # layered plates along the snout and crown
    for i, (y, w, z, r) in enumerate([(-3.9,.42,.44,-4),(-3.25,.5,.5,2),(-2.6,.58,.6,8),(-1.95,.68,.78,13),(-1.2,.8,1.02,12),(-.35,.9,1.16,4)]):
        q = plate([(-w*.5,-.45),(0,-.62),(w*.5,-.45),(w*.62,.25),(0,.55),(-w*.62,.25)], .16, 'scale_dark' if i % 2 else 'scale', .05)
        p.append(xf(q, loc=(0, y, z), rot=(r, 0, 0)))
    for s in (-1, 1):
        brow = bez((s*.45,-2.3,.72),(s*.95,-1.7,1.05),(s*1.35,-.9,1.1),(s*1.5,.2,1.25), 8)
        p.append(sweep(brow, [.08,.18,.25,.28,.28,.26,.2,.13,.03], 'scale_dark', 8, 1.0))
        eye = sphere(.3, 'glow_hot', 16, 10); xf(eye, sc=(.5, 1.25, .62), rot=(14, 0, s*-16), loc=(s*.98, -1.48, .55)); p.append(eye)
        p.append(xf(sphere(.16, 'rubber', 10, 6), sc=(.3, .35, 1.25), loc=(s*1.12, -1.56, .53)))
        horn = bez((s*.7,.1,1.0),(s*1.5,.9,2.3),(s*2.3,2.8,2.7),(s*1.7,4.9,4.3), 14)
        p.append(sweep(horn, [.42*(1-i/14)**.8 + .01 for i in range(15)], 'bone', 12))
        for k in range(5):
            t = horn[1+k]; p.append(xf(lathe([(.3,-.05),(.43-.03*k,0),(.3,.05)], 'bone', 12), loc=tuple(t), rot=(-50, s*25, 0)))
        h2 = bez((s*1.05,.5,.4),(s*1.9,.9,.7),(s*2.5,1.9,.5),(s*2.7,3.1,1.0), 10)
        p.append(sweep(h2, [.28*(1-i/10)**.8 + .01 for i in range(11)], 'bone', 10))
        h3 = bez((s*1.0,.3,-.2),(s*1.6,.8,-.5),(s*2.0,1.5,-.8),(s*2.1,2.4,-.7), 8)
        p.append(sweep(h3, [.22*(1-i/8)**.8 + .01 for i in range(9)], 'bone', 8))
        for i in range(7):
            y = -4.15 + i*.48; w = .46 + .38*(i/6); l = (.72,.34,.46,.34,.42,.3,.26)[i]
            p.append(xf(tooth(l, .1 + l*.07), rot=(180 - 6, s*-7, 0), loc=(s*(w-.07), y, -.14)))
        p.append(xf(sphere(.12, 'rubber', 10, 6), sc=(.8, 1.4, .7), loc=(s*.28, -4.3, .2)))
    return join('head', p, 42)
assets.append(build_head())

def build_jaw():
    p = []
    S = [(.5,1.0,.1,.45,-.1),(-.6,1.05,.1,.45,-.1),(-2,.78,.1,.36,-.05),(-3.2,.58,.1,.34,0),(-4,.36,.08,.24,.04)]
    p.append(subsurf(loft([sup(y, w, t, b, z, 2.8, 12) for y, w, t, b, z in S], 'scale_dark'), 2))
    p.append(subsurf(loft([sup(y, w, .12, .05, z, 2.3, 10) for y, w, z in [(.2,.7,.0),(-1.6,.6,.05),(-3.3,.36,.1)]], 'mouth'), 1))
    for s in (-1, 1):
        for i in range(6):
            y = -3.8 + i*.52; w = .34 + .42*(i/5); l = (.62,.3,.4,.28,.32,.24)[i]
            p.append(xf(tooth(l, .09 + l*.07), rot=(5, s*6, 0), loc=(s*(w-.04), y, .03)))
        for k in range(3):
            p.append(sweep(bez((s*(.5+.16*k),-2.6+k*1.1,-.35),(s*(.6+.2*k),-2.3+k*1.1,-.7),(s*(.7+.2*k),-1.8+k*1.1,-.9),(s*(.75+.2*k),-1.3+k*1.1,-1.15), 5), [.13,.12,.1,.07,.04,.01], 'bone', 7))
    return join('jaw', p, 42)
assets.append(build_jaw())

# ---------------------------------------------------------------- rocks
def rock(name, seed, sc, sub=3, cuts=12):
    rnd = random.Random(seed); bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=1)
    for _ in range(cuts):
        n = Vector((rnd.gauss(0,1), rnd.gauss(0,1), rnd.gauss(0,1))).normalized(); d = rnd.uniform(.5,.82)
        for v in bm.verts:
            k = v.co.dot(n)
            if k > d: v.co -= n*(k-d)
    bmesh.ops.scale(bm, vec=sc, verts=bm.verts)
    bmesh.ops.dissolve_limit(bm, angle_limit=math.radians(4), verts=bm.verts, edges=bm.edges)
    o = new_obj(name, bm, 'rock'); bevel(o, .035, 1, 20)
    return join(name, [o], 25)
assets.append(rock('rock_a', 3, (1,1,1)))
assets.append(rock('rock_b', 11, (1.5,.9,.7)))
assets.append(rock('rock_c', 23, (.7,.7,2.2)))

# ---------------------------------------------------------------- vertex AO
scene.render.engine = 'CYCLES'; scene.cycles.device = 'CPU'; scene.cycles.samples = 24
world = bpy.data.worlds.new('w'); scene.world = world; world.light_settings.distance = 1.6
for o in assets:
    for c in list(o.data.color_attributes): o.data.color_attributes.remove(c)
    for other in assets: other.hide_render = other is not o
    m = o.modifiers.new('t', 'TRIANGULATE'); apply_mods(o)
    a = o.data.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT'); o.data.color_attributes.active_color = a
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
    bpy.ops.object.bake(type='AO', target='VERTEX_COLORS')
    print('ASSET', o.name, len(o.data.polygons), 'tris', len(o.data.vertices), 'verts')
for o in assets: o.hide_render = False

bpy.ops.object.select_all(action='DESELECT')
for o in assets: o.select_set(True)
bpy.ops.export_scene.gltf(filepath=OUT, use_selection=True, export_format='GLB', export_texcoords=False,
    export_vertex_color='ACTIVE', export_active_vertex_color_when_no_material=True, export_yup=True, export_apply=False, export_animations=False)

# ---------------------------------------------------------------- previews
if PREVIEW:
    scene.cycles.samples = 24; scene.cycles.use_denoising = True
    scene.render.resolution_x = 900; scene.render.resolution_y = 620
    world.use_nodes = True; world.node_tree.nodes['Background'].inputs[0].default_value = (.35,.5,.6,1)
    world.node_tree.nodes['Background'].inputs[1].default_value = .7
    for rot, e, c in (((55,0,35),4,(1,.9,.75)), ((70,0,-130),6,(1,.5,.25))):
        l = bpy.data.lights.new('s','SUN'); l.energy = e; l.color = c; l.angle = .05
        lo = bpy.data.objects.new('s', l); lo.rotation_euler = [math.radians(r) for r in rot]; scene.collection.objects.link(lo)
    cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); scene.collection.objects.link(cam); scene.camera = cam
    for o in assets:
        for other in assets: other.hide_render = other is not o
        if o.name == 'head':
            for j in assets:
                if j.name == 'jaw': j.hide_render = False; j.location = (0,0,-.35); j.rotation_euler = (math.radians(24),0,0)
        bb = [Vector(v) for v in o.bound_box]; c = sum(bb, Vector())/8; r = max((b-c).length for b in bb)
        d = Vector((.62,-1,.42)).normalized(); cam.location = c + d*r*2.9; cam.data.lens = 50
        cam.rotation_euler = (c - cam.location).to_track_quat('-Z','Y').to_euler()
        scene.render.filepath = f'{PREVIEW}/{o.name}.png'; bpy.ops.render.render(write_still=True)
