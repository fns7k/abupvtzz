"""Sala de jantar e lounge. Executar após ler instruções de gallery.py.
blender -b -t 2 --factory-startup -P blender/room.py
"""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from math import cos, pi, sin

from arch import (
    Vector,
    base,
    black,
    box,
    bpy,
    bronze,
    capture,
    export_glb,
    glow,
    groups,
    lamp,
    link,
    mat,
    oak,
    plaster,
    preview,
    random,
    scene,
    sky,
    source,
    stone,
    sun,
    wood,
)

scene.cycles.samples = 5 if preview else 8
scene.cycles.max_bounces = 3
scene.cycles.diffuse_bounces = 2
sky.inputs["Strength"].default_value = 0.66
sun.energy = 12.6
sun.color = (1, 0.665, 0.357)
sun.angle = 0.04
source.rotation_euler = Vector((1, 0.365, -0.51)).to_track_quat("-Z", "Y").to_euler()
scene.view_settings.exposure = 0.38
sandstone = mat("Arenito", (0.505, 0.278, 0.161), 0.84, grain=(3, 3, 3))
marble = mat("Marmore", (0.77, 0.69, 0.62), 0.29, grain=(2, 5, 1))
leather = mat("Couro", (0.295, 0.13, 0.052), 0.61)
sand = mat("Linho", (0.76, 0.66, 0.55), 0.91)
brass = mat("Latao", (0.48, 0.21, 0.056), 0.21)
stem = mat("Haste", (0.11, 0.165, 0.024))
fern = [
    mat("Folhagem", c, 0.51)
    for c in [(0.06, 0.097, 0.026), (0.11, 0.17, 0.018), (0.145, 0.22, 0.024), (0.196, 0.23, 0.05)]
]


def custom(name, verts, faces, m):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(verts, [], faces)
    mesh.materials.append(m)
    obj = link(bpy.data.objects.new(name, mesh))
    groups.setdefault(name, []).append(obj)
    return obj


def oval(name, x, y, z, w, d, h, m, b=0.003, n=40, base_factor=1):
    points = []
    faces = []
    for i in range(n):
        a = 2 * pi * i / n
        for f, v in [(base_factor, 0), (1, 1)]:
            points.append((x + w * 0.5 * f * cos(a), y + d * 0.5 * f * sin(a), z + v * h))
        j = i * 2
        faces.append((j, (j + 2) % (2 * n), (j + 3) % (2 * n), j + 1))
    faces.extend([tuple(range(2 * n - 2, -1, -2)), tuple(range(1, n * 2, 2))])
    obj = custom(name, points, faces, m)
    if b:
        mod = obj.modifiers.new("Arestas", "BEVEL")
        mod.width = b
        mod.segments = 2
        mod.angle_limit = 0.42
    return obj


# Cobogó de terracota. Elementos vazados em quartos de círculo alternados.
def panel(x, y, z, width, mirror, flip):
    p = width * 0.5
    f = -1 if mirror else 1
    g = -1 if flip else 1
    v = []
    faces = []
    for i in range(11):
        t = i * pi / 20
        for depth in [-0.075, 0.075]:
            for r in [width * 0.58, width * 0.68]:
                v.append((x + depth, y + f * (r * cos(t) - p), z + g * (r * sin(t) - p)))
        if i:
            j = i * 4
            for s, t in [(0, 1), (1, 3), (3, 2), (2, 0)]:
                faces.append((j + s, j + t, j + t - 4, j + s - 4))
    custom("bloco", v, faces, sandstone)


box("chao", 0, 13.24, -0.03, 7, 6.52, 0.06, stone)
box("fundo", 0, 16.55, 1.92, 7, 0.1, 3.84, sandstone)
box("direita", 3.55, 13.24, 1.92, 0.1, 6.52, 3.84, plaster)
box("teto", 0, 13.24, 3.925, 7, 6.52, 0.05, black)
for i in range(70):
    box("ripas", -3.45 + 0.1 * i, 13.24, 3.85, 0.081, 6.52, 0.1, random.choice([wood, wood, oak]), 0.002)
for x in [-2.75, 2.75]:
    box("pilares", x, 10, 1.92, 1.50, 0.085, 3.84, plaster)
for y in (10, 11.5, 13, 14.5, 16.5):
    box("caixilho", -3.48, y, 1.9, 0.13, 0.071, 3.8, oak, 0.004)
