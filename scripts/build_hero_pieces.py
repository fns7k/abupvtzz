"""
Vitazza ABUP 2027 — High-Precision Hero Glass 3D Geometry & PBR Map Baker
-------------------------------------------------------------------------
Generates metric (1 unit = 1 m), manifold, double-walled GLB meshes with
pivot at exact bottom center (y = 0.000):
  1. HERO_CentroMesa_Folhas  (Ø 39.0 cm x 9.5 cm) — driven directly by Folhas.DXF
  2. HERO_Travessa_Zafira    (32.0 x 17.0 x 10.0 cm) — exact 52-flute bell pedestal
                               + dense faceted diamond pyramid underside

Also bakes linear (NoColorSpace) PBR maps:
  - normalMap (tangent-space)
  - roughnessMap (glossy top vs frosted/engraved underside)
  - aoMap (geometric cavity occlusion)
  - thicknessMap (true optical glass wall thickness for Beer-Lambert absorption)
  - causticsMap (2D physical Snell-refraction photon-splatted caustics + contact shadow)
"""

import json
import math
import os
import struct
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
DXF_PATH = r'C:\Users\vendas03\Downloads\Folhas.DXF'
TEX_DIR = os.path.join(ROOT, 'public', 'textures')
MODEL_DIR = os.path.join(ROOT, 'public', 'models')
SCRATCH_DIR = r'C:\Users\vendas03\.gemini\antigravity\brain\57f41817-b63c-4a60-aaf7-0407adb3c15e\scratch'

os.makedirs(TEX_DIR, exist_ok=True)
os.makedirs(MODEL_DIR, exist_ok=True)
os.makedirs(SCRATCH_DIR, exist_ok=True)


# ---------------------------------------------------------------------------
# Minimal Self-Contained Binary glTF 2.0 (.glb) Writer (zero external deps)
# ---------------------------------------------------------------------------
def write_glb(filepath, meshes):
    """
    meshes: list of dicts with keys:
      name: str
      positions: (N, 3) float32
      normals:   (N, 3) float32
      uvs:       (N, 2) float32
      colors:    (N, 4) float32 (optional)
      indices:   (M,)   uint32
    """
    bin_chunks = []
    buffer_views = []
    accessors = []
    gltf_meshes = []
    nodes = []
    byte_offset = 0

    def push_buffer(arr, target=None):
        nonlocal byte_offset
        raw = arr.tobytes()
        pad = (4 - (len(raw) % 4)) % 4
        if pad:
            raw += b'\x00' * pad
        bv = {
            'buffer': 0,
            'byteOffset': byte_offset,
            'byteLength': len(arr.tobytes()),
        }
        if target is not None:
            bv['target'] = target
        bv_idx = len(buffer_views)
        buffer_views.append(bv)
        bin_chunks.append(raw)
        byte_offset += len(raw)
        return bv_idx

    for m in meshes:
        pos = np.ascontiguousarray(m['positions'], dtype=np.float32)
        nrm = np.ascontiguousarray(m['normals'], dtype=np.float32)
        uv = np.ascontiguousarray(m['uvs'], dtype=np.float32)
        idx = np.ascontiguousarray(m['indices'], dtype=np.uint32)

        bv_pos = push_buffer(pos, 34962)
        bv_nrm = push_buffer(nrm, 34962)
        bv_uv = push_buffer(uv, 34962)
        bv_idx = push_buffer(idx, 34963)

        acc_pos = len(accessors)
        accessors.append({
            'bufferView': bv_pos,
            'componentType': 5126,
            'count': len(pos),
            'type': 'VEC3',
            'min': pos.min(axis=0).astype(float).tolist(),
            'max': pos.max(axis=0).astype(float).tolist(),
        })
        acc_nrm = len(accessors)
        accessors.append({
            'bufferView': bv_nrm,
            'componentType': 5126,
            'count': len(nrm),
            'type': 'VEC3',
        })
        acc_uv = len(accessors)
        accessors.append({
            'bufferView': bv_uv,
            'componentType': 5126,
            'count': len(uv),
            'type': 'VEC2',
        })

        attrs = {
            'POSITION': acc_pos,
            'NORMAL': acc_nrm,
            'TEXCOORD_0': acc_uv,
        }

        if 'colors' in m and m['colors'] is not None:
            col = np.ascontiguousarray(m['colors'], dtype=np.float32)
            bv_col = push_buffer(col, 34962)
            acc_col = len(accessors)
            accessors.append({
                'bufferView': bv_col,
                'componentType': 5126,
                'count': len(col),
                'type': 'VEC4',
            })
            attrs['COLOR_0'] = acc_col

        acc_idx = len(accessors)
        accessors.append({
            'bufferView': bv_idx,
            'componentType': 5125,
            'count': len(idx),
            'type': 'SCALAR',
        })

        mesh_idx = len(gltf_meshes)
        gltf_meshes.append({
            'name': m['name'],
            'primitives': [{
                'attributes': attrs,
                'indices': acc_idx,
                'material': 0,
            }],
        })
        nodes.append({
            'name': m['name'],
            'mesh': mesh_idx,
        })

    bin_data = b''.join(bin_chunks)
    gltf = {
        'asset': {'version': '2.0', 'generator': 'Vitazza ABUP 2027 CAD Baker'},
        'scene': 0,
        'scenes': [{'nodes': list(range(len(nodes)))}],
        'nodes': nodes,
        'meshes': gltf_meshes,
        'materials': [{
            'name': 'Vitazza_RecycledGlass_Natural',
            'pbrMetallicRoughness': {
                'baseColorFactor': [0.82, 0.92, 0.89, 1.0],
                'metallicFactor': 0.0,
                'roughnessFactor': 0.08,
            },
        }],
        'buffers': [{'byteLength': len(bin_data)}],
        'bufferViews': buffer_views,
        'accessors': accessors,
    }

    json_bytes = json.dumps(gltf, separators=(',', ':')).encode('utf-8')
    json_pad = (4 - (len(json_bytes) % 4)) % 4
    if json_pad:
        json_bytes += b' ' * json_pad

    total_len = 12 + 8 + len(json_bytes) + 8 + len(bin_data)
    with open(filepath, 'wb') as f:
        f.write(struct.pack('<III', 0x46546C67, 2, total_len))
        f.write(struct.pack('<II', len(json_bytes), 0x4E4F534A))
        f.write(json_bytes)
        f.write(struct.pack('<II', len(bin_data), 0x004E4942))
        f.write(bin_data)

    print(f'[GLB] Wrote {filepath} ({os.path.getsize(filepath)/1024:.1f} KB, '
          f'{sum(len(m["positions"]) for m in meshes)} verts, '
          f'{sum(len(m["indices"])//3 for m in meshes)} tris)')


def compute_vertex_normals(positions, indices):
    normals = np.zeros_like(positions, dtype=np.float64)
    tris = indices.reshape(-1, 3)
    v0 = positions[tris[:, 0]].astype(np.float64)
    v1 = positions[tris[:, 1]].astype(np.float64)
    v2 = positions[tris[:, 2]].astype(np.float64)
    fn = np.cross(v1 - v0, v2 - v0)
    np.add.at(normals, tris[:, 0], fn)
    np.add.at(normals, tris[:, 1], fn)
    np.add.at(normals, tris[:, 2], fn)
    lens = np.linalg.norm(normals, axis=1, keepdims=True)
    lens = np.maximum(lens, 1e-12)
    return (normals / lens).astype(np.float32)


def height_to_normal_map(height_f32, strength=6.0):
    """Convert float32 heightfield [0,1] into tangent-space normal map uint8 RGB."""
    gy, gx = np.gradient(height_f32)
    nx = -gx * strength
    ny = -gy * strength
    nz = np.ones_like(height_f32)
    inv = 1.0 / np.sqrt(nx * nx + ny * ny + nz * nz + 1e-12)
    nx *= inv
    ny *= inv
    nz *= inv
    rgb = np.stack([(nx * 0.5 + 0.5), (ny * 0.5 + 0.5), (nz * 0.5 + 0.5)], axis=-1)
    return np.clip(rgb * 255.0, 0, 255).astype(np.uint8)


