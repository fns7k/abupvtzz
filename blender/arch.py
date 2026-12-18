"""Funções comuns de modelagem, bake em Cycles e exportação de GLB."""

import os
import random
import sys
from pathlib import Path

import bpy
from mathutils import Vector

base = Path(__file__).resolve().parent.parent
tmp = Path(os.getenv("VITAZZA_CACHE", base / "blender" / "cache"))
tmp.mkdir(exist_ok=True, parents=True)
out = base / "public" / "models"
out.mkdir(exist_ok=True, parents=True)
preview = "--preview" in sys.argv
random.seed(37)

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.engine = "CYCLES"
scene.render.resolution_percentage = 100
scene.render.image_settings.file_format = "JPEG"
scene.render.image_settings.quality = 94
scene.cycles.samples = 6 if preview else 14
# Em pacotes Linux sem OpenImageDenoise integrado, instalar oidn==0.2.1
# em uma pasta separada e apontar OIDN_PYTHON para essa pasta.
external_oidn = os.getenv("OIDN_PYTHON")
scene.cycles.use_denoising = not external_oidn
if external_oidn:
    import subprocess

    import numpy as np


def denoise(src, dest):
    img = bpy.data.images.load(str(src))
    w, h = img.size
    rgba = np.empty(w * h * 4, dtype=np.float32)
    img.pixels.foreach_get(rgba)
    rgb = rgba.reshape(h, w, 4)[:, :, :3].copy()
    path = tmp / (src.stem + ".npy")
    np.save(path, rgb)
    subprocess.run(
        [
            os.getenv("OIDN_EXEC", "python"),
            "-c",
            """
import sys, numpy as np
sys.path.insert(0,sys.argv[1])
import oidn
rgb=np.load(sys.argv[2])
h,w,_=rgb.shape
result=np.empty_like(rgb)
device=oidn.NewDevice()
oidn.CommitDevice(device)
filt=oidn.NewFilter(device,'RT')
oidn.SetSharedFilterImage(filt,'color',rgb,oidn.FORMAT_FLOAT3,w,h)
oidn.SetSharedFilterImage(filt,'output',result,oidn.FORMAT_FLOAT3,w,h)
import ctypes
set_bool=oidn.__lib_oidn.oidnSetFilter1b
set_bool.argtypes=[ctypes.c_void_p,ctypes.c_char_p,ctypes.c_bool]
set_bool(filt,b'hdr',True)
oidn.CommitFilter(filt)
oidn.ExecuteFilter(filt)
assert oidn.GetDeviceError(device)==0
oidn.ReleaseFilter(filt)
oidn.ReleaseDevice(device)
np.save(sys.argv[2],result)
""",
            external_oidn,
            str(path),
        ],
        check=True,
    )
    result = np.load(path)
    rgba.reshape(h, w, 4)[:, :, :3] = result * 0.975 + rgb * 0.025
    img.pixels.foreach_set(rgba)
    img.update()
    scene.render.image_settings.file_format = "JPEG"
    scene.render.image_settings.quality = 94
    img.save_render(str(dest), scene=scene)
    bpy.data.images.remove(img)


scene.cycles.max_bounces = 4
scene.cycles.diffuse_bounces = 3
scene.cycles.sample_clamp_indirect = 6
scene.cycles.use_adaptive_sampling = True
scene.cycles.adaptive_threshold = 0.05
scene.view_settings.view_transform = "AgX"
scene.view_settings.look = "AgX - Medium High Contrast"
scene.view_settings.exposure = 0.03
scene.world = bpy.data.worlds.new("Fim de tarde")
scene.world.use_nodes = True
sky = scene.world.node_tree.nodes.get("Background")
sky.inputs["Color"].default_value = (0.83, 0.89, 1, 1)
sky.inputs["Strength"].default_value = 0.64


def link(ob):
    scene.collection.objects.link(ob)
    return ob


def mat(name, base, rough=0.75, emitted=0, grain=None):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    tree = m.node_tree

    def new(t):
        return tree.nodes.new("ShaderNode" + t)

    def wire(a, b):
        tree.links.new(a, b)

    bsdf = tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (*base, 1)
    bsdf.inputs["Roughness"].default_value = rough
    if emitted:
        bsdf.inputs["Emission Color"].default_value = (*base, 1)
        bsdf.inputs["Emission Strength"].default_value = emitted
    if grain:
        co = new("TexCoord")
        scale = new("VectorMath")
        scale.operation = "MULTIPLY"
        scale.inputs[1].default_value = grain
        wire(co.outputs["Object"], scale.inputs[0])
        noise = new("TexNoise")
        noise.inputs["Scale"].default_value = 1.85
        noise.inputs["Detail"].default_value = 6
        noise.inputs["Roughness"].default_value = 0.69
        wire(scale.outputs[0], noise.inputs[0])
        ramp = new("ValToRGB")
        for pt, f, pos in zip(ramp.color_ramp.elements, [0.54, 1.23], [0.22, 0.72]):
            pt.position = pos
            pt.color = (*(v * f for v in base), 1)
        wire(noise.outputs["Fac"], ramp.inputs[0])
        wire(ramp.outputs[0], bsdf.inputs["Base Color"])
        pores = new("TexNoise")
        pores.inputs["Scale"].default_value = 52
        pores.inputs["Detail"].default_value = 3
        wire(co.outputs["Object"], pores.inputs[0])
        bump = new("Bump")
        bump.inputs["Strength"].default_value = 0.26
        bump.inputs["Distance"].default_value = 0.008
        wire(pores.outputs["Fac"], bump.inputs["Height"])
        wire(bump.outputs["Normal"], bsdf.inputs["Normal"])
    return m


