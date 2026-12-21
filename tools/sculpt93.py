"""Rebuild the ivory and midnight pieces with Blender 4.3 (offline).

blender -b --factory-startup --python tools/sculpt93.py
convert /tmp/sculpt93.png -resize 1152x512 -quality 94 assets/sculpt93.webp
Each 192x256 tile is 1.38 by 1.84 board units. The origin is 3/4 down.
"""
import math
import bpy
from mathutils import Vector

pi, sin, cos = math.pi, math.sin, math.cos
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.engine = 'CYCLES'
scene.cycles.samples = 36
scene.cycles.use_denoising = False
scene.render.film_transparent = True
scene.render.resolution_x = 2304
scene.render.resolution_y = 1024
scene.render.resolution_percentage = 100
scene.render.image_settings.color_mode = 'RGBA'
scene.view_settings.view_transform = 'AgX'
scene.view_settings.look = 'AgX - Medium High Contrast'
scene.world = bpy.data.worlds.new('Gallery')
scene.world.use_nodes = True
scene.world.node_tree.nodes['Background'].inputs[0].default_value = (.35, .32, .45, 1)
scene.world.node_tree.nodes['Background'].inputs[1].default_value = .58


def material(name, rgb, gloss, metal):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    shader = m.node_tree.nodes['Principled BSDF']
    for key, value in [('Base Color', (*rgb, 1)), ('Metallic', metal), ('Roughness', gloss),
                       ('Coat Weight', .31), ('Coat Roughness', .19)]:
        shader.inputs[key].default_value = value
    return m


ivory = material('Porcelain', (.81, .655, .439), .265, .28)
ink = material('Obsidian', (.028, .019, .044), .235, .185)
gold = material('Gold leaf', (.88, .48, .13), .245, .84)


def add(obj, mat=None, bevel=0):
    obj.data.materials.append(mat or stone)
    if bevel:
        mod = obj.modifiers.new('Edge', 'BEVEL')
        mod.width, mod.segments = bevel, 3
        obj.modifiers.new('Highlights', 'WEIGHTED_NORMAL')
    obj.parent = root
    return obj


def rings(samples, mat=None):
    # A stack of elliptical cross sections. The head of the knight uses
    # offset centres to sweep the neck forward over the chest.
    n = 64
    verts, faces = [], []
    for i, (x, z, a, b) in enumerate(samples):
        for j in range(n):
            t = j * 2 * pi / n
            verts.append((x + a * cos(t), b * sin(t), z))
            if i:
                k, m = i*n+j, i*n+(j+1)%n
                faces.append((k-n, m-n, m, k))
    faces += [tuple(reversed(range(n))), tuple(range(len(verts)-n, len(verts)))]
    mesh = bpy.data.meshes.new('Profile')
    mesh.from_pydata(verts, [], faces)
    mesh.update()
    for face in mesh.polygons:
        face.use_smooth = face.index < len(faces)-2
    obj = bpy.data.objects.new('Carving', mesh)
    scene.collection.objects.link(obj)
    return add(obj, mat)


def turn(profile, mat=None):
    return rings([(0, z, r, r) for z, r in profile], mat)


def ball(x, y, z, a, b, c, mat=None, slope=0):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=40, ring_count=24, location=(x, y, z))
    obj = bpy.context.object
    obj.scale = (a, b, c)
    obj.rotation_euler.y = slope
    for f in obj.data.polygons:
        f.use_smooth = True
    return add(obj, mat)


def block(loc, dims, bevel=.009, mat=None):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc)
    obj = bpy.context.object
    obj.dimensions = dims
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    return add(obj, mat, bevel)


def fillet(z, r, mat=None, thick=.016):
    bpy.ops.mesh.primitive_torus_add(major_radius=r, minor_radius=thick, location=(0, 0, z),
                                    major_segments=64, minor_segments=12)
    for f in bpy.context.object.data.polygons:
        f.use_smooth = True
    return add(bpy.context.object, mat)


def horse():
    rings([(0, .26, .26, .23), (0, .34, .32, .235), (.015, .43, .31, .214),
           (.05, .53, .248, .19), (.09, .66, .191, .157), (.09, .8, .155, .135),
           (.04, .91, .17, .132), (-.04, 1, .165, .129), (-.08, 1.05, .106, .11),
           (-.095, 1.064, .072, .093)])
    # Brow, nose, jaw and lips
    ball(-.12, 0, .89, .187, .155, .177)
    ball(-.27, 0, .821, .238, .121, .108, slope=-.68)
    ball(-.411, 0, .713, .092, .116, .098)
    ball(-.27, 0, .747, .18, .09, .054, slope=-.54)
    for side in (-1, 1):
        ball(-.12, side*.078, 1.06, .052, .042, .123, slope=-.35)
        ball(-.089, side*.112, .837, .117, .062, .126, slope=-.32)
        ball(-.224, side*.129, .912, .035, .021, .028, gold)
        ball(-.23, side*.143, .914, .018, .015, .017, ink)
        ball(-.432, side*.111, .74, .026, .009, .012, ink, -.65)
    for i in range(12):
        t = i / 11
        ball(.016+.307*sin(t*1.42), 0, 1.019-.542*t**1.6, .112-.04*t, .115,
             .076, slope=.21+.89*t)
    root.rotation_euler.z = .22