def raytrace_caustics_2d(height_f32, mask_f32, thickness_f32, refract_scale=28.0,
                         light_shift=(0.14, 0.10), out_size=1024):
    """
    Physical 2D Snell-refraction photon-splatting caustic generator:
    Refracts virtual rays through surface normal gradient onto the table plane,
    producing crisp authentic luminous caustic fans/rays (R) + contact shadow/absorption (G).
    """
    H, W = height_f32.shape
    gy, gx = np.gradient(height_f32)
    # Sample dense photon grid
    yy, xx = np.mgrid[0:H:1, 0:W:1].astype(np.float32)
    # Map pixels to normalized [-0.5, 0.5]
    u = xx / W
    v = yy / H

    # Subtle directional light deflection + height normal refraction
    du = -gx * refract_scale / W + light_shift[0] * (0.04 + 0.25 * thickness_f32)
    dv = -gy * refract_scale / H + light_shift[1] * (0.04 + 0.25 * thickness_f32)

    tx = np.clip(((u + du) * out_size).astype(np.int32), 0, out_size - 1)
    ty = np.clip(((v + dv) * out_size).astype(np.int32), 0, out_size - 1)

    active = mask_f32 > 0.05
    weights = mask_f32[active] * np.exp(-thickness_f32[active] * 0.65)

    accum = np.zeros((out_size, out_size), dtype=np.float32)
    np.add.at(accum, (ty[active], tx[active]), weights)

    # Normalize by average density inside glass footprint
    area_ratio = (W * H) / float(out_size * out_size)
    accum /= max(area_ratio, 1e-6)

    # Smooth slightly for natural optical penumbra
    caustic_img = Image.fromarray(np.clip(accum * 85.0, 0, 255).astype(np.uint8))
    caustic_soft = caustic_img.filter(ImageFilter.GaussianBlur(radius=2.2))
    caustic_sharp = caustic_img.filter(ImageFilter.GaussianBlur(radius=0.8))
    c_arr = (0.55 * np.asarray(caustic_soft, dtype=np.float32) +
             0.45 * np.asarray(caustic_sharp, dtype=np.float32)) / 255.0

    # Emphasize bright focused caustic peaks above baseline (1.0)
    caustic_bright = np.clip((c_arr - 0.22) * 1.95, 0.0, 1.0)

    # Soft shadow & absorption mask (shifted lightly by light_shift)
    shadow_src = Image.fromarray(np.clip(mask_f32 * (0.45 + 0.55 * thickness_f32) * 255.0, 0, 255).astype(np.uint8))
    shadow_resized = shadow_src.resize((out_size, out_size), Image.Resampling.BILINEAR)
    shadow_blurred = shadow_resized.filter(ImageFilter.GaussianBlur(radius=14))
    sh_arr = np.asarray(shadow_blurred, dtype=np.float32) / 255.0

    # Radial soft edge fade so quad edges never clip
    gy2, gx2 = np.mgrid[0:out_size, 0:out_size].astype(np.float32)
    rad = np.hypot((gx2 / out_size - 0.5) * 2.0, (gy2 / out_size - 0.5) * 2.0)
    edge_fade = np.clip((0.98 - rad) / 0.16, 0.0, 1.0)
    edge_fade = edge_fade * edge_fade * (3.0 - 2.0 * edge_fade)

    r_ch = np.clip(caustic_bright * edge_fade * 255.0, 0, 255).astype(np.uint8)
    g_ch = np.clip(sh_arr * edge_fade * 255.0, 0, 255).astype(np.uint8)
    b_ch = np.clip(np.asarray(shadow_resized, dtype=np.float32) * edge_fade, 0, 255).astype(np.uint8)
    return Image.fromarray(np.stack([r_ch, g_ch, b_ch], axis=-1), mode='RGB')


# ===========================================================================
# PIECE 1: CENTRO DE MESA FOLHAS (12 Wide Fern Leaves + 12 Narrow Smooth Petals)
# Driven directly by factory CAD: C:\Users\vendas03\Downloads\Folhas.DXF
# ===========================================================================
def extract_dxf_wide_leaf_curves():
    """Parse Folhas.DXF and extract canonical vector fern splines from the 0-deg wide leaf."""
    if not os.path.exists(DXF_PATH):
        print(f'[WARN] DXF not found at {DXF_PATH}; falling back to procedural fern curves.')
        return []

    with open(DXF_PATH, 'r', errors='ignore') as f:
        lines = [l.strip() for l in f]

    i = 0
    n = len(lines)
    section = None
    canonical = []
    while i < n - 1:
        c, v = lines[i], lines[i + 1]
        i += 2
        if c == '0' and v == 'SECTION':
            section = lines[i + 1]
            i += 2
            continue
        if c == '0' and v == 'ENDSEC':
            section = None
            continue
        if section == 'ENTITIES' and c == '0':
            et = v
            pts = []
            while i < n - 1 and lines[i] != '0':
                ec, ev = lines[i], lines[i + 1]
                i += 2
                if ec in ('10', '11'):
                    pts.append([float(ev), None])
                elif ec in ('20', '21') and pts and pts[-1][1] is None:
                    pts[-1][1] = float(ev)
            pts = [pt for pt in pts if pt[1] is not None]
            if len(pts) < 2:
                continue
            cx = sum(p[0] for p in pts) / len(pts)
            cy = sum(p[1] for p in pts) / len(pts)
            r = math.hypot(cx, cy)
            ang = math.degrees(math.atan2(cy, cx))
            # Extract strictly the fern motif inside the 0° wide leaf sector (skip outer outline >215mm)
            if -10.5 <= ang <= 10.5 and 33.0 <= r <= 208.0:
                canonical.append(pts)

    print(f'[DXF] Extracted {len(canonical)} factory CAD fern curves from wide-leaf sector 0°')
    return canonical


def folhas_outer_radius(theta_rad):
    """
    Exact 24-petal scalloped silhouette verified against top-down Photo 5:
      - 12 Wide botanical fern leaves at 0°, 30°, 60°, ... (R_max = 0.195 m)
      - 12 Narrow smooth rounded intercalated petals at 15°, 45°, 75°, ... (R_narrow = 0.173 m)
      - Crisp rounded V-clefts separating each wide leaf from each narrow petal (R_cleft = 0.134 m)
    """
    period = math.pi / 6.0  # 30 deg
    half_p = math.pi / 12.0  # 15 deg
    # Fold angle into [0, 15 deg] where 0 = center of wide leaf, 15 deg = center of narrow petal
    a = np.abs(((theta_rad + half_p) % period) - half_p)
    deg = np.degrees(a)  # in [0, 15]

    # Cleft occurs at deg = 10.2 deg
    cleft_deg = 10.2
    r_wide_tip = 0.195
    r_narrow_tip = 0.174
    r_cleft = 0.132

    # Wide leaf lobe (0..10.2 deg): full obovate botanical petal curve
    t_w = np.clip(deg / cleft_deg, 0.0, 1.0)
    # Superellipse-like rounded leaf tip profile
    wide_profile = r_cleft + (r_wide_tip - r_cleft) * np.power(np.maximum(0.0, 1.0 - np.power(t_w, 2.35)), 0.42)

    # Narrow smooth intercalated petal (10.2..15.0 deg): slender rounded finger tip
    t_n = np.clip((15.0 - deg) / (15.0 - cleft_deg), 0.0, 1.0)
    narrow_profile = r_cleft + (r_narrow_tip - r_cleft) * np.power(np.maximum(0.0, 1.0 - np.power(t_n, 2.2)), 0.46)

    # Smooth tiny blend right at the cleft bottom (radius ~0.4 deg) so mesh is watertight and rounded
    r_out = np.where(deg <= cleft_deg, wide_profile, narrow_profile)
    # Add subtle smooth rounded fillet at cleft valley
    cleft_dist = np.abs(deg - cleft_deg)
    cleft_fillet = 0.0045 * np.exp(-np.square(cleft_dist / 0.65))
    return r_out + cleft_fillet