plaster = mat("Argamassa mineral", (0.69, 0.62, 0.53), grain=(1, 1, 1))
stone = mat("Travertino", (0.61, 0.53, 0.45), 0.36, grain=(1, 3.8, 1))
joint = mat("Junta", (0.17, 0.11, 0.08))
bronze = mat("Metal", (0.145, 0.081, 0.038), 0.24)
wood = mat("Freijo", (0.39, 0.20, 0.085), 0.42, grain=(22, 1, 1))
oak = mat("Teca", (0.26, 0.105, 0.043), 0.43, grain=(23, 1, 1))
black = mat("Sombra", (0.021, 0.014, 0.009))
glow = mat("Fita 2700K", (1, 0.47, 0.20), emitted=8)
white = mat("Painel", (0.8, 0.72, 0.65), 0.64, 0.28)
frosted = mat("Vidro luminoso", (0.92, 0.85, 0.69), 0.82, 2.3)

groups = {}


def box(group, x, y, z, w, d, h, m, bevel=0):
    pts = [
        (i * w / 2, j * d / 2, k * h / 2) for k in [-1, 1] for i, j in [(-1, -1), (1, -1), (1, 1), (-1, 1)]
    ]
    faces = [(3, 2, 1, 0), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]
    mesh = bpy.data.meshes.new(group)
    mesh.from_pydata(pts, [], faces)
    mesh.materials.append(m)
    obj = link(bpy.data.objects.new(group, mesh))
    obj.location = (x, y, z)
    if bevel:
        be = obj.modifiers.new("chanfro", "BEVEL")
        be.width = bevel
        be.segments = 2
    groups.setdefault(group, []).append(obj)
    return obj


def lamp(name, pos, normal, color, power, width, height):
    data = bpy.data.lights.new(name, "AREA")
    data.energy = power
    data.color = color
    data.shape = "RECTANGLE"
    data.size = width
    data.size_y = height
    ob = link(bpy.data.objects.new(name, data))
    ob.location = pos
    ob.rotation_euler = Vector(normal).to_track_quat("-Z", "Y").to_euler()
    return ob


sun = bpy.data.lights.new("Sol de outono", "SUN")
sun.energy = 13
sun.angle = 0.024
sun.color = (1, 0.735, 0.46)
source = link(bpy.data.objects.new("Oeste", sun))
source.rotation_euler = Vector((1, -0.40, -0.55)).to_track_quat("-Z", "Y").to_euler()
camdata = bpy.data.cameras.new("Arquitetura")
camera = link(bpy.data.objects.new("Arquitetura", camdata))
scene.camera = camera


def capture(name, from_pos, to_pos, width, height, roll=None, ortho=None):
    camera.location = from_pos
    direction = Vector(to_pos) - Vector(from_pos)
    camera.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
    if roll is not None:
        camera.rotation_euler = roll
    if ortho:
        camdata.type = "ORTHO"
        camdata.ortho_scale = ortho
    else:
        camdata.type = "PERSP"
        camdata.lens = 19
    scene.render.resolution_x = width
    scene.render.resolution_y = height
    bpy.context.view_layer.update()
    dest = tmp / (name + ".jpg")
    scene.render.filepath = str(dest)
    if not dest.exists() or preview:
        if external_oidn:
            raw = tmp / (name + ".exr")
            scene.render.filepath = str(raw)
            scene.render.image_settings.file_format = "OPEN_EXR"
            scene.render.image_settings.color_depth = "16"
        if not external_oidn or not raw.exists():
            bpy.ops.render.render(write_still=True)
        if external_oidn:
            denoise(raw, dest)
    return dest


def export_glb(model, batches, project):
    bpy.ops.object.select_all(action="DESELECT")

    def linear(c):
        t = c / 255
        return t / 12.92 if t < 0.04045 else ((t + 0.055) / 1.055) ** 2.4

    for label, faces in batches.items():
        mesh = bpy.data.meshes.new(label)
        verts = [v for quad, color in faces for v in quad]
        ranges = []
        cursor = 0
        for points, _ in faces:
            ranges.append(range(cursor, cursor + len(points)))
            cursor += len(points)
        mesh.from_pydata(verts, [], ranges)
        obj = link(bpy.data.objects.new(model + "_" + label, mesh))
        obj.select_set(True)
        material = bpy.data.materials.new("Cycles_" + label)
        material.use_nodes = True
        nodes = material.node_tree.nodes
        if label == "detalhes":
            color_data = mesh.color_attributes.new(name="Cor", type="FLOAT_COLOR", domain="CORNER")
            for index, (_, color) in enumerate(faces):
                rgb = [linear(c) for c in bytes.fromhex(color)]
                for j in ranges[index]:
                    color_data.data[j].color = (*rgb, 1)
            source = nodes.new("ShaderNodeVertexColor")
            source.layer_name = "Cor"
        else:
            uv = mesh.uv_layers.new()
            for loop in mesh.loops:
                value = project[label](*verts[loop.vertex_index])
                uv.data[loop.index].uv = [max(0.0008, min(0.9992, t)) for t in value]
            source = nodes.new("ShaderNodeTexImage")
            source.image = bpy.data.images.load(str(tmp / (label + ".jpg")))
            source.extension = "EXTEND"
        material.node_tree.links.new(source.outputs["Color"], nodes.get("Material Output").inputs[0])
        mesh.materials.append(material)

    bpy.ops.export_scene.gltf(
        filepath=str(out / (model + ".glb")),
        export_format="GLB",
        use_selection=True,
        export_animations=False,
        export_normals=False,
        export_materials="EXPORT",
        export_image_format="AUTO",
        export_vertex_color="ACTIVE",
        export_draco_mesh_compression_enable=True,
        export_draco_position_quantization=16,
        export_draco_texcoord_quantization=14,
    )