for x in [-3.44, -2.36, -1.28, -0.23]:
    box("caixilho", x, 16.39, 1.9, 0.079, 0.13, 3.8, oak, 0.003)
# Verga da esquadria e bandeira superior.
box("verga", -1.86, 16.365, 2.85, 3.28, 0.15, 0.092, oak, 0.003)
box("verga", -3.445, 13.24, 2.85, 0.139, 6.52, 0.092, oak, 0.003)
for i in range(13):
    box("lambris", -0.24 + i * 0.072, 16.42, 1.9, 0.048, 0.093, 3.8, wood, 0.003)
box("lambris", 0.164, 16.473, 1.9, 0.89, 0.047, 3.8, oak)
for i in range(6):
    box("bloco", -3.49, 11 + i * 0.4, 1.9, 0.15, 0.029, 3.8, sandstone)
for j in range(11):
    box("bloco", -3.49, 12, j * 0.4 - 0.1, 0.15, 2, 0.029, sandstone)
    for i in range(5):
        if j < 10:
            panel(-3.49, 11.2 + 0.4 * i, 0.1 + 0.4 * j, 0.4, i % 2, j % 2)
box("brise", -3.49, 10.5, 1.9, 0.12, 1, 3.8, plaster)
for i in range(4):
    box("caixilho", -3.49, 13 + i * 1.165, 1.9, 0.113, 0.069, 3.8, wood)

# Abertura de fundo e jardim. A imagem local é usada como textura de um plano,
# com recorte UV da vegetação acima das cadeiras.
photo = bpy.data.images.load(str(base / "blender" / "jardim.webp"))
tropical = mat("Jardim", (0.14, 0.21, 0.09), emitted=1.1)
tree = tropical.node_tree
image = tree.nodes.new("ShaderNodeTexImage")
image.image = photo
shader = tree.nodes.get("Principled BSDF")
shader.inputs["Emission Strength"].default_value = 1.12
tree.links.new(image.outputs["Color"], shader.inputs["Emission Color"])
tree.links.new(image.outputs["Color"], shader.inputs["Base Color"])


def garden(points, lo, hi):
    panel = custom("jardim", points, [(0, 1, 2, 3)], tropical)
    uv = panel.data.uv_layers.new()
    for j, value in enumerate([(lo, 0.735), (hi, 0.735), (hi, 0.91), (lo, 0.91)]):
        uv.data[j].uv = value
    panel.visible_shadow = False


garden([(-3.5, 16.485, 0), (-0.22, 16.485, 0), (-0.22, 16.485, 3.84), (-3.5, 16.485, 3.84)], 0.373, 0.644)
garden([(-3.59, 10, 0), (-3.59, 13.3, 0), (-3.59, 13.3, 3.84), (-3.59, 10, 3.84)], 0.02, 0.187)
garden([(-3.59, 13.3, 0), (-3.59, 16.5, 0), (-3.59, 16.5, 3.84), (-3.59, 13.3, 3.84)], 0.64, 0.409)


def leaf(x, y, z, a, l, r, m):
    verts = []
    faces = []
    for i in range(13):
        u = i / 12
        width = l * 0.112 * sin(u * pi) ** 0.69
        for j in (-1, 0, 1):
            verts.append(
                (
                    x + l * u * cos(a) * sin(r) - j * width * sin(a),
                    y + l * u * sin(a) * sin(r) + j * width * cos(a),
                    z + l * (u * cos(r) - u * u * 0.31) + abs(j) * width * 0.27,
                )
            )
        if i:
            for j in [0, 1]:
                k = 3 * i + j
                faces.append((k - 3, k - 2, k + 1, k))
    custom("folhas", verts, faces, m)


for x, y in [(-3.21, 15.94), (-2.53, 16.15), (-0.63, 16.17), (-3.11, 14.83), (-3.22, 13.92)]:
    for i in range(18):
        leaf(
            x,
            y,
            0,
            random.random() * pi * 2,
            random.uniform(1.05, 3.4),
            random.uniform(0.14, 1.18),
            random.choice(fern),
        )

# Peças de latão na parede.
for x in (1.25, 2.95):
    box("base_luz", x, 16.419, 1.62, 0.14, 0.15, 0.19, bronze, 0.035)
    oval("arandela", x, 16.32, 1.387, 0.119, 0.119, 0.466, brass, n=24)
    for sign in [-1, 1]:
        z = 1.62 + sign * 0.235
        oval("luz", x, 16.32, z - 0.003, 0.113, 0.113, 0.006, glow, n=18)
        lamp("Arandela", (x, 16.32, z + sign * 0.009), (0, 0.14, sign), (1, 0.46, 0.172), 15, 0.102, 0.102)