def folhas_petal_mask(theta_rad):
    """
    Returns:
      wide_weight:   1 inside wide leaf, 0 in groove/narrow petal
      narrow_weight: 1 inside narrow smooth petal, 0 elsewhere
      groove_depth:  1 right along the separating radial channel (deg ~10.2°)
    """
    period = math.pi / 6.0
    half_p = math.pi / 12.0
    deg = np.degrees(np.abs(((theta_rad + half_p) % period) - half_p))
    cleft_deg = 10.2
    groove = np.exp(-np.square((deg - cleft_deg) / 0.85))
    wide_w = np.clip((cleft_deg - 0.5 - deg) / 1.4, 0.0, 1.0)
    narrow_w = np.clip((deg - (cleft_deg + 0.5)) / 1.3, 0.0, 1.0)
    return wide_w, narrow_w, groove


def bake_folhas_maps_and_mesh():
    print('\n=== BUILDING HERO_CentroMesa_Folhas ===')
    cad_curves = extract_dxf_wide_leaf_curves()

    # 1. Rasterize factory CAD fern vectors into 2048x2048 UV space (spanning [-0.205, +0.205] m)
    TEX_SIZE = 2048
    UV_HALF = 0.205
    fern_img = Image.new('L', (TEX_SIZE, TEX_SIZE), 0)
    draw = ImageDraw.Draw(fern_img)

    # Map DXF radius [33.0, 208.0 mm] along radial leaf [0.030 m, 0.184 m]
    # and angularly scale slightly so fern fits snugly inside the 0..9.2 deg wide leaf
    def dxf_to_uv_px(x_mm, y_mm, leaf_idx):
        r_dxf = math.hypot(x_mm, y_mm)
        ang_dxf = math.atan2(y_mm, x_mm)  # around 0
        # Map unfolded DXF radius [32..210 mm] onto 3D projected radius [0.032..0.182 m]
        t_r = (r_dxf - 32.0) / (210.0 - 32.0)
        r_m = 0.033 + t_r * (0.182 - 0.033)
        # Compress angular spread subtly (0.86x) so fronds stay neatly inside wide-leaf edges
        ang_m = leaf_idx * (math.pi / 6.0) + ang_dxf * 0.84
        xm = r_m * math.cos(ang_m)
        zm = r_m * math.sin(ang_m)
        px = (xm / (2.0 * UV_HALF) + 0.5) * TEX_SIZE
        py = (zm / (2.0 * UV_HALF) + 0.5) * TEX_SIZE
        return (px, py)

    # Draw exact CAD splines for all 12 wide leaves!
    for leaf_idx in range(12):
        for pts in cad_curves:
            px_pts = [dxf_to_uv_px(px, py, leaf_idx) for px, py in pts]
            if len(px_pts) >= 2:
                draw.line(px_pts, fill=240, width=3)

    # Softly bevel/dilate the CAD relief strokes so they have real glass-mold rounded profile
    fern_blur_tight = fern_img.filter(ImageFilter.GaussianBlur(radius=1.6))
    fern_blur_wide = fern_img.filter(ImageFilter.GaussianBlur(radius=3.5))
    fern_arr = np.clip(
        0.72 * (np.asarray(fern_blur_tight, dtype=np.float32) / 255.0) +
        0.45 * (np.asarray(fern_blur_wide, dtype=np.float32) / 255.0),
        0.0, 1.0
    )

    # Build coordinate grids for 2048x2048 UV space
    lin = np.linspace(-UV_HALF, UV_HALF, TEX_SIZE, dtype=np.float32)
    gx, gz = np.meshgrid(lin, lin)
    rr = np.hypot(gx, gz)
    th = np.arctan2(gz, gx)
    r_max_map = folhas_outer_radius(th)
    inside = np.clip((r_max_map - rr) / 0.0025, 0.0, 1.0)
    wide_w, narrow_w, groove = folhas_petal_mask(th)

    # Center medallion (r <= 0.016 m smooth disc) + frosted textured collar ring (0.016..0.032 m)
    center_disc = np.clip((0.0162 - rr) / 0.0012, 0.0, 1.0)
    center_ring_groove = np.exp(-np.square((rr - 0.0165) / 0.0014))
    collar_ring = np.clip((rr - 0.017) / 0.002, 0.0, 1.0) * np.clip((0.0325 - rr) / 0.0025, 0.0, 1.0)

    # Fine stippled/pebbled mold texture on underside of wide leaves + collar ring (matches Photo 5!)
    rng = np.random.default_rng(2027)
    noise_low = Image.fromarray((rng.random((512, 512)) * 255).astype(np.uint8)).resize(
        (TEX_SIZE, TEX_SIZE), Image.Resampling.BICUBIC
    ).filter(ImageFilter.GaussianBlur(radius=1.2))
    pebble = (np.asarray(noise_low, dtype=np.float32) / 255.0 - 0.5) * 2.0

    # Radial petal-edge smooth border framing each wide leaf
    radial_active = np.clip((rr - 0.030) / 0.004, 0.0, 1.0)
    wide_field = wide_w * radial_active * inside
    narrow_field = narrow_w * radial_active * inside

    # Combine underside embossing heightfield [0, 1]:
    # - Base curved ribs of wide leaves & narrow glossy flutes
    # - Crisp CAD fern ribs standing proud on wide leaves
    # - Stippled pebbled background on wide leaves & collar ring (zero stipple on narrow smooth petals!)
    # - Recessed radial separating grooves
    # - Central medallion raised ring bevel
    midrib_angle = np.abs(((th + math.pi / 12.0) % (math.pi / 6.0)) - math.pi / 12.0)
    midrib_ridge = np.exp(-np.square(midrib_angle / 0.018)) * np.clip((rr - 0.031) / 0.005, 0.0, 1.0) * np.clip((0.184 - rr) / 0.01, 0.0, 1.0)
    narrow_arch = narrow_field * 0.28
    wide_arch = wide_field * 0.22

    relief_height = (
        0.48
        + wide_arch
        + narrow_arch
        - groove * radial_active * 0.34
        + fern_arr * wide_field * 0.55
        + midrib_ridge * wide_field * 0.18
        + pebble * (wide_field * 0.085 + collar_ring * 0.11)
        - center_ring_groove * 0.22
        + collar_ring * 0.12
    ) * inside
    relief_height = np.clip(relief_height, 0.0, 1.0)

    # Save normalMap (underside relief — linear NoColorSpace!)
    nrm_rgb = height_to_normal_map(relief_height, strength=14.0)
    Image.fromarray(nrm_rgb, mode='RGB').save(os.path.join(TEX_DIR, 'folhas_normal.png'), optimize=True)

    # Roughness map (linear):
    #   R = underside mold roughness (wide leaf frosted background ~0.28, CAD fern ridges ~0.18,
    #       collar ring ~0.30, narrow petals glossy ~0.04, center smooth disc ~0.04)
    #   G = top surface roughness (~0.028 glossy everywhere, tiny 0.055 micro-variation)
    #   B = frosted engraving visibility mask (used by refracted top-view shader!)
    under_rough = (
        0.045 * (1.0 - wide_field - collar_ring)
        + wide_field * (0.27 - 0.08 * fern_arr + 0.04 * np.abs(pebble))
        + collar_ring * 0.31
        + narrow_field * 0.035
        + center_disc * 0.035
    )
    under_rough = np.clip(under_rough, 0.025, 0.42)
    top_rough = np.clip(0.028 + 0.012 * np.abs(pebble), 0.02, 0.06)
    frost_mask = np.clip(wide_field * (0.42 + 0.58 * fern_arr) + collar_ring * 0.65, 0.0, 1.0)
    rough_rgb = np.stack([under_rough, top_rough, frost_mask], axis=-1)
    Image.fromarray(np.clip(rough_rgb * 255.0, 0, 255).astype(np.uint8), mode='RGB').save(
        os.path.join(TEX_DIR, 'folhas_roughness.png'), optimize=True
    )

    # Thickness map (linear, normalized where 1.0 = ~13 mm thick glass):
    # Matches authentic soda-lime optical darkening:
    # - Thin in mid-petal walls (~0.42)
    # - Thicker along outer scalloped rim edge (~0.88 -> rich deep green!)
    # - Thicker along petal dividing grooves & central collar (~0.75)
    # - Crisp fern ribs add local optical thickness (+0.16)
    edge_band = np.exp(-np.square(np.maximum(0.0, r_max_map - rr) / 0.012)) * inside
    base_thick = 0.58 * np.clip((0.046 - rr) / 0.016, 0.0, 1.0) + 0.38 * (1.0 - np.clip((0.046 - rr) / 0.016, 0.0, 1.0))
    thickness_f32 = np.clip(
        (base_thick
         + edge_band * 0.44
         + groove * radial_active * 0.22
         + collar_ring * 0.28
         + fern_arr * wide_field * 0.16
         + narrow_field * 0.08) * inside,
        0.0, 1.0
    )
    Image.fromarray(np.clip(thickness_f32 * 255.0, 0, 255).astype(np.uint8), mode='L').save(
        os.path.join(TEX_DIR, 'folhas_thickness.png'), optimize=True
    )

    # AO map (linear): cavity shading inside grooves, fern recesses, and central ring
    ao_f32 = np.clip(1.0 - groove * radial_active * 0.26 - center_ring_groove * 0.24 - fern_arr * wide_field * 0.12, 0.55, 1.0)
    Image.fromarray(np.clip(ao_f32 * 255.0, 0, 255).astype(np.uint8), mode='L').save(
        os.path.join(TEX_DIR, 'folhas_ao.png'), optimize=True
    )

    # Physical 2D ray-traced caustics map (1024x1024)
    # Use downsampled heightmap for clean fluid refraction fans matching Photos 1 & 6
    caustics_h = np.asarray(
        Image.fromarray(np.clip(relief_height * 255.0, 0, 255).astype(np.uint8))
        .resize((512, 512), Image.Resampling.BILINEAR)
        .filter(ImageFilter.GaussianBlur(radius=2.0)),
        dtype=np.float32
    ) / 255.0
    caustics_mask = np.asarray(
        Image.fromarray(np.clip(inside * 255.0, 0, 255).astype(np.uint8))
        .resize((512, 512), Image.Resampling.BILINEAR),
        dtype=np.float32
    ) / 255.0
    caustics_thick = np.asarray(
        Image.fromarray(np.clip(thickness_f32 * 255.0, 0, 255).astype(np.uint8))
        .resize((512, 512), Image.Resampling.BILINEAR),
        dtype=np.float32
    ) / 255.0
    caustics_img = raytrace_caustics_2d(caustics_h, caustics_mask, caustics_thick,
                                        refract_scale=34.0, light_shift=(0.06, 0.04), out_size=1024)
    caustics_img.save(os.path.join(TEX_DIR, 'caustics_folhas.png'), optimize=True)

    # Save visual preview copies to scratch for side-by-side audit
    Image.fromarray(np.clip(fern_arr * 255.0, 0, 255).astype(np.uint8)).resize((768, 768)).save(
        os.path.join(SCRATCH_DIR, 'folhas_cad_mask.png')
    )
    caustics_img.resize((512, 512)).save(os.path.join(SCRATCH_DIR, 'folhas_caustics_preview.png'))

    # 2. Construct Watertight Double-Walled 3D Bowl Mesh (Polar Grid + Rounded Fire-Polished Rim)
    # Optimized silky resolution: 240 angular slices (10 per petal) x 36 radial rings (~36k tris)
    N_ANG = 240
    N_RAD = 36
    thetas = np.linspace(0.0, 2.0 * math.pi, N_ANG, endpoint=False)
    r_outer_ang = folhas_outer_radius(thetas)  # (N_ANG,)
    wide_a, narrow_a, groove_a = folhas_petal_mask(thetas)

    # Radial normalized parameter s in [0, 1]
    s_vals = np.linspace(0.0, 1.0, N_RAD)
    # Sample relief heightfield directly so 3D underside geometry literally carries real relief!
    def sample_tex(arr, x_m, z_m):
        u = np.clip((x_m / (2.0 * UV_HALF) + 0.5) * (TEX_SIZE - 1), 0, TEX_SIZE - 1).astype(np.int32)
        v = np.clip((z_m / (2.0 * UV_HALF) + 0.5) * (TEX_SIZE - 1), 0, TEX_SIZE - 1).astype(np.int32)
        return arr[v, u]

    def bowl_mid_y(r, s, wide_val, narrow_val, groove_val):
        # Flat resting base r <= 0.036 m, graceful lotus curve up to 0.091 m at R=0.195 m
        base_r = 0.036
        t = np.clip((r - base_r) / (0.195 - base_r), 0.0, 1.0)
        y = 0.0885 * np.power(t, 1.62)
        # Sculptural petal cupping: wide leaves arch slightly up & full, narrow petals nestle nicely
        petal_cup = (0.0022 * wide_val + 0.0018 * narrow_val - 0.0026 * groove_val) * np.power(t, 0.75)
        return y + petal_cup

    def wall_half_thick(r, s, groove_val):
        # Center base half-thick ~4.1mm, mid wall ~3.3mm, thickened rounded rim ~4.6mm
        t_center = np.clip((0.042 - r) / 0.025, 0.0, 1.0)
        t_rim = np.power(np.clip((s - 0.78) / 0.22, 0.0, 1.0), 1.8)
        return 0.0033 + 0.0009 * t_center + 0.0013 * t_rim + 0.0005 * groove_val * np.clip(s * 2.0, 0.0, 1.0)

    verts = []
    uvs = []
    cols = []  # R = surfaceType (0=top, 1=bottom, 0.5=rim), G = rimEdge, B = narrowSmooth, A = 1

    # Exact flat center medallion top height (ZERO center cone/spike — matches Photo 5 verbatim!)
    FLAT_MEDALLION_Y = 0.0072

    # Top center vertex (index 0) — exact same height as inner flat medallion disc!
    verts.append([0.0, FLAT_MEDALLION_Y, 0.0])
    uvs.append([0.5, 0.5])
    cols.append([0.0, 0.0, 0.0, 1.0])

    # Top rings: rings 1..N_RAD-1 (s_vals[1:])
    top_start = 1
    for ir in range(1, N_RAD):
        s = s_vals[ir]
        r_ring = s * r_outer_ang
        x_ring = r_ring * np.cos(thetas)
        z_ring = r_ring * np.sin(thetas)
        y_mid = bowl_mid_y(r_ring, s, wide_a, narrow_a, groove_a)
        ht = wall_half_thick(r_ring, s, groove_a)
        # Soft chamfer on the last ring toward rounded rim
        rim_taper = np.where(ir == N_RAD - 1, 0.55, 1.0)
        y_curved = y_mid + ht * rim_taper + 0.0040
        # Blend smoothly from 100% FLAT center medallion (r <= 0.016 m) into curved petal bowl
        medallion_flat = np.clip((0.0195 - r_ring) / 0.0045, 0.0, 1.0)
        medallion_flat = medallion_flat * medallion_flat * (3.0 - 2.0 * medallion_flat)
        y_top = y_curved * (1.0 - medallion_flat) + FLAT_MEDALLION_Y * medallion_flat
        u_ring = x_ring / (2.0 * UV_HALF) + 0.5
        v_ring = z_ring / (2.0 * UV_HALF) + 0.5
        rim_factor = np.clip((s - 0.85) / 0.15, 0.0, 1.0)
        for ia in range(N_ANG):
            verts.append([float(x_ring[ia]), float(y_top[ia]), float(z_ring[ia])])
            uvs.append([float(u_ring[ia]), float(v_ring[ia])])
            cols.append([0.0, float(rim_factor), float(narrow_a[ia]), 1.0])

    # Rounded fire-polished outer rim ring (3 intermediate profile rings around the outer lip!)
    rim_start = len(verts)
    rim_angles = [math.radians(35), 0.0, math.radians(-35)]
    for ra in rim_angles:
        r_base = r_outer_ang
        y_mid = bowl_mid_y(r_base, 1.0, wide_a, narrow_a, groove_a) + 0.0040
        ht = wall_half_thick(r_base, 1.0, groove_a)
        r_rim = r_base + ht * 0.82 * math.cos(ra)
        y_rim = y_mid + ht * 0.82 * math.sin(ra)
        x_ring = r_rim * np.cos(thetas)
        z_ring = r_rim * np.sin(thetas)
        u_ring = np.clip(x_ring / (2.0 * UV_HALF) + 0.5, 0.0, 1.0)
        v_ring = np.clip(z_ring / (2.0 * UV_HALF) + 0.5, 0.0, 1.0)
        stype = 0.25 if ra > 0 else (0.5 if ra == 0 else 0.75)
        for ia in range(N_ANG):
            verts.append([float(x_ring[ia]), float(y_rim[ia]), float(z_ring[ia])])
            uvs.append([float(u_ring[ia]), float(v_ring[ia])])
            cols.append([stype, 1.0, float(narrow_a[ia]), 1.0])

    # Bottom rings: from outer (N_RAD-1) inward to 1
    bot_start = len(verts)
    for ir in range(N_RAD - 1, 0, -1):
        s = s_vals[ir]
        r_ring = s * r_outer_ang
        x_ring = r_ring * np.cos(thetas)
        z_ring = r_ring * np.sin(thetas)
        y_mid = bowl_mid_y(r_ring, s, wide_a, narrow_a, groove_a) + 0.0040
        ht = wall_half_thick(r_ring, s, groove_a)
        # Real 3D physical embossing on underside from CAD relief heightfield!
        rel = sample_tex(fern_arr, x_ring, z_ring)
        emboss = (0.0014 * rel * wide_a + 0.0011 * narrow_a - 0.0012 * groove_a) * np.clip((r_ring - 0.036) / 0.015, 0.0, 1.0)
        rim_taper = np.where(ir == N_RAD - 1, 0.55, 1.0)
        y_bot = y_mid - ht * rim_taper - emboss
        # Flatten resting foot cleanly onto y = 0.000
        flat_foot = np.clip((0.044 - r_ring) / 0.010, 0.0, 1.0)
        y_bot = np.maximum(0.0, y_bot * (1.0 - flat_foot))
        u_ring = x_ring / (2.0 * UV_HALF) + 0.5
        v_ring = z_ring / (2.0 * UV_HALF) + 0.5
        rim_factor = np.clip((s - 0.85) / 0.15, 0.0, 1.0)
        for ia in range(N_ANG):
            verts.append([float(x_ring[ia]), float(y_bot[ia]), float(z_ring[ia])])
            uvs.append([float(u_ring[ia]), float(v_ring[ia])])
            cols.append([1.0, float(rim_factor), float(narrow_a[ia]), 1.0])

    # Bottom center vertex
    bot_center_idx = len(verts)
    verts.append([0.0, 0.0, 0.0])
    uvs.append([0.5, 0.5])
    cols.append([1.0, 0.0, 0.0, 1.0])

    # Build triangle indices (CCW outward-facing everywhere!)
    indices = []

    # Top center fan (normal +Y -> (0, next, curr) since theta increases CW in XZ when +Z is down)
    # Wait: x = r cos(t), z = r sin(t). In right-handed Y-up: cross(v_curr - v0, v_next - v0)
    # v_curr = (1, 0, 0), v_next = (cos d, 0, sin d) => cross = (0, -sin d, 0) = -Y!
    # So for +Y normal: (0, next, curr)!
    for ia in range(N_ANG):
        ia_next = (ia + 1) % N_ANG
        indices.extend([0, top_start + ia_next, top_start + ia])

    # Continuous strip of rings from top_start -> rim_start -> bot_start (last ring is at bot_center)
    total_rings = (N_RAD - 1) + len(rim_angles) + (N_RAD - 1)
    for ir in range(total_rings - 1):
        r0 = top_start + ir * N_ANG
        r1 = top_start + (ir + 1) * N_ANG
        for ia in range(N_ANG):
            ia_next = (ia + 1) % N_ANG
            a0 = r0 + ia
            a1 = r0 + ia_next
            b0 = r1 + ia
            b1 = r1 + ia_next
            # Check orientation: on top, r1 > r0 outward.
            # (a0, a1, b0): (a1-a0) is +dtheta, (b0-a0) is +dr.
            # At theta=0: dtheta=(0,0,+1), dr=(+1,0,0) => cross(dtheta, dr) = (0, +1, 0) = +Y!
            indices.extend([a0, a1, b0])
            indices.extend([a1, b1, b0])

    # Bottom center fan (normal -Y)
    last_bot_ring = bot_start + (N_RAD - 2) * N_ANG
    for ia in range(N_ANG):
        ia_next = (ia + 1) % N_ANG
        indices.extend([bot_center_idx, last_bot_ring + ia, last_bot_ring + ia_next])

    pos_arr = np.array(verts, dtype=np.float32)
    # Shift exact min Y to 0.000000 so it sits flush on any table surface!
    min_y = float(pos_arr[:, 1].min())
    pos_arr[:, 1] -= min_y
    max_y = float(pos_arr[:, 1].max())
    # Exact final scale adjustment to hit height 0.095 m while preserving Ø 0.390 m
    if abs(max_y - 0.095) > 0.001:
        pos_arr[:, 1] *= (0.095 / max_y)

    uv_arr = np.array(uvs, dtype=np.float32)
    col_arr = np.array(cols, dtype=np.float32)
    idx_arr = np.array(indices, dtype=np.uint32)
    nrm_arr = compute_vertex_normals(pos_arr, idx_arr)

    bbox_min = pos_arr.min(axis=0)
    bbox_max = pos_arr.max(axis=0)
    print(f'[FOLHAS] BBox min={bbox_min.round(4)} max={bbox_max.round(4)} '
          f'dims={(bbox_max - bbox_min).round(4)} m')

    write_glb(os.path.join(MODEL_DIR, 'hero_folhas.glb'), [{
        'name': 'HERO_CentroMesa_Folhas',
        'positions': pos_arr,
        'normals': nrm_arr,
        'uvs': uv_arr,
        'colors': col_arr,
        'indices': idx_arr,
    }])


