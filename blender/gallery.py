"""Reproduzir a galeria em Blender 4.3 ou superior.
blender -b -t 2 --factory-startup -P blender/gallery.py
Unidades em metros. O eixo +Y do Blender vira -Z na saída glTF.
O bake por projeção ortográfica preserva o AgX do Cycles.
"""

import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from arch import (
    black,
    box,
    bpy,
    bronze,
    capture,
    export_glb,
    frosted,
    glow,
    groups,
    joint,
    lamp,
    oak,
    plaster,
    preview,
    random,
    stone,
    white,
    wood,
)

# Piso, placas grandes com juntas secas e rodapés recuados
box("piso", 0, 5, -0.052, 4.2, 10, 0.04, joint)
for i in range(3):
    for j in range(6):
        box(
            "piso",
            (i - 1) * 4 / 3,
            (j + 0.5) * 10 / 6,
            -0.02,
            4 / 3 - 0.003,
            10 / 6 - 0.003,
            0.04,
            stone,
            0.002,
        )

# Forro e perfis
box("forro", 0, 5, 3.93, 4, 10, 0.04, black)
for i in range(44):
    box("ripas", (i - 21.5) * 0.087, 5, 3.857, 0.066, 10, 0.114, random.choice([wood, wood, oak]), 0.003)
for a in [-1, 1]:
    box("forro", a * 1.959, 5, 3.851, 0.089, 10, 0.044, bronze)
    box("forro", a * 1.958, 5, 3.827, 0.026, 10, 0.004, glow)
    box("rodape", a * 1.998, 5, 0.064, 0.045, 10, 0.126, bronze)
    box("rodape", a * 1.972, 5, 0.088, 0.013, 10, 0.013, glow)
    lamp("Luz rasante", (a * 1.969, 5, 0.08), (-a, 0, -1), (1, 0.48, 0.22), 20, 10, 0.01)

# Parede mineral contínua a leste; pano de brises de freijó a oeste.
box("leste", 2.06, 5, 1.95, 0.12, 10, 3.9, plaster)
for y in [1, 5, 9]:
    box("leste", 1.998, y, 1.97, 0.005, 0.011, 3.68, bronze)
for y in [3, 7]:
    box("oeste", -2.06, y, 1.95, 0.12, 2.7, 3.9, plaster)
for start, end in [(0, 1.65), (4.35, 5.65), (8.35, 10)]:
    pane = box("vidro", -2.18, (start + end) / 2, 1.92, 0.03, end - start, 3.84, frosted)
    pane.visible_shadow = False
    for i in range(10):
        b = box(
            "brises", -2.046, start + (i + 0.5) * (end - start) / 10, 1.94, 0.124, 0.052, 3.87, wood, 0.003
        )
        b.rotation_euler.z = 0.07
for a in [-1, 1]:
    for y in [3, 7]:
        # Vão da arte 1.45 x 1.92, centro a 1.76 m.
        box("perfil", a * 1.95, y, 1.76, 0.045, 1.46, 1.93, bronze)
        box("tela", a * 1.904, y, 1.76, 0.045, 1.45, 1.92, white)
        for q in [-1, 1]:
            box("moldura", a * 1.914, y + q * 0.741, 1.76, 0.089, 0.032, 1.99, bronze, 0.003)
            box("moldura", a * 1.914, y, 1.76 + q * 0.975, 0.089, 1.456, 0.03, bronze, 0.003)
            lamp(
                "Halo vertical",
                (a * 1.961, y + q * 0.731, 1.76),
                (a, q * 0.12, 0),
                (1, 0.59, 0.3),
                15,
                0.012,
                1.89,
            )
            lamp(
                "Halo horizontal",
                (a * 1.961, y, 1.76 + q * 0.963),
                (a, 0, q * 0.12),
                (1, 0.59, 0.3),
                12,
                1.45,
                0.012,
            )
        lamp("Banho de luz", (a * 1.38, y, 3.78), (a * 0.5, 0, -1), (1, 0.76, 0.50), 40, 0.92, 0.12)
        box("perfil", a * 1.38, y, 3.79, 0.06, 1.09, 0.054, black)
        box("luz", a * 1.38, y, 3.761, 0.028, 1.032, 0.005, glow)

if preview:
    capture("preview", (0, 0.62, 1.56), (0, 6, 1.71), 720, 450)
    capture("preview2", (-0.34, 1.74, 1.56), (2, 3, 1.77), 540, 360)