# Aparador em mármore e freijó com apoios cilíndricos canelados.
box("console", 2.1, 15.9, 0.824, 1.95, 0.6, 0.072, marble, 0.011)
box("gaveta", 2.1, 15.9, 0.715, 1.84, 0.532, 0.142, wood, 0.015)
for x in (1.503, 2.697):
    oval("pe", x, 15.9, 0.006, 0.379, 0.412, 0.669, wood, 0.005)
    for i in range(36):
        a = i * 2 * pi / 36
        oval("canelura", x + 0.18 * cos(a), 15.9 + 0.196 * sin(a), 0.02, 0.038, 0.038, 0.625, oak, 0.001, n=8)

# Mesa sem louça, área central livre para a peça em tempo real.
oval("mesa", 0, 12, 0.718, 1.9, 1, 0.062, stone, 0.008, n=76)
for x in (-0.465, 0.465):
    oval("pe", x, 12, 0.004, 0.318, 0.37, 0.724, oak, 0.005, n=42, base_factor=1.35)
    for i in range(30):
        a = i * 2 * pi / 30
        oval(
            "canelura", x + 0.208 * cos(a), 12 + 0.238 * sin(a), 0.012, 0.033, 0.033, 0.706, wood, 0.001, n=8
        )
        ob = groups["canelura"][-1]
        for v in ob.data.vertices:
            if v.co.z > 0.6:
                v.co.x -= 0.052 * cos(a)
                v.co.y -= 0.059 * sin(a)
for side in [-1, 1]:
    oval("jogo", side * 0.64, 12, 0.781, 0.341, 0.35, 0.004, wood, n=42)
    box("guardanapo", side * 0.64, 12, 0.795, 0.145, 0.258, 0.02, sand, 0.009)
    box("guardanapo", side * 0.645, 11.988, 0.811, 0.138, 0.222, 0.012, sand, 0.005)


def chair(x, y, a):
    def block(name, dx, dy, z, w, d, h, m, b=0):
        obj = box(name, x + dx * cos(a) - dy * sin(a), y + dx * sin(a) + dy * cos(a), z, w, d, h, m, b)
        obj.rotation_euler.z = a
        return obj

    block("assento", 0, 0, 0.453, 0.462, 0.45, 0.074, leather, 0.031)
    for sign in [-1, 1]:
        block("cadeira", sign * 0.212, -0.193, 0.206, 0.03, 0.035, 0.414, oak, 0.009)
        block("cadeira", sign * 0.212, 0.195, 0.466, 0.03, 0.034, 0.925, oak, 0.009)
        block("cadeira", sign * 0.21, 0, 0.394, 0.029, 0.416, 0.05, oak, 0.007)
    block("cadeira", 0, 0.195, 0.914, 0.443, 0.035, 0.037, wood, 0.01)
    block("cadeira", 0, 0.195, 0.604, 0.442, 0.035, 0.032, wood, 0.008)
    for k in range(21):
        block("trama", 0.019 * (k - 10), 0.195, 0.766, 0.012, 0.009, 0.302, wood)
    for k in range(16):
        block("trama", 0, 0.193, 0.625 + 0.018 * k, 0.405, 0.008, 0.011, wood)


for x in [-0.49, 0.073, 0.636]:
    chair(x, 12.60, x * 0.224)
chair(-1.01, 12, pi / 2)
chair(1.01, 12, -pi / 2)

# Projeções em eixos locais. Durante cada passe, os demais objetos influem
# na reflexão e nas sombras mas ficam invisíveis aos raios primários.
shots = {
    "sala_fundo": (
        (0, 15.1, 1.9),
        (0, 16.5, 1.9),
        980,
        532,
        None,
        7,
        ("fundo", "jardim", "lambris", "caixilho", "arandela", "base_luz", "luz"),
    ),
    "sala_esquerda": (
        (-2.9, 13.24, 1.9),
        (-3.5, 13.24, 1.9),
        815,
        475,
        None,
        6.52,
        ("jardim", "bloco", "caixilho", "brise"),
    ),
    "sala_direita": ((3.15, 13.24, 1.9), (3.5, 13.24, 1.9), 652, 380, None, 6.52, ("direita",)),
    "sala_teto": ((0, 13.24, 3.3), (0, 13.24, 3.8), 700, 652, (pi, 0, 0), 7, ("ripas", "teto")),
    "sala_chao": ((0, 13.24, 1.01), (0, 13.24, 0), 700, 652, (0, 0, 0), 7, ("chao",)),
    "sala_mesa": ((0, 12, 1.55), (0, 12, 0.78), 608, 320, (0, 0, 0), 1.9, ("mesa", "jogo", "guardanapo")),
    "sala_aparador": ((2.1, 15.9, 1.55), (2.1, 15.9, 0.86), 624, 192, (0, 0, 0), 1.95, ("console",)),
}
if preview:
    capture("jantar", (0, 9.45, 1.52), (0, 12.6, 1.24), 668, 416)