def sculpt(kind):
    if kind == 'P':
        root.scale = (.78, .78, .78)
    elif kind in 'BRN':
        root.scale = (.916, .916, .916)
    turn([(0,.32), (.015,.365), (.035,.385), (.081,.385), (.093,.372), (.108,.35),
          (.126,.355), (.157,.347), (.19,.319), (.209,.275), (.215,.252), (.22,.252)])
    fillet(.09, .368, gold)
    fillet(.223, .259, thick=.026)
    if kind == 'N':
        fillet(.264,.257,gold)
        horse()
        return
    if kind == 'R':
        turn([(.22,.26),(.256,.255),(.29,.216),(.38,.207),(.63,.195),(.677,.202),
              (.7,.253),(.75,.286),(.81,.29),(.813,.198),(.782,.193),(.779,.002)])
        fillet(.692,.229,gold)
        for i in range(7):
            t = i*2*pi/7
            block((.235*cos(t),.235*sin(t),.851),(.107,.151,.123)).rotation_euler.z=t
        return
    z = {'K':.826,'Q':.784,'B':.69,'P':.551}[kind]
    turn([(.224,.23),(.27,.218),(.34,.169),(.40,.149),(z-.115,.126),
          (z-.07,.139),(z-.043,.171),(z,.191),(z+.025,.19)])
    fillet(.26,.23,gold,.013)
    fillet(z-.06,.172,gold,.019)
    fillet(z,.201,thick=.041)
    fillet(z+.057,.164,thick=.021)
    if kind == 'P':
        ball(0,0,.819,.228,.228,.232)
    if kind == 'B':
        obj=turn([(.736,.097),(.79,.164),(.84,.201),(.91,.218),(.98,.204),
                  (1.05,.162),(1.185,.04),(1.19,.003)])
        cutter=block((-.173,0,1.094),(.062,.68,.58),0)
        cutter.rotation_euler.y=-.612
        mod=obj.modifiers.new('Mitre','BOOLEAN')
        mod.operation='DIFFERENCE'
        mod.object=cutter
        bpy.context.view_layer.objects.active=obj
        bpy.ops.object.modifier_apply(modifier=mod.name)
        bpy.data.objects.remove(cutter,do_unlink=True)
        ball(0,0,1.21,.065,.065,.067,gold)
    if kind == 'K':
        turn([(.852,.161),(.907,.171),(.987,.229),(1.054,.251),(1.089,.24),
              (1.116,.176),(1.132,.091),(1.14,.01)])
        fillet(1.093,.229,gold)
        block((0,0,1.253),(.08,.09,.318))
        block((0,0,1.301),(.253,.09,.078))
        root.rotation_euler.z=.21
    if kind == 'Q':
        ball(0,0,1,.152,.152,.189)
        turn([(.816,.158),(.88,.154),(.991,.231),(1.018,.24),(1.023,.208),(.923,.093)])
        fillet(.935,.198,gold,.014)
        for i in range(9):
            t=i*2*pi/9
            obj=ball(.225*cos(t),.225*sin(t),1.031,.037,.04,.139,slope=.42)
            obj.rotation_euler.z=t
            ball(.277*cos(t),.277*sin(t),1.144,.043,.043,.043,gold)
        ball(0,0,1.2,.068,.068,.075,gold)


elevation = math.radians(34)
s, c = sin(elevation), cos(elevation)
for row, stone in enumerate((ivory, ink)):
    for col, kind in enumerate('KQRBNP'):
        root = bpy.data.objects.new(kind, None)
        scene.collection.objects.link(root)
        depth = (row-.5)*4.5
        up = (.25-row)*1.84
        root.location = ((col-2.5)*1.38, up*s+depth*c, up*c-depth*s)
        sculpt(kind)


def light(pos, power, size, color, height=None):
    bpy.ops.object.light_add(type='AREA', location=pos)
    obj=bpy.context.object
    obj.rotation_euler=(-Vector(pos)).to_track_quat('-Z','Y').to_euler()
    obj.data.energy, obj.data.size, obj.data.color = power, size, color
    if height:
        obj.data.shape='RECTANGLE'
        obj.data.size_y=height


light((-5,-5,8),1050,3,(1,.91,.8))
light((6,-3,4),435,1.1,(.68,.76,1),6)
light((1,5,4),1650,8,(1,.68,.34),1.3)
light((-6,2,1),680,1,(.73,.62,1),6)
bpy.ops.object.camera_add(location=(0,-20*c,20*s), rotation=(pi/2-elevation,0,0))
scene.camera=bpy.context.object
scene.camera.data.type='ORTHO'
scene.camera.data.ortho_scale=6*1.38
scene.render.filepath='/tmp/sculpt93.png'
bpy.ops.render.render(write_still=True)