elif "--assemble" not in sys.argv:
    # As molduras vão em relevo no GLB, com os halos e sombras já no reboco.
    for group in ["moldura", "perfil", "tela"]:
        for obj in groups[group]:
            if obj.location.z < 3:
                obj.visible_camera = False
    for i, side in [(1, "leste"), (-1, "oeste")]:
        capture(side, (0, 5, 1.9), (i * 2, 5, 1.9), 1600, 608, ortho=10)
    for ob in groups["rodape"]:
        ob.visible_camera = False
    capture("piso", (0, 5, 2.4), (0, 5, 0), 640, 1600, roll=(0, 0, 0), ortho=10)
    capture("forro", (0, 5, 2.4), (0, 5, 4), 640, 1600, roll=(math.pi, 0, 0), ortho=10)


# Agrupar por material mantém o corredor com cinco chamadas de desenho.
def export_gallery():
    bpy.context.view_layer.update()
    bpy.ops.object.select_all(action="DESELECT")
    batches = {name: [] for name in ["leste", "oeste", "piso", "forro", "detalhes"]}

    def face(name, coords, color=None):
        batches[name].append((coords, color))

    def up(name, x0, x1, y0, y1, z, color=None):
        face(name, [(x0, y0, z), (x1, y0, z), (x1, y1, z), (x0, y1, z)], color)

    up("piso", -2, 2, 0, 10, 0)
    # Junta levemente rebaixada. Detalhes de contato preservados no bake.
    for i in range(1, 3):
        x = -2 + i * 4 / 3
        up("detalhes", x - 0.0013, x + 0.0013, 0, 10, 0.0007, "a68e7e")
    for j in range(1, 6):
        y = j * 10 / 6
        up("detalhes", -2, 2, y - 0.0013, y + 0.0013, 0.0007, "a68e7e")
    face("leste", [(2, 10, 0), (2, 0, 0), (2, 0, 3.83), (2, 10, 3.83)])
    face("forro", [(-2, 10, 3.92), (2, 10, 3.92), (2, 0, 3.92), (-2, 0, 3.92)])
    for y0, y1 in [(1.65, 4.35), (5.65, 8.35)]:
        face("oeste", [(-2, y0, 0), (-2, y1, 0), (-2, y1, 3.83), (-2, y0, 3.83)])
        for y in (y0, y1):
            face("detalhes", [(-2.18, y, 0), (-2, y, 0), (-2, y, 3.83), (-2.18, y, 3.83)], "906949")
    for y0, y1 in [(0, 1.65), (4.35, 5.65), (8.35, 10)]:
        face("detalhes", [(-2.18, y0, 0), (-2.18, y1, 0), (-2.18, y1, 3.83), (-2.18, y0, 3.83)], "fff2d6")
    for low, high, color in [(0, 0.082, "6c4128"), (0.082, 0.094, "ffe1b5"), (0.094, 0.127, "5b311c")]:
        face("detalhes", [(-1.975, 0, low), (-1.975, 10, low), (-1.975, 10, high), (-1.975, 0, high)], color)
    for group in ("brises", "ripas", "moldura", "perfil", "luz", "tela", "forro"):
        for obj in groups[group]:
            if group == "forro" and obj.location.z > 3.9:
                continue
            for poly in obj.data.polygons:
                points = [tuple(obj.matrix_world @ obj.data.vertices[i].co) for i in poly.vertices]
                nx, ny, nz = poly.normal
                if group == "brises":
                    if nx > 0.9:
                        face("oeste", points)
                        continue
                    color = "91512f" if ny < 0 else "693720"
                elif group == "ripas":
                    if nz < -0.9:
                        face("forro", points)
                        continue
                    color = "70401f" if nx > 0 else "57311c"
                elif group == "moldura":
                    color = "725037" if abs(nx) > 0.9 else ("cc9463" if nz > 0.9 else "523622")
                elif group == "luz":
                    color = "fff3db"
                elif group == "forro":
                    color = "ffe0b3" if obj.location.z < 3.84 else "63452f"
                elif group == "tela":
                    color = "e2c9a8"
                else:
                    color = "392b23"
                face("detalhes", points, color)

    project = {
        "leste": lambda x, y, z: (1 - y / 10, z / 3.8),
        "oeste": lambda x, y, z: (y / 10, z / 3.8),
        "piso": lambda x, y, z: ((x + 2) * 0.25, y / 10),
        "forro": lambda x, y, z: ((x + 2) * 0.25, 1 - y / 10),
    }
    export_glb("galeria", batches, project)


if not preview:
    export_gallery()