elif "--assemble" not in sys.argv:
    for key, shot in shots.items():
        for name, objects in groups.items():
            for obj in objects:
                obj.visible_camera = name in shot[6]
        if key == "sala_mesa":
            # Reforço lateral na tomada macro para preservar o leque de cáusticas.
            direction = source.rotation_euler.copy()
            source.rotation_euler = Vector((1, 0.094, -0.51)).to_track_quat("-Z", "Y").to_euler()
            fill = lamp(
                "Preenchimento", (-1.50, 11.7, 1.75), (1.5, 0.30, -0.97), (1, 0.78, 0.49), 105, 1.3, 0.5
            )
            capture(key, *shot[:6])
            source.rotation_euler = direction
            bpy.data.objects.remove(fill, do_unlink=True)
        else:
            capture(key, *shot[:6])


# Superfícies principais recebem os mapas calculados em Cycles. As arestas,
# o mobiliário miúdo e as plantas compartilham uma malha de cores por vértice.
def export_room():
    bpy.context.view_layer.update()
    batches = {name: [] for name in [*shots, "detalhes"]}
    project = {
        "sala_fundo": lambda x, y, z: ((x + 3.5) / 7, cover(z) if x < -0.231 else z / 3.8),
        "sala_direita": lambda x, y, z: ((16.5 - y) / 6.52, z / 3.8),
        "sala_esquerda": lambda x, y, z: ((y - 9.98) / 6.52, cover(z) if y > 13.001 else z / 3.8),
        "sala_teto": lambda x, y, z: ((x + 3.5) / 7, (16.5 - y) / 6.52),
        "sala_chao": lambda x, y, z: ((x + 3.5) / 7, (y - 9.98) / 6.52),
        "sala_mesa": lambda x, y, z: ((x + 0.95) / 1.90, y - 11.5),
        "sala_aparador": lambda x, y, z: ((x - 1.125) / 1.95, (y - 15.6) / 0.6),
    }

    def q(label, quad):
        batches["sala_" + label].append((quad, None))

    # O recorte de jardim ocupa a janela principal e se reflete na bandeira.
    def cover(z):
        return z / 2.85 if z <= 2.85 else 1 - (z - 2.85) * 0.53

    q("fundo", [(-0.23, 16.5, 0), (3.5, 16.5, 0), (3.5, 16.5, 3.8), (-0.23, 16.5, 3.8)])
    for low, high in [(0, 2.85), (2.85, 3.8)]:
        q("fundo", [(-3.5, 16.5, low), (-0.232, 16.5, low), (-0.232, 16.5, high), (-3.5, 16.5, high)])
        q("esquerda", [(-3.59, 13.002, low), (-3.59, 16.5, low), (-3.59, 16.5, high), (-3.59, 13.002, high)])
    q("direita", [(3.5, 16.5, 0), (3.5, 9.98, 0), (3.5, 9.98, 3.8), (3.5, 16.5, 3.8)])
    q("esquerda", [(-3.59, 9.98, 0), (-3.59, 13, 0), (-3.59, 13, 3.8), (-3.59, 9.98, 3.8)])
    q("teto", [(-3.5, 16.5, 3.87), (3.5, 16.5, 3.87), (3.5, 9.98, 3.87), (-3.5, 9.98, 3.87)])
    q("chao", [(-3.59, 9.98, 0), (3.5, 9.98, 0), (3.5, 16.5, 0), (-3.59, 16.5, 0)])
    palette = {
        "verga": "63391c",
        "caixilho": "834728",
        "lambris": "895131",
        "bloco": "bf855a",
        "brise": "cc8e62",
        "ripas": "643719",
        "pilares": "c9ac92",
        "arandela": "a8703b",
        "base_luz": "884521",
        "mesa": "cda785",
        "console": "ddbc9c",
        "jogo": "9d703c",
        "guardanapo": "dfcdbb",
        "gaveta": "8c4c2d",
        "pe": "67341c",
        "canelura": "824524",
        "assento": "925330",
        "cadeira": "783b21",
        "trama": "bd7c44",
        "folhas": "61702d",
        "luz": "ffdf9e",
    }

    def tint(hexcode, weight):
        return bytes(max(0, min(255, round(c * weight))) for c in bytes.fromhex(hexcode)).hex()

    graph = bpy.context.evaluated_depsgraph_get()
    daylight = Vector((-0.84, -0.25, 0.51)).normalized()
    for key, color in palette.items():
        for raw in groups[key]:
            col = (
                random.choice(["606720", "727b29", "414817", "536223", "858327"])
                if key == "folhas"
                else color
            )
            variation = random.uniform(0.89, 1.075)
            obj = (
                raw.evaluated_get(graph)
                if key in ("cadeira", "assento", "mesa", "console", "guardanapo")
                else raw
            )
            mesh = obj.data
            for face in mesh.polygons:
                if face.area < 1e-8:
                    continue
                points = [tuple(obj.matrix_world @ mesh.vertices[k].co) for k in face.vertices]
                center = obj.matrix_world @ face.center
                nx, ny, nz = normal = (obj.matrix_world.to_3x3() @ face.normal).normalized()
                x, y, z = center
                if key == "ripas" and nz < -0.95:
                    q("teto", points)
                elif key in ("mesa", "jogo", "guardanapo") and nz > 0.62:
                    q("mesa", points)
                elif key == "console" and nz > 0.62:
                    q("aparador", points)
                elif key in ("caixilho", "lambris") and ny < -0.93 and y > 16.3:
                    q("fundo", points)
                elif key in ("caixilho", "bloco", "brise") and nx > 0.93 and x < -3.35:
                    q("esquerda", points)
                else:
                    f = max(0, daylight.dot(normal))
                    bright = 0.74 + 0.38 * f + 0.08 * nz
                    if key in ("arandela", "luz", "base_luz"):
                        bright = (
                            1
                            if key == "luz"
                            else 0.68 + 0.43 * f + 1.15 * max(0, -0.94 * nx - 0.34 * ny) ** 15
                        )
                    elif key == "folhas":
                        bright = (0.68 + 0.57 * f) * (0.64 + 0.63 * min(z / 2, 1))
                    elif key in ("canelura", "pe", "gaveta", "cadeira", "trama", "assento"):
                        bright = (0.69 + 0.61 * f) * (0.70 + 0.36 * min(1, z / 0.39))
                    elif key in ("mesa", "console", "jogo", "guardanapo"):
                        bright = 0.78 + 0.27 * f + 0.09 * nz
                    elif key == "bloco":
                        bright = 0.88 + 0.42 * f
                    batches["detalhes"].append((points, tint(col, bright * variation)))
    # Folhas arqueadas do jardim vistas em contraluz, com lâmina e nervura.
    for x in [-3.12, -2.60, -1.20, -0.64]:
        y = random.uniform(15.92, 16.15)
        for _ in range(6):
            dx = random.uniform(max(-1.15, -3.4 - x), min(1.13, -0.12 - x))
            dy = random.uniform(-0.95, -0.22)
            h = random.uniform(1.66, 3.24)
            sw = random.uniform(0.10, 0.195)
            color = random.choice(["798534", "707025", "677128", "666831", "7f7e28"])

            def blade(t, s, sw=sw, x=x, y=y, dx=dx, dy=dy, h=h):
                u = max(0, t - 0.60) / 0.4
                width = sw * sin(u * pi) ** 0.65 if 0 < u < 1 else 0.006
                lift = (t - 0.7) ** 2 * max(0, t - 0.67) * 6.4
                return (
                    x + t * t * dx + s * width,
                    y + t * dy + abs(s) * 0.08 * u,
                    h * (t - lift) + s * width * 0.4,
                )

            for j in range(20):
                for k in (-1, 1):
                    u, v = j / 20, (j + 1) / 20
                    points = [blade(u, 0), blade(u, k), blade(v, k), blade(v, 0)]
                    batches["detalhes"].append(
                        (points, tint(color, (0.64 + 0.35 * u) * (1 if k == 1 else 0.78)))
                    )
    export_glb("sala", batches, project)


if not preview:
    export_room()