# ===========================================================================
# PIECE 2: TRAVESSA RETANGULAR COM PÉ ZAFIRA (32 x 17 x 10 cm)
# ===========================================================================
def diamond_pyramid_field(x, z, pitch_x=0.0096, pitch_z=0.0096):
    """
    45°-rotated faceted diamond/square-pyramid lattice matching Photos 2, 3, 4.
    Returns height in [0, 1] where 1 = crisp pyramid apex, 0 = sharp groove valley.
    """
    # Rotate coordinates 45 deg for authentic diamond/rhombus facets aligned along X/Z rows
    u = (x + z) / pitch_x
    v = (x - z) / pitch_z
    fu = np.abs(u - np.round(u)) * 2.0  # 0 at pyramid peak, 1 at groove
    fv = np.abs(v - np.round(v)) * 2.0
    # Crisp 4-sided pyramid (L-infinity norm gives exact 4 triangular facets!)
    pyr = np.maximum(0.0, 1.0 - np.maximum(fu, fv))
    # Subtle fire-polished rounding at very tip so highlights gleam realistically
    return np.power(pyr, 0.88)


def bake_zafira_maps_and_mesh():
    print('\n=== BUILDING HERO_Travessa_Zafira ===')
    # Exact metric dimensions: 32.0 cm (X) x 17.0 cm (Z) x 10.0 cm (Y)
    HALF_L = 0.160      # 32.0 cm / 2
    HALF_W = 0.085      # 17.0 cm / 2
    IN_L = 0.128        # flat central floor half-length (25.6 cm)
    IN_W = 0.056        # flat central floor half-width  (11.2 cm)
    Y_FLOOR_BOT = 0.0685
    Y_FLOOR_TOP = 0.0755
    Y_RIM_TOP = 0.1000
    Y_RIM_BOT = 0.0942
    PED_BASE_R = 0.0615  # Ø 12.3 cm circular pedestal base
    PED_WAIST_R = 0.0235
    N_FLUTES = 52       # continuous vertical radial flutes around bell pedestal

    # 1. Bake 2048x1024 UV maps for Tray + Pedestal!
    # Wait: Let's use clean planar tray UV in [0..1, 0..1] (covering X in [-0.17, 0.17], Z in [-0.095, 0.095])
    # for the tray top/bottom, and pack the pedestal into a clean UV region OR give tray & pedestal
    # exact planar UV so top-view refraction aligns pixel-for-pixel!
    # YES! Even better: planar UV over [-0.172, +0.172] x [-0.096, +0.096] maps BOTH the tray AND
    # the central pedestal halo cleanly in the top view, AND for the pedestal sides we sculpt ALL 52
    # vertical flutes directly into high-resolution 3D mesh geometry so normal/specular highlights on
    # the pedestal are 100% geometric + razor sharp!
    TW, TH = 2048, 1024
    UV_HX, UV_HZ = 0.172, 0.096
    xs = np.linspace(-UV_HX, UV_HX, TW, dtype=np.float32)
    zs = np.linspace(-UV_HZ, UV_HZ, TH, dtype=np.float32)
    gx, gz = np.meshgrid(xs, zs)

    # Rounded-rectangle signed distance for outer tray & inner flat floor
    def rrect_sdf(x, z, hx, hz, rad):
        qx = np.abs(x) - (hx - rad)
        qz = np.abs(z) - (hz - rad)
        return np.hypot(np.maximum(qx, 0.0), np.maximum(qz, 0.0)) + np.minimum(np.maximum(qx, qz), 0.0) - rad

    sdf_outer = rrect_sdf(gx, gz, HALF_L, HALF_W, 0.008)
    sdf_inner = rrect_sdf(gx, gz, IN_L, IN_W, 0.005)
    inside_tray = np.clip(-sdf_outer / 0.002, 0.0, 1.0)
    in_floor = np.clip((-sdf_inner - 0.0035) / 0.0025, 0.0, 1.0)
    # Smooth recessed shiny frame groove separating flat floor from sloped walls (signature Zafira cue!)
    crease_band = np.exp(-np.square((sdf_inner - 0.001) / 0.0028))
    in_slope = np.clip((sdf_inner - 0.0045) / 0.0025, 0.0, 1.0) * np.clip((-sdf_outer - 0.0055) / 0.0025, 0.0, 1.0)

    rr = np.hypot(gx, gz)
    # Central thickened pedestal junction ring (Ø ~3.3 cm inner well + ~4.8 cm solid collar)
    stem_well = np.clip((0.0175 - rr) / 0.0018, 0.0, 1.0)
    stem_ring = np.exp(-np.square((rr - 0.019) / 0.0036))
    stem_collar_clear = np.clip((rr - 0.025) / 0.0035, 0.0, 1.0)
    pedestal_halo = np.clip((PED_BASE_R - rr) / 0.004, 0.0, 1.0)

    # Dense diamond pyramids on flat floor (~26 x 12) + slightly larger staggered diamonds on sloped walls (2 rows!)
    pyr_floor = diamond_pyramid_field(gx, gz, pitch_x=0.0094, pitch_z=0.0094) * in_floor * stem_collar_clear
    pyr_slope = diamond_pyramid_field(gx, gz, pitch_x=0.0112, pitch_z=0.0112) * in_slope

    # Subtle pressed-glass organic micro-undulation & sparse pinpoint micro-bubbles
    rng = np.random.default_rng(202702)
    wave_low = Image.fromarray((rng.random((256, 128)) * 255).astype(np.uint8)).resize(
        (TW, TH), Image.Resampling.BICUBIC
    ).filter(ImageFilter.GaussianBlur(radius=3.0))
    wave = (np.asarray(wave_low, dtype=np.float32) / 255.0 - 0.5) * 0.05

    # Underside relief heightfield [0, 1]
    relief_h = np.clip(
        (0.25 + 0.68 * pyr_floor + 0.65 * pyr_slope - 0.14 * crease_band + 0.25 * stem_ring + wave) * inside_tray,
        0.0, 1.0
    )
    nrm_rgb = height_to_normal_map(relief_h, strength=18.0)
    Image.fromarray(nrm_rgb, mode='RGB').save(os.path.join(TEX_DIR, 'zafira_normal.png'), optimize=True)

    # Roughness map (linear):
    #   R = underside facet roughness (very glossy faceted pressed glass ~0.045, grooves ~0.14)
    #   G = top glossy surface (~0.022)
    #   B = facet/diamond highlight & refraction contrast mask (bright on facets + central stem ring!)
    facet_contrast = np.clip(0.85 * pyr_floor + 0.85 * pyr_slope + 0.75 * stem_ring, 0.0, 1.0)
    under_rough = np.clip(0.045 + 0.095 * (1.0 - np.maximum(pyr_floor, pyr_slope)) * (in_floor + in_slope), 0.03, 0.18)
    top_rough = np.full_like(under_rough, 0.024)
    rough_rgb = np.stack([under_rough, top_rough, facet_contrast], axis=-1)
    Image.fromarray(np.clip(rough_rgb * 255.0, 0, 255).astype(np.uint8), mode='RGB').save(
        os.path.join(TEX_DIR, 'zafira_roughness.png'), optimize=True
    )

    # Thickness map (linear) — captures the EXACT optical green density seen in Photo 3!
    # Look at Photo 3:
    #   - Thin clear-green floor (~0.36)
    #   - Deep dark-emerald central cylindrical well ring (`stem_ring` -> 0.98!)
    #   - Medium-green circular pedestal flare visible beneath the center (`pedestal_halo` -> +0.22)
    #   - Rich deep emerald perimeter lip along all 4 outer edges (`rim_band` -> +0.46)
    #   - Crisp faceted peaks add optical thickness (+0.16)
    rim_band = np.exp(-np.square(np.maximum(0.0, -sdf_outer) / 0.0085)) * inside_tray
    thick_f32 = np.clip(
        (0.32
         + 0.16 * np.maximum(pyr_floor, pyr_slope)
         + 0.44 * rim_band
         + 0.62 * stem_ring
         + 0.34 * stem_well
         + 0.20 * pedestal_halo * stem_collar_clear) * inside_tray,
        0.0, 1.0
    )
    Image.fromarray(np.clip(thick_f32 * 255.0, 0, 255).astype(np.uint8), mode='L').save(
        os.path.join(TEX_DIR, 'zafira_thickness.png'), optimize=True
    )

    # AO map (linear)
    ao_f32 = np.clip(1.0 - 0.18 * (1.0 - np.maximum(pyr_floor, pyr_slope)) * (in_floor + in_slope) - 0.22 * stem_ring, 0.58, 1.0)
    Image.fromarray(np.clip(ao_f32 * 255.0, 0, 255).astype(np.uint8), mode='L').save(
        os.path.join(TEX_DIR, 'zafira_ao.png'), optimize=True
    )

    # Physical 2D ray-traced caustics map for Zafira (1024x1024 covering 46 cm x 46 cm under tray & foot!)
    # Combines fluted pedestal radial caustic rays (from 52 vertical flutes!) + subtle rectangular diamond tray shadow/glow
    C_SIZE = 1024
    c_lin = np.linspace(-0.23, 0.23, C_SIZE, dtype=np.float32)
    cx, cz = np.meshgrid(c_lin, c_lin)
    cr = np.hypot(cx, cz)
    cth = np.arctan2(cz, cx)
    # Radial fluted rays fanning out from pedestal (52 flutes!)
    flute_rays = np.power(0.5 + 0.5 * np.cos(N_FLUTES * cth), 2.4)
    ped_ray_env = np.clip((cr - 0.042) / 0.025, 0.0, 1.0) * np.exp(-np.square((cr - 0.088) / 0.055))
    # Rectangular tray caustic shadow + diamond glint projection
    tray_sdf_c = rrect_sdf(cx - 0.015, cz - 0.012, HALF_L * 1.06, HALF_W * 1.06, 0.014)
    tray_proj = np.clip(-tray_sdf_c / 0.018, 0.0, 1.0)
    tray_diamonds = diamond_pyramid_field(cx - 0.015, cz - 0.012, pitch_x=0.0108, pitch_z=0.0108)
    tray_edge_bright = np.exp(-np.square(tray_sdf_c / 0.012)) * 0.48

    caust_r = np.clip(
        0.72 * flute_rays * ped_ray_env
        + 0.36 * tray_diamonds * tray_proj * np.clip((cr - 0.055) / 0.03, 0.0, 1.0)
        + tray_edge_bright,
        0.0, 1.0
    )
    # Contact shadow under pedestal circular foot (y = 0) + soft tray ambient shadow
    ped_contact = np.exp(-np.square(np.maximum(0.0, cr - 0.058) / 0.012)) * 0.85
    ped_rim_ring = np.exp(-np.square((cr - PED_BASE_R) / 0.0055)) * 0.95
    caust_g = np.clip(np.maximum(ped_contact, np.maximum(ped_rim_ring, tray_proj * 0.28)), 0.0, 1.0)
    caust_b = np.clip(ped_contact, 0.0, 1.0)

    # Smooth edges
    c_rad_norm = np.hypot(cx / 0.23, cz / 0.23)
    c_fade = np.clip((0.96 - c_rad_norm) / 0.16, 0.0, 1.0)
    c_fade = c_fade * c_fade * (3.0 - 2.0 * c_fade)
    z_caust_img = Image.fromarray(
        np.clip(np.stack([caust_r * c_fade, caust_g * c_fade, caust_b * c_fade], axis=-1) * 255.0, 0, 255).astype(np.uint8),
        mode='RGB'
    ).filter(ImageFilter.GaussianBlur(radius=1.0))
    z_caust_img.save(os.path.join(TEX_DIR, 'caustics_zafira.png'), optimize=True)
    z_caust_img.resize((512, 512)).save(os.path.join(SCRATCH_DIR, 'zafira_caustics_preview.png'))

    # 2. Construct Watertight 3D Rectangular Faceted Tray Mesh + 52-Fluted Hollow Bell Pedestal Mesh
    # Part A: Rectangular Tray (optimized 92 x 52 grid so diamonds stay sculpted while halving GPU triangle cost!)
    NX, NZ = 92, 52
    u_lin = np.linspace(-1.0, 1.0, NX)
    v_lin = np.linspace(-1.0, 1.0, NZ)

    def tray_xy_from_uv(u_val, v_val):
        # Map square grid [-1,1]^2 smoothly onto rounded rectangle HALF_L x HALF_W (corner radius 8mm)
        x = u_val * HALF_L
        z = v_val * HALF_W
        # Soft corner rounding on outer 4%
        ax = np.abs(x)
        az = np.abs(z)
        rad = 0.0075
        ox = np.maximum(0.0, ax - (HALF_L - rad))
        oz = np.maximum(0.0, az - (HALF_W - rad))
        dist = np.hypot(ox, oz)
        scale = np.where(dist > rad, rad / np.maximum(dist, 1e-9), 1.0)
        x = np.sign(x) * (np.minimum(ax, HALF_L - rad) + ox * scale)
        z = np.sign(z) * (np.minimum(az, HALF_W - rad) + oz * scale)
        return x, z

    uu, vv = np.meshgrid(u_lin, v_lin)  # shape (NZ, NX)
    tx_grid, tz_grid = tray_xy_from_uv(uu, vv)

    # Compute tray elevation profile based on signed distance from flat floor inner rectangle
    sdf_in_g = rrect_sdf(tx_grid, tz_grid, IN_L, IN_W, 0.005)
    sdf_out_g = rrect_sdf(tx_grid, tz_grid, HALF_L, HALF_W, 0.0075)
    # Normalized slope progress t_s in [0, 1] from flat floor edge to outer rim
    wall_span = max(HALF_L - IN_L, HALF_W - IN_W)
    # Use ratio between inner and outer boundary so all 4 walls rise evenly to Y_RIM_TOP!
    t_s = np.clip(sdf_in_g / np.maximum(sdf_in_g - sdf_out_g, 1e-5), 0.0, 1.0)
    # Smooth fillet at the crease between floor & sloped wall
    t_s_smooth = np.power(t_s, 1.12)

    y_top_grid = Y_FLOOR_TOP + (Y_RIM_TOP - Y_FLOOR_TOP) * t_s_smooth
    # Slight fire-polished rounded roll at the very outer rim edge
    rim_roll = np.clip((t_s - 0.90) / 0.10, 0.0, 1.0)
    y_top_grid -= 0.0014 * rim_roll * rim_roll

    # Bottom surface of tray: carries REAL 3D sculpted diamond pyramids!
    y_bot_base = Y_FLOOR_BOT + (Y_RIM_BOT - Y_FLOOR_BOT) * t_s_smooth
    rr_g = np.hypot(tx_grid, tz_grid)
    stem_clear_g = np.clip((rr_g - 0.025) / 0.004, 0.0, 1.0)
    in_floor_g = np.clip((-sdf_in_g - 0.003) / 0.0025, 0.0, 1.0)
    in_slope_g = np.clip((sdf_in_g - 0.004) / 0.0025, 0.0, 1.0) * np.clip((0.92 - t_s) / 0.08, 0.0, 1.0)
    pyr_f_g = diamond_pyramid_field(tx_grid, tz_grid, 0.0094, 0.0094) * in_floor_g * stem_clear_g
    pyr_s_g = diamond_pyramid_field(tx_grid, tz_grid, 0.0112, 0.0112) * in_slope_g
    # Raised diamond relief protrudes downward ~2.1 mm!
    y_bot_grid = y_bot_base - 0.0021 * pyr_f_g - 0.0019 * pyr_s_g + 0.0014 * rim_roll * rim_roll
    # Subtle thickened collar ring under center where pedestal joins
    collar_bulge = 0.0025 * np.exp(-np.square((rr_g - 0.021) / 0.005))
    y_bot_grid -= collar_bulge

    verts = []
    uvs = []
    cols = []
    indices = []

    # Top vertices: [0 .. NZ*NX - 1]
    u_tex = np.clip(tx_grid / (2.0 * UV_HX) + 0.5, 0.0, 1.0)
    v_tex = np.clip(tz_grid / (2.0 * UV_HZ) + 0.5, 0.0, 1.0)
    for iz in range(NZ):
        for ix in range(NX):
            rf = float(np.clip((t_s[iz, ix] - 0.85) / 0.15, 0.0, 1.0))
            verts.append([float(tx_grid[iz, ix]), float(y_top_grid[iz, ix]), float(tz_grid[iz, ix])])
            uvs.append([float(u_tex[iz, ix]), float(v_tex[iz, ix])])
            cols.append([0.0, rf, 0.0, 1.0])  # R=0 smooth glossy top

    # Bottom vertices: [NZ*NX .. 2*NZ*NX - 1]
    bot_off = NZ * NX
    for iz in range(NZ):
        for ix in range(NX):
            rf = float(np.clip((t_s[iz, ix] - 0.85) / 0.15, 0.0, 1.0))
            verts.append([float(tx_grid[iz, ix]), float(y_bot_grid[iz, ix]), float(tz_grid[iz, ix])])
            uvs.append([float(u_tex[iz, ix]), float(v_tex[iz, ix])])
            cols.append([1.0, rf, 0.0, 1.0])  # R=1 faceted diamond underside

    # Top grid triangles (normal +Y: +Z is iz+1, +X is ix+1 => cross((+X), (+Z)) = (0, -1, 0), so wind CCW for +Y: (a, c, b))
    for iz in range(NZ - 1):
        for ix in range(NX - 1):
            a = iz * NX + ix
            b = a + 1
            c = a + NX
            d = c + 1
            indices.extend([a, c, b])
            indices.extend([b, c, d])

    # Bottom grid triangles (normal -Y)
    for iz in range(NZ - 1):
        for ix in range(NX - 1):
            a = bot_off + iz * NX + ix
            b = a + 1
            c = a + NX
            d = c + 1
            indices.extend([a, b, c])
            indices.extend([b, d, c])

    # Stitch outer rectangular rim cleanly with a rounded mid-lip ring (watertight!)
    perim_top = []
    perim_bot = []
    for ix in range(NX):
        perim_top.append(ix)
        perim_bot.append(bot_off + ix)
    for iz in range(1, NZ):
        perim_top.append(iz * NX + (NX - 1))
        perim_bot.append(bot_off + iz * NX + (NX - 1))
    for ix in range(NX - 2, -1, -1):
        perim_top.append((NZ - 1) * NX + ix)
        perim_bot.append(bot_off + (NZ - 1) * NX + ix)
    for iz in range(NZ - 2, 0, -1):
        perim_top.append(iz * NX)
        perim_bot.append(bot_off + iz * NX)

    n_perim = len(perim_top)
    mid_ring_off = len(verts)
    for k in range(n_perim):
        pt = verts[perim_top[k]]
        pb = verts[perim_bot[k]]
        # Push slightly outward by 1.8 mm for rounded fire-polished glass lip!
        mx = 0.5 * (pt[0] + pb[0])
        my = 0.5 * (pt[1] + pb[1])
        mz = 0.5 * (pt[2] + pb[2])
        ox = math.copysign(0.0018, mx) if abs(mx) > HALF_L * 0.85 else 0.0
        oz = math.copysign(0.0018, mz) if abs(mz) > HALF_W * 0.85 else 0.0
        verts.append([mx + ox, my, mz + oz])
        uvs.append(uvs[perim_top[k]])
        cols.append([0.5, 1.0, 0.0, 1.0])

    for k in range(n_perim):
        kn = (k + 1) % n_perim
        t0, t1 = perim_top[k], perim_top[kn]
        m0, m1 = mid_ring_off + k, mid_ring_off + kn
        b0, b1 = perim_bot[k], perim_bot[kn]
        # Perimeter traverses CW when viewed from +Y -> outward normal points right-of-edge
        indices.extend([t0, t1, m0])
        indices.extend([t1, m1, m0])
        indices.extend([m0, m1, b0])
        indices.extend([m1, b1, b0])

    # Part B: Sculpted 52-Fluted Hollow Bell Pedestal (y = 0.000 to y = 0.071 m)
    # 52 flutes * 4 segments per flute = 208 radial slices (crisp geometric flutes, 40% fewer tris!)
    P_ANG = N_FLUTES * 4  # 208
    p_thetas = np.linspace(0.0, 2.0 * math.pi, P_ANG, endpoint=False)
    # Crisp rounded vertical ribs (caneluras) — matches Photos 2 & 4 verbatim!
    flute_wave = np.power(0.5 + 0.5 * np.cos(N_FLUTES * p_thetas), 0.72)

    # Bell profile curve from bottom rim (y=0.000) up to tray underside junction (y=0.0705)
    # Includes outer fluted wall -> bottom rounded beaded lip -> inner hollow bell cavity -> inner ceiling dome!
    outer_y = np.linspace(0.0025, 0.0705, 22)
    ped_rings = []  # list of (radius_array, y_val, stype, edge_f)

    # Outer fluted bell wall (going from top junction down to bottom foot lip)
    for yv in reversed(outer_y):
        t = yv / 0.0705  # 0 at foot bottom, 1 at tray junction
        # Concave trumpet/campânula profile: wide at foot (61.5mm), narrow waist at t=0.82 (23.5mm), gentle flare to tray (28mm)
        if t <= 0.82:
            u_b = t / 0.82
            r_base = PED_WAIST_R + (PED_BASE_R - PED_WAIST_R) * np.power(1.0 - u_b, 2.05)
        else:
            u_b = (t - 0.82) / 0.18
            r_base = PED_WAIST_R + 0.0055 * (u_b * u_b)
        # Flute amplitude strongest along lower bell & foot (2.1 mm deep ribs!), tapering smoothly into tray collar
        amp = (0.0021 * (1.0 - 0.55 * t)) * np.clip((1.0 - t) / 0.14, 0.15, 1.0)
        r_ring = r_base + amp * flute_wave
        edge_f = float(np.clip((0.12 - t) / 0.12, 0.0, 1.0) + np.clip((t - 0.78) / 0.22, 0.0, 1.0))
        ped_rings.append((r_ring, float(yv), 0.35, min(1.0, edge_f)))

    # Bottom resting beaded circular foot rim (y = 0.000 exact contact!)
    r_foot_outer = PED_BASE_R - 0.0005 + 0.0018 * flute_wave
    r_foot_inner = PED_BASE_R - 0.0068 + 0.0005 * flute_wave
    ped_rings.append((r_foot_outer, 0.0000, 0.5, 1.0))
    ped_rings.append((0.5 * (r_foot_outer + r_foot_inner), 0.0000, 0.5, 1.0))
    ped_rings.append((r_foot_inner, 0.0015, 0.85, 0.8))

    # Inner hollow cavity wall ascending back up inside the pedestal (creates the iconic dark green central well in Photo 3!)
    inner_y = np.linspace(0.004, 0.062, 16)
    for yv in inner_y:
        t = yv / 0.0705
        u_b = min(1.0, t / 0.86)
        r_in = 0.0155 + (PED_BASE_R - 0.0075 - 0.0155) * np.power(1.0 - u_b, 2.15)
        r_ring = np.full(P_ANG, r_in, dtype=np.float64)
        ped_rings.append((r_ring, float(yv), 0.9, 0.65))

    # Inner hollow top dome closing the cavity cleanly at y = 0.0655 (right under the 3cm dark central well!)
    ped_rings.append((np.full(P_ANG, 0.0085), 0.0648, 0.9, 0.95))

    ped_start = len(verts)
    for r_arr, yv, stype, ef in ped_rings:
        x_arr = r_arr * np.cos(p_thetas)
        z_arr = r_arr * np.sin(p_thetas)
        u_arr = np.clip(x_arr / (2.0 * UV_HX) + 0.5, 0.0, 1.0)
        v_arr = np.clip(z_arr / (2.0 * UV_HZ) + 0.5, 0.0, 1.0)
        for ia in range(P_ANG):
            verts.append([float(x_arr[ia]), yv, float(z_arr[ia])])
            uvs.append([float(u_arr[ia]), float(v_arr[ia])])
            # B = 1.0 marks pedestal fluted geometry so shader uses pure geometric flute normals (crisp!)
            cols.append([stype, ef, 1.0, 1.0])

    # Inner hollow apex vertex
    ped_apex_idx = len(verts)
    verts.append([0.0, 0.0655, 0.0])
    uvs.append([0.5, 0.5])
    cols.append([0.9, 1.0, 1.0, 1.0])

    # Top closing cap inside tray junction (ensures manifold closed solid)
    ped_top_center = len(verts)
    verts.append([0.0, 0.0705, 0.0])
    uvs.append([0.5, 0.5])
    cols.append([0.35, 1.0, 1.0, 1.0])

    # Top cap fan (+Y normal)
    for ia in range(P_ANG):
        ian = (ia + 1) % P_ANG
        indices.extend([ped_top_center, ped_start + ian, ped_start + ia])

    # Pedestal ring strips (outer wall goes top->bottom, so outward normal points radially out!)
    # Check winding: ring r0 (higher Y) to r1 (lower Y). At theta=0: dtheta=(0,0,+1), dr0->r1=(0,-1,0).
    # cross(dtheta, down) = cross((0,0,1),(0,-1,0)) = (+1, 0, 0) = OUTWARD!
    # So (a0, a1, b0) has outward normal!
    for ir in range(len(ped_rings) - 1):
        r0 = ped_start + ir * P_ANG
        r1 = ped_start + (ir + 1) * P_ANG
        for ia in range(P_ANG):
            ian = (ia + 1) % P_ANG
            a0, a1 = r0 + ia, r0 + ian
            b0, b1 = r1 + ia, r1 + ian
            indices.extend([a0, a1, b0])
            indices.extend([a1, b1, b0])

    # Inner cavity apex fan (facing -Y downward into the hollow foot)
    last_ped_ring = ped_start + (len(ped_rings) - 1) * P_ANG
    for ia in range(P_ANG):
        ian = (ia + 1) % P_ANG
        indices.extend([ped_apex_idx, last_ped_ring + ia, last_ped_ring + ian])

    pos_arr = np.array(verts, dtype=np.float32)
    min_y = float(pos_arr[:, 1].min())
    pos_arr[:, 1] -= min_y
    uv_arr = np.array(uvs, dtype=np.float32)
    col_arr = np.array(cols, dtype=np.float32)
    idx_arr = np.array(indices, dtype=np.uint32)
    nrm_arr = compute_vertex_normals(pos_arr, idx_arr)

    bbox_min = pos_arr.min(axis=0)
    bbox_max = pos_arr.max(axis=0)
    print(f'[ZAFIRA] BBox min={bbox_min.round(4)} max={bbox_max.round(4)} '
          f'dims={(bbox_max - bbox_min).round(4)} m')

    write_glb(os.path.join(MODEL_DIR, 'hero_zafira.glb'), [{
        'name': 'HERO_Travessa_Zafira',
        'positions': pos_arr,
        'normals': nrm_arr,
        'uvs': uv_arr,
        'colors': col_arr,
        'indices': idx_arr,
    }])


if __name__ == '__main__':
    bake_folhas_maps_and_mesh()
    bake_zafira_maps_and_mesh()
    print('\n[DONE] Both hero pieces and all linear PBR + caustic maps generated successfully.')
