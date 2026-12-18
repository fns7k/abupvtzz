"""
Vitazza ABUP 2027 — Photorealistic 1:1 Metric Architectural Showroom GLB Builder
--------------------------------------------------------------------------------
Builds `public/models/vitazza-showroom.glb` (1 unit = 1 meter, floor y = 0.000)
with 100% real 3D geometry (ZERO 2D billboards, ZERO stemware/taças, ZERO food):

  ACT 1 — Portal & Circular Economy Gallery (z = +5.2 .. -4.0)
    * DOOR_Left & DOOR_Right (sliding freijó + translucent glass portal doors)
    * 4 recessed backlit gallery frames with bespoke high-res editorial artworks
    * Slatted freijó ceiling, honed limestone floor, mineral plaster walls

  ACT 2 — Sunlit Brazilian Modernist Dining Hall (z = -4.0 .. -12.8)
    * 3D sculpted geometric Cobogó breeze-block sun wall (x = -4.6)
    * Floor-to-ceiling bronze window bay + real 3D exterior tropical garden
      (curved multi-frond Monstera, Areca palms, Philodendron in stone beds)
    * Honed Travertine dining table (2.60 x 1.15 m, exact surface y = 0.760 m)
      on 2 fluted stone plinth legs
    * 4 modernist freijó & raw linen dining chairs
    * 4 woven natural-fiber placemats + folded raw-linen napkins
    * ZERO stemware / ZERO food — clear stage for HERO_CentroMesa_Folhas

  ACT 3 — Lounge & Sculptural Aparador (z = -11.5 .. -18.8, x = -1.5 .. +5.5)
    * Textured Brazilian Sandstone feature wall (x = +5.25) with vertical flutes
    * 2 brushed-bronze architectural wall sconces
    * Sculptural Sideboard/Aparador (2.20 x 0.56 m, exact surface y = 0.840 m)
      with fluted freijó cabinetry & honed brushed cream marble slab top
    * 1 matte stoneware architectural vessel on far side (ZERO stemware!)
    * Modernist freijó + bouclé lounge armchair + 3D tropical indoor Strelitzia planter

  ACT 5 — Manifesto Mineral Gallery Alcove (z = -17.5 .. -23.0)
    * Monumental sunlit mineral plaster & travertine horizon gallery backdrop
      behind the Manifesto typography & cannon-es 3D glass VITAZZA letters

Also generates seamless high-resolution PBR material textures (albedo, normal,
roughness, AO + UV2 baked global illumination & cobogó golden-hour lightmap)
into `public/textures/arch_*.png`.
"""

import json
import math
import os
import struct
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
TEX_DIR = os.path.join(ROOT, 'public', 'textures')
MODEL_DIR = os.path.join(ROOT, 'public', 'models')
os.makedirs(TEX_DIR, exist_ok=True)
os.makedirs(MODEL_DIR, exist_ok=True)


# ---------------------------------------------------------------------------
# Procedural Tileable Architectural PBR Texture Synthesis (100% Offline)
# ---------------------------------------------------------------------------
def fbm_2d(h, w, scales=(4, 8, 16, 32, 64), weights=(0.35, 0.25, 0.2, 0.12, 0.08), seed=42):
    rng = np.random.default_rng(seed)
    acc = np.zeros((h, w), dtype=np.float32)
    for sc, wt in zip(scales, weights):
        gh = max(2, sc)
        gw = max(2, sc)
        grid = rng.random((gh, gw), dtype=np.float32)
        # Tileable wrap padding before bicubic resize
        pad = np.pad(grid, 1, mode='wrap')
        img = Image.fromarray((pad * 255).astype(np.uint8)).resize(
            (w + 2 * max(1, w // gw), h + 2 * max(1, h // gh)), Image.Resampling.BICUBIC
        )
        arr = np.asarray(img, dtype=np.float32) / 255.0
        ox = max(1, w // gw)
        oy = max(1, h // gh)
        acc += arr[oy:oy + h, ox:ox + w] * wt
    mn, mx = acc.min(), acc.max()
    return (acc - mn) / max(mx - mn, 1e-6)


def height_to_normal(h_arr, strength=4.0):
    gy, gx = np.gradient(h_arr)
    nx = -gx * strength
    ny = -gy * strength
    nz = np.ones_like(h_arr)
    inv = 1.0 / np.sqrt(nx * nx + ny * ny + nz * nz + 1e-12)
    rgb = np.stack([nx * inv * 0.5 + 0.5, ny * inv * 0.5 + 0.5, nz * inv * 0.5 + 0.5], axis=-1)
    return np.clip(rgb * 255, 0, 255).astype(np.uint8)


def generate_arch_textures():
    print('[TEX] Synthesizing architectural PBR textures...')
    S = 512

    # 1. Honed Warm Travertine (dining table & plinths)
    n1 = fbm_2d(S, S, (3, 6, 14, 32, 64), (0.35, 0.25, 0.2, 0.12, 0.08), seed=101)
    # Sedimentary horizontal veining
    y_lin = np.linspace(0, 2 * math.pi, S, dtype=np.float32)[:, None]
    vein = 0.5 + 0.5 * np.sin(y_lin * 5.0 + n1 * 4.8)
    pores_n = fbm_2d(S, S, (24, 48, 96), (0.4, 0.35, 0.25), seed=102)
    pores = np.clip((pores_n - 0.72) / 0.28, 0.0, 1.0)
    trav_r = 0.87 - 0.09 * vein - 0.14 * pores + 0.04 * (n1 - 0.5)
    trav_g = 0.83 - 0.09 * vein - 0.14 * pores + 0.03 * (n1 - 0.5)
    trav_b = 0.76 - 0.08 * vein - 0.13 * pores + 0.03 * (n1 - 0.5)
    Image.fromarray(np.clip(np.stack([trav_r, trav_g, trav_b], -1) * 255, 0, 255).astype(np.uint8)).save(
        os.path.join(TEX_DIR, 'arch_travertine_albedo.png'), optimize=True
    )
    Image.fromarray(height_to_normal(0.5 + 0.18 * vein - 0.48 * pores, strength=6.5)).save(
        os.path.join(TEX_DIR, 'arch_travertine_normal.png'), optimize=True
    )
    trav_rough = np.clip(0.62 + 0.08 * vein + 0.24 * pores, 0.52, 0.92)
    Image.fromarray((trav_rough * 255).astype(np.uint8), 'L').save(
        os.path.join(TEX_DIR, 'arch_travertine_rough.png'), optimize=True
    )

    # 2. Natural Brazilian Freijó Wood (fine straight architectural cathedral grain & natural pores)
    n_wood = fbm_2d(S, S, (2, 5, 12, 28), (0.45, 0.30, 0.17, 0.08), seed=201)
    # Stretch turbulence heavily along grain axis (Y) so wood fibers run straight & authentic
    n_wood_str = np.asarray(
        Image.fromarray((n_wood * 255).astype(np.uint8)).resize((S, S // 8)).resize((S, S), Image.Resampling.BICUBIC),
        dtype=np.float32,
    ) / 255.0
    x_lin = np.linspace(0, 2 * math.pi, S, dtype=np.float32)[None, :]
    grain = 0.5 + 0.5 * np.sin(x_lin * 28.0 + n_wood_str * 5.2)
    grain_fine = 0.5 + 0.5 * np.sin(x_lin * 74.0 + n_wood_str * 8.5)
    fine_fiber = fbm_2d(S, S, (16, 48, 112), (0.3, 0.35, 0.35), seed=202)
    fine_fiber = np.asarray(
        Image.fromarray((fine_fiber * 255).astype(np.uint8)).resize((S, S // 6)).resize((S, S), Image.Resampling.BILINEAR),
        dtype=np.float32,
    ) / 255.0
    dark_streak = 0.65 * np.power(grain, 2.6) + 0.35 * np.power(grain_fine, 3.0)
    w_r = 0.61 - 0.11 * dark_streak - 0.06 * fine_fiber
    w_g = 0.45 - 0.10 * dark_streak - 0.05 * fine_fiber
    w_b = 0.30 - 0.08 * dark_streak - 0.04 * fine_fiber
    Image.fromarray(np.clip(np.stack([w_r, w_g, w_b], -1) * 255, 0, 255).astype(np.uint8)).save(
        os.path.join(TEX_DIR, 'arch_freijo_albedo.png'), optimize=True
    )
    Image.fromarray(height_to_normal(0.5 + 0.16 * grain - 0.22 * fine_fiber, strength=3.6)).save(
        os.path.join(TEX_DIR, 'arch_freijo_normal.png'), optimize=True
    )
    w_rough = np.clip(0.44 + 0.15 * dark_streak + 0.16 * fine_fiber, 0.36, 0.78)
    Image.fromarray((w_rough * 255).astype(np.uint8), 'L').save(
        os.path.join(TEX_DIR, 'arch_freijo_rough.png'), optimize=True
    )

    # 3. Mineral Lime Plaster (showroom walls & arches)
    np1 = fbm_2d(S, S, (4, 10, 24, 60), (0.42, 0.28, 0.18, 0.12), seed=301)
    p_r = 0.91 + 0.045 * (np1 - 0.5)
    p_g = 0.885 + 0.045 * (np1 - 0.5)
    p_b = 0.84 + 0.04 * (np1 - 0.5)
    Image.fromarray(np.clip(np.stack([p_r, p_g, p_b], -1) * 255, 0, 255).astype(np.uint8)).save(
        os.path.join(TEX_DIR, 'arch_plaster_albedo.png'), optimize=True
    )
    Image.fromarray(height_to_normal(np1, strength=3.2)).save(
        os.path.join(TEX_DIR, 'arch_plaster_normal.png'), optimize=True
    )
    Image.fromarray(np.clip((0.82 + 0.12 * np1) * 255, 0, 255).astype(np.uint8), 'L').save(
        os.path.join(TEX_DIR, 'arch_plaster_rough.png'), optimize=True
    )

    # 4. Textured Brazilian Sandstone / Arenito (subtle refined mineral layering)
    ns = fbm_2d(S, S, (4, 12, 28, 72), (0.32, 0.28, 0.22, 0.18), seed=401)
    strata = 0.5 + 0.5 * np.sin(y_lin * 6.0 + ns * 2.4)
    s_r = 0.855 - 0.038 * strata + 0.035 * (ns - 0.5)
    s_g = 0.795 - 0.038 * strata + 0.035 * (ns - 0.5)
    s_b = 0.705 - 0.034 * strata + 0.030 * (ns - 0.5)
    Image.fromarray(np.clip(np.stack([s_r, s_g, s_b], -1) * 255, 0, 255).astype(np.uint8)).save(
        os.path.join(TEX_DIR, 'arch_sandstone_albedo.png'), optimize=True
    )
    Image.fromarray(height_to_normal(0.45 * ns + 0.22 * strata, strength=4.2)).save(
        os.path.join(TEX_DIR, 'arch_sandstone_normal.png'), optimize=True
    )
    Image.fromarray(np.clip((0.80 + 0.14 * ns) * 255, 0, 255).astype(np.uint8), 'L').save(
        os.path.join(TEX_DIR, 'arch_sandstone_rough.png'), optimize=True
    )

    # 5. Honed Limestone Large-Format Floor Slabs (with architectural grout joints)
    nf = fbm_2d(S, S, (4, 10, 28, 64), (0.38, 0.28, 0.20, 0.14), seed=501)
    yy, xx = np.mgrid[0:S, 0:S]
    grout = ((xx % (S // 2) < 3) | (yy % (S // 2) < 3)).astype(np.float32)
    tile_var = (((xx // (S // 2)) + 2 * (yy // (S // 2))) % 3) * 0.014
    f_r = 0.855 - 0.04 * nf - 0.10 * grout - tile_var
    f_g = 0.82 - 0.04 * nf - 0.10 * grout - tile_var
    f_b = 0.76 - 0.035 * nf - 0.09 * grout - tile_var
    Image.fromarray(np.clip(np.stack([f_r, f_g, f_b], -1) * 255, 0, 255).astype(np.uint8)).save(
        os.path.join(TEX_DIR, 'arch_floor_albedo.png'), optimize=True
    )
    Image.fromarray(height_to_normal(0.5 + 0.15 * nf - 0.45 * grout, strength=5.0)).save(
        os.path.join(TEX_DIR, 'arch_floor_normal.png'), optimize=True
    )
    Image.fromarray(np.clip((0.55 + 0.14 * nf + 0.32 * grout) * 255, 0, 255).astype(np.uint8), 'L').save(
        os.path.join(TEX_DIR, 'arch_floor_rough.png'), optimize=True
    )

    # 6. Brushed Cream Marble (Sideboard top under Zafira)
    nm = fbm_2d(S, S, (3, 7, 18, 44), (0.42, 0.28, 0.18, 0.12), seed=601)
    diag = np.linspace(0, 2 * math.pi, S, dtype=np.float32)
    gx_m, gy_m = np.meshgrid(diag, diag)
    m_vein = np.power(np.abs(np.sin(gx_m * 1.5 + gy_m * 1.0 + nm * 5.2)), 0.32)
    m_r = 0.84 + 0.07 * m_vein - 0.04 * nm
    m_g = 0.815 + 0.065 * m_vein - 0.04 * nm
    m_b = 0.77 + 0.06 * m_vein - 0.035 * nm
    Image.fromarray(np.clip(np.stack([m_r, m_g, m_b], -1) * 255, 0, 255).astype(np.uint8)).save(
        os.path.join(TEX_DIR, 'arch_marble_albedo.png'), optimize=True
    )
    Image.fromarray(height_to_normal(0.5 + 0.12 * m_vein + 0.1 * nm, strength=3.0)).save(
        os.path.join(TEX_DIR, 'arch_marble_normal.png'), optimize=True
    )
    Image.fromarray(np.clip((0.44 + 0.14 * (1.0 - m_vein) + 0.06 * nm) * 255, 0, 255).astype(np.uint8), 'L').save(
        os.path.join(TEX_DIR, 'arch_marble_rough.png'), optimize=True
    )

    # 7. Raw Linen Textile (napkins & upholstery)
    TS = 256
    ty, tx = np.mgrid[0:TS, 0:TS].astype(np.float32)
    warp = 0.5 + 0.5 * np.sin(tx * 2.0 * math.pi / 4.0)
    weft = 0.5 + 0.5 * np.sin(ty * 2.0 * math.pi / 4.0)
    weave = 0.5 * warp + 0.5 * weft
    nl = fbm_2d(TS, TS, (6, 18, 48), (0.4, 0.35, 0.25), seed=701)
    l_r = 0.88 - 0.06 * weave - 0.05 * nl
    l_g = 0.845 - 0.06 * weave - 0.05 * nl
    l_b = 0.78 - 0.055 * weave - 0.045 * nl
    Image.fromarray(np.clip(np.stack([l_r, l_g, l_b], -1) * 255, 0, 255).astype(np.uint8)).save(
        os.path.join(TEX_DIR, 'arch_linen_albedo.png'), optimize=True
    )
    Image.fromarray(height_to_normal(0.6 * weave + 0.25 * nl, strength=6.0)).save(
        os.path.join(TEX_DIR, 'arch_linen_normal.png'), optimize=True
    )

    # 8. Woven Natural Fiber Placemat (sisal / taboa)
    fwarp = 0.5 + 0.5 * np.sin(tx * 2.0 * math.pi / 8.0)
    fweft = 0.5 + 0.5 * np.sin(ty * 2.0 * math.pi / 8.0)
    checker = (((tx // 8) + (ty // 8)) % 2).astype(np.float32)
    basket = checker * fwarp + (1.0 - checker) * fweft
    nfib = fbm_2d(TS, TS, (8, 24, 64), (0.35, 0.35, 0.3), seed=801)
    fb_r = 0.74 - 0.11 * basket - 0.07 * nfib
    fb_g = 0.65 - 0.10 * basket - 0.06 * nfib
    fb_b = 0.51 - 0.09 * basket - 0.05 * nfib
    Image.fromarray(np.clip(np.stack([fb_r, fb_g, fb_b], -1) * 255, 0, 255).astype(np.uint8)).save(
        os.path.join(TEX_DIR, 'arch_fiber_albedo.png'), optimize=True
    )
    Image.fromarray(height_to_normal(0.72 * basket + 0.22 * nfib, strength=9.0)).save(
        os.path.join(TEX_DIR, 'arch_fiber_normal.png'), optimize=True
    )

    # 9. Four Backlit Circular Economy Gallery Editorial Panels (768 x 1024)
    generate_gallery_panel_artworks()

    # 10. Baked Golden Hour Cobogó Floor Lightmap / Architectural AO (1024 x 1024)
    generate_floor_lightmap()


def load_font(size, bold=False):
    candidates = [
        r'C:\Windows\Fonts\segoeuib.ttf' if bold else r'C:\Windows\Fonts\segoeui.ttf',
        r'C:\Windows\Fonts\arialbd.ttf' if bold else r'C:\Windows\Fonts\arial.ttf',
    ]
    for p in candidates:
        if os.path.exists(p):
            try:
                return ImageFont.truetype(p, size)
            except Exception:
                pass
    return ImageFont.load_default()


def generate_gallery_panel_artworks():
    panels = [
        ('arch_gallery_01.png', '01', 'COLETA &', 'COOPERATIVAS',
         '100% Caco de Vidro Reciclado',
         'Parceria ativa com cooperativas\nbrasileiras na economia circular.',
         (48, 96, 84), (222, 236, 230), 'circles'),
        ('arch_gallery_02.png', '02', 'FORNO &', 'FUSÃO',
         'Mogi das Cruzes · SP',
         'Fusão de alta eficiência energética\ncom menor emissão de poluentes.',
         (164, 102, 54), (242, 229, 212), 'glow'),
        ('arch_gallery_03.png', '03', 'MOLDE &', 'DESIGN',
         '100% Vidro Reciclado · Natural',
         'Relevo botânico e geométrico em\ntonalidade verde-água autêntica.',
         (63, 115, 102), (228, 240, 235), 'radial'),
        ('arch_gallery_04.png', '04', 'CASA', 'BRASILEIRA',
         'ABUP 2027 · Coleção Vitazza',
         'Design atemporal em diálogo com\npedra natural, freijó e luz solar.',
         (96, 82, 64), (239, 233, 222), 'arch'),
    ]

    W, H = 768, 1024
    for fname, idx, t1, t2, sub, body, accent, bg, motif in panels:
        img = Image.new('RGB', (W, H), bg)
        draw = ImageDraw.Draw(img)

        # Subtle architectural warm-top gradient
        arr = np.asarray(img, dtype=np.float32)
        yy = np.linspace(0, 1, H, dtype=np.float32)[:, None, None]
        grad = 1.04 - 0.12 * yy
        arr = np.clip(arr * grad, 0, 255).astype(np.uint8)
        img = Image.fromarray(arr)
        draw = ImageDraw.Draw(img)

        # Subtle architectural hairline border
        draw.rectangle([38, 38, W - 38, H - 38], outline=accent, width=2)

        # Custom minimalist architectural artwork motif in upper/center composition
        cx, cy = W // 2, 430
        if motif == 'circles':
            for r, w in [(210, 3), (160, 2), (105, 4), (52, 2)]:
                draw.ellipse([cx - r, cy - r, cx + r, cy + r], outline=accent, width=w)
            for k in range(12):
                a = k * math.pi / 6.0
                x1, y1 = cx + 108 * math.cos(a), cy + 108 * math.sin(a)
                x2, y2 = cx + 206 * math.cos(a), cy + 206 * math.sin(a)
                draw.line([x1, y1, x2, y2], fill=accent, width=2)
        elif motif == 'glow':
            for r in range(215, 25, -18):
                t = 1.0 - r / 215.0
                col = tuple(int(bg[c] * (1 - t * 0.62) + accent[c] * (t * 0.62)) for c in range(3))
                draw.ellipse([cx - r, cy - r, cx + r, cy + r], fill=col)
            draw.ellipse([cx - 215, cy - 215, cx + 215, cy + 215], outline=accent, width=2)
        elif motif == 'radial':
            for k in range(24):
                a = k * math.pi / 12.0
                r_end = 210 if k % 2 == 0 else 172
                x1, y1 = cx + 36 * math.cos(a), cy + 36 * math.sin(a)
                x2, y2 = cx + r_end * math.cos(a), cy + r_end * math.sin(a)
                draw.line([x1, y1, x2, y2], fill=accent, width=4 if k % 2 == 0 else 2)
            draw.ellipse([cx - 36, cy - 36, cx + 36, cy + 36], outline=accent, width=3)
            draw.ellipse([cx - 212, cy - 212, cx + 212, cy + 212], outline=accent, width=2)
        elif motif == 'arch':
            for dx, r in [(-95, 120), (0, 165), (95, 120)]:
                draw.arc([cx + dx - r, cy - r, cx + dx + r, cy + r], 180, 360, fill=accent, width=3)
                draw.line([cx + dx - r, cy, cx + dx - r, cy + 165], fill=accent, width=2)
                draw.line([cx + dx + r, cy, cx + dx + r, cy + 165], fill=accent, width=2)
            draw.line([cx - 220, cy + 165, cx + 220, cy + 165], fill=accent, width=3)

        f_idx = load_font(34, bold=True)
        f_title = load_font(66, bold=True)
        f_sub = load_font(28, bold=True)
        f_body = load_font(27, bold=False)
        f_brand = load_font(22, bold=True)

        draw.text((72, 74), f'VITAZZA · ECONOMIA CIRCULAR', fill=accent, font=f_brand)
        draw.text((W - 122, 68), idx, fill=accent, font=f_idx)
        draw.line([72, 122, W - 72, 122], fill=accent, width=1)

        draw.text((72, 682), t1, fill=(28, 36, 33), font=f_title)
        draw.text((72, 752), t2, fill=accent, font=f_title)
        draw.text((72, 838), sub.upper(), fill=accent, font=f_sub)
        draw.multiline_text((72, 886), body, fill=(65, 76, 71), font=f_body, spacing=8)

        img.save(os.path.join(TEX_DIR, fname), optimize=True)


def generate_floor_lightmap():
    """
    Generates UV2 architectural lightmap (1024x1024) covering world XZ:
      x in [-6.0, +7.0], z in [-24.0, +6.0]
    Bakes soft Golden Hour Cobogó sunlight shafts across the dining room floor,
    table/chair/sideboard grounded contact AO shadows, and warm gallery light pools.
    """
    S = 1024
    xs = np.linspace(-6.0, 7.0, S, dtype=np.float32)
    zs = np.linspace(-24.0, 6.0, S, dtype=np.float32)
    gx, gz = np.meshgrid(xs, zs)

    # Warm ambient baseline
    lm = np.full((S, S, 3), [0.80, 0.78, 0.74], dtype=np.float32)

    # Soft wall-edge AO darkening in corridor (z in [-3.8, +2.0], x in [-2.3, +2.3])
    in_corr = (gz > -4.0) & (gz < 2.2)
    corr_wall_ao = np.clip((2.3 - np.abs(gx)) / 0.65, 0.35, 1.0)
    lm[in_corr] *= corr_wall_ao[in_corr, None]

    # Golden Hour Cobogó dappled light shafts across dining floor (from left wall x=-4.6 toward +X, -Z)
    in_dining = (gz >= -13.0) & (gz <= -4.0) & (gx >= -4.6) & (gx <= 4.6)
    # Periodic geometric cobogó pattern projected diagonally onto floor!
    u_sun = (gz + 8.6) * 2.2 - (gx + 4.6) * 0.42
    v_sun = (gx + 4.6) * 1.1
    shaft = np.power(0.5 + 0.5 * np.cos(u_sun * math.pi), 2.0) * np.exp(-np.square((gx + 1.4) / 3.2))
    sun_env = np.clip((gz + 12.2) / 1.5, 0.0, 1.0) * np.clip((-4.6 - gz) / 1.5, 0.0, 1.0)
    gold_boost = shaft * sun_env * 0.36
    lm[:, :, 0] += gold_boost * 1.12
    lm[:, :, 1] += gold_boost * 0.92
    lm[:, :, 2] += gold_boost * 0.62

    # Warm sconce & sideboard floor glow in lounge (x ~ 4.5, z ~ -15.4)
    lounge_d = np.hypot(gx - 3.6, gz + 15.4)
    lounge_glow = np.exp(-np.square(lounge_d / 3.4)) * 0.16
    lm[:, :, 0] += lounge_glow * 1.15
    lm[:, :, 1] += lounge_glow * 0.90
    lm[:, :, 2] += lounge_glow * 0.65

    # Grounded soft contact shadows under furniture!
    # 1. Dining table footprint (center 0, -8.6, 2.6 x 1.15)
    dt_dx = np.maximum(0.0, np.abs(gx - 0.0) - 1.18)
    dt_dz = np.maximum(0.0, np.abs(gz + 8.6) - 0.50)
    dt_sh = np.exp(-np.square(np.hypot(dt_dx, dt_dz) / 0.42)) * 0.42
    # Deeper contact shadow under the 2 travertine column legs (x = +-0.75, z = -8.6)
    leg1 = np.exp(-np.square(np.hypot(gx + 0.75, gz + 8.6) / 0.28)) * 0.45
    leg2 = np.exp(-np.square(np.hypot(gx - 0.75, gz + 8.6) / 0.28)) * 0.45
    # 2. Sideboard footprint (center 4.55, -15.4, depth 0.56 along X, length 2.20 along Z)
    sb_dx = np.maximum(0.0, np.abs(gx - 4.55) - 0.28)
    sb_dz = np.maximum(0.0, np.abs(gz + 15.4) - 1.08)
    sb_sh = np.exp(-np.square(np.hypot(sb_dx, sb_dz) / 0.28)) * 0.52
    # 3. Lounge armchair footprint (1.65, -16.1)
    ch_sh = np.exp(-np.square(np.hypot(gx - 1.65, gz + 16.1) / 0.55)) * 0.36

    total_ao = np.clip(1.0 - np.maximum.reduce([dt_sh, leg1, leg2, sb_sh, ch_sh]), 0.32, 1.0)
    lm *= total_ao[:, :, None]

    img = Image.fromarray(np.clip(lm * 255.0, 0, 255).astype(np.uint8), mode='RGB').filter(
        ImageFilter.GaussianBlur(radius=2.5)
    )
    img.save(os.path.join(TEX_DIR, 'arch_floor_lightmap.png'), optimize=True)


# ---------------------------------------------------------------------------
# Parametric 3D Architectural Mesh Builder Helpers
# ---------------------------------------------------------------------------
class MeshBuilder:
    def __init__(self, name, material_key):
        self.name = name
        self.material_key = material_key
        self.pos = []
        self.nrm = []
        self.uv0 = []
        self.uv1 = []
        self.idx = []

    def _floor_uv2(self, x, z):
        return ((x + 6.0) / 13.0, (z + 24.0) / 30.0)

    def add_box(self, cx, cy, cz, sx, sy, sz, uv_scale=1.0, rot_y=0.0):
        hx, hy, hz = sx * 0.5, sy * 0.5, sz * 0.5
        cy_r, sy_r = math.cos(rot_y), math.sin(rot_y)

        def xf(lx, ly, lz):
            rx = lx * cy_r + lz * sy_r
            rz = -lx * sy_r + lz * cy_r
            return (cx + rx, cy + ly, cz + rz)

        def xfn(nx, ny, nz):
            return (nx * cy_r + nz * sy_r, ny, -nx * sy_r + nz * cy_r)

        faces = [
            # (+X)
            ([(hx, -hy, hz), (hx, -hy, -hz), (hx, hy, -hz), (hx, hy, hz)], (1, 0, 0), sz, sy),
            # (-X)
            ([(-hx, -hy, -hz), (-hx, -hy, hz), (-hx, hy, hz), (-hx, hy, -hz)], (-1, 0, 0), sz, sy),
            # (+Y)
            ([(-hx, hy, hz), (hx, hy, hz), (hx, hy, -hz), (-hx, hy, -hz)], (0, 1, 0), sx, sz),
            # (-Y)
            ([(-hx, -hy, -hz), (hx, -hy, -hz), (hx, -hy, hz), (-hx, -hy, hz)], (0, -1, 0), sx, sz),
            # (+Z)
            ([(-hx, -hy, hz), (hx, -hy, hz), (hx, hy, hz), (-hx, hy, hz)], (0, 0, 1), sx, sy),
            # (-Z)
            ([(hx, -hy, -hz), (-hx, -hy, -hz), (-hx, hy, -hz), (hx, hy, -hz)], (0, 0, -1), sx, sy),
        ]
        uvs_quad = [(0, 0), (1, 0), (1, 1), (0, 1)]
        for corners, n, us, vs in faces:
            base = len(self.pos)
            rn = xfn(*n)
            for (lx, ly, lz), (u, v) in zip(corners, uvs_quad):
                wx, wy, wz = xf(lx, ly, lz)
                self.pos.append((wx, wy, wz))
                self.nrm.append(rn)
                self.uv0.append((u * us * uv_scale, v * vs * uv_scale))
                self.uv1.append(self._floor_uv2(wx, wz))
            self.idx.extend([base, base + 1, base + 2, base, base + 2, base + 3])

    def add_cylinder(self, cx, y0, y1, r_bot, r_top, segs=32, flute_n=0, flute_amp=0.0, uv_scale=1.0):
        base = len(self.pos)
        height = y1 - y0
        for iy, (y, r) in enumerate([(y0, r_bot), (y1, r_top)]):
            for i in range(segs + 1):
                th = (i / segs) * 2.0 * math.pi
                fl = flute_amp * math.cos(flute_n * th) if flute_n > 0 else 0.0
                rr = r + fl
                wx = cx[0] + rr * math.cos(th)
                wz = cx[1] + rr * math.sin(th)
                nx, nz = math.cos(th), math.sin(th)
                self.pos.append((wx, y, wz))
                self.nrm.append((nx, 0.0, nz))
                self.uv0.append(((i / segs) * 2 * math.pi * r * uv_scale, iy * height * uv_scale))
                self.uv1.append(self._floor_uv2(wx, wz))
        ring = segs + 1
        for i in range(segs):
            a, b = base + i, base + i + 1
            c, d = base + ring + i, base + ring + i + 1
            self.idx.extend([a, c, b, b, c, d])
        # Top & bottom caps
        for is_top, y, r in [(True, y1, r_top), (False, y0, r_bot)]:
            c_idx = len(self.pos)
            self.pos.append((cx[0], y, cx[1]))
            self.nrm.append((0.0, 1.0 if is_top else -1.0, 0.0))
            self.uv0.append((0.5, 0.5))
            self.uv1.append(self._floor_uv2(cx[0], cx[1]))
            r_start = len(self.pos)
            for i in range(segs + 1):
                th = (i / segs) * 2.0 * math.pi
                fl = flute_amp * math.cos(flute_n * th) if flute_n > 0 else 0.0
                wx = cx[0] + (r + fl) * math.cos(th)
                wz = cx[1] + (r + fl) * math.sin(th)
                self.pos.append((wx, y, wz))
                self.nrm.append((0.0, 1.0 if is_top else -1.0, 0.0))
                self.uv0.append((0.5 + 0.5 * math.cos(th), 0.5 + 0.5 * math.sin(th)))
                self.uv1.append(self._floor_uv2(wx, wz))
            for i in range(segs):
                if is_top:
                    self.idx.extend([c_idx, r_start + i + 1, r_start + i])
                else:
                    self.idx.extend([c_idx, r_start + i, r_start + i + 1])

    def add_lathe_vase(self, cx, cz, profile_ry, segs=32):
        """profile_ry: list of (radius, y) from bottom to top."""
        base = len(self.pos)
        nr = len(profile_ry)
        for ir, (r, y) in enumerate(profile_ry):
            # Approximate slope normal
            r_prev, y_prev = profile_ry[max(0, ir - 1)]
            r_next, y_next = profile_ry[min(nr - 1, ir + 1)]
            dr = r_next - r_prev
            dy = y_next - y_prev
            ln = math.hypot(dr, dy) or 1.0
            n_rad, n_y = dy / ln, -dr / ln
            for i in range(segs + 1):
                th = (i / segs) * 2.0 * math.pi
                wx = cx + r * math.cos(th)
                wz = cz + r * math.sin(th)
                self.pos.append((wx, y, wz))
                self.nrm.append((n_rad * math.cos(th), n_y, n_rad * math.sin(th)))
                self.uv0.append((i / segs, ir / max(1, nr - 1)))
                self.uv1.append(self._floor_uv2(wx, wz))
        ring = segs + 1
        for ir in range(nr - 1):
            for i in range(segs):
                a = base + ir * ring + i
                b = a + 1
                c = a + ring
                d = c + 1
                self.idx.extend([a, c, b, b, c, d])

    def add_tropical_leaf(self, origin, yaw, pitch, length, width, arch=0.22, splits=0):
        """Real 3D curved botanical tropical leaf blade (double-sided solid with real curvature!)."""
        nu, nv = 12, 5
        cy, sy = math.cos(yaw), math.sin(yaw)
        cp, sp = math.cos(pitch), math.sin(pitch)

        def to_world(lx, ly, lz):
            # pitch around X, then yaw around Y
            y1 = ly * cp - lz * sp
            z1 = ly * sp + lz * cp
            x2 = lx * cy + z1 * sy
            z2 = -lx * sy + z1 * cy
            return (origin[0] + x2, origin[1] + y1, origin[2] + z2)

        for side in (1.0, -1.0):
            base = len(self.pos)
            for iu in range(nu + 1):
                u = iu / nu  # 0 at stem base -> 1 at leaf tip
                # Botanical teardrop/lanceolate width curve
                w_env = math.sin(math.pow(u, 0.72) * math.pi)
                if splits > 0 and 0.2 < u < 0.85:
                    # Subtle Monstera fenestration notches along edge
                    notch = abs(math.sin(u * splits * math.pi))
                    w_env *= (0.62 + 0.38 * notch)
                z_local = u * length
                y_arch = math.sin(u * math.pi * 0.85) * arch - 0.35 * arch * (u * u)
                for iv in range(nv + 1):
                    v = (iv / nv) * 2.0 - 1.0  # -1..+1 across leaf width
                    x_local = v * width * 0.5 * w_env
                    # Gentle V-fold along midrib
                    y_fold = abs(v) * width * 0.08 + side * 0.0025
                    wx, wy, wz = to_world(x_local, y_arch + y_fold, z_local)
                    # Approximate normal
                    nx_l = -0.18 * (1 if v > 0 else -1) * side
                    ny_l = side
                    nz_l = -0.22 * (u - 0.35) * side
                    ln = math.sqrt(nx_l * nx_l + ny_l * ny_l + nz_l * nz_l)
                    nx_l, ny_l, nz_l = nx_l / ln, ny_l / ln, nz_l / ln
                    # Rotate normal
                    yn1 = ny_l * cp - nz_l * sp
                    zn1 = ny_l * sp + nz_l * cp
                    xn2 = nx_l * cy + zn1 * sy
                    zn2 = -nx_l * sy + zn1 * cy
                    self.pos.append((wx, wy, wz))
                    self.nrm.append((xn2, yn1, zn2))
                    self.uv0.append((u, 0.5 + 0.5 * v))
                    self.uv1.append(self._floor_uv2(wx, wz))
            row = nv + 1
            for iu in range(nu):
                for iv in range(nv):
                    a = base + iu * row + iv
                    b = a + 1
                    c = a + row
                    d = c + 1
                    if side > 0:
                        self.idx.extend([a, c, b, b, c, d])
                    else:
                        self.idx.extend([a, b, c, b, d, c])

    def add_quad_panel(self, center, normal_dir, width, height):
        """Vertical backlit gallery panel with full [0,1] UV0."""
        base = len(self.pos)
        cx, cy, cz = center
        hw, hh = width * 0.5, height * 0.5
        if normal_dir == '+X':
            pts = [(cx, cy - hh, cz + hw), (cx, cy - hh, cz - hw), (cx, cy + hh, cz - hw), (cx, cy + hh, cz + hw)]
            n = (1, 0, 0)
        elif normal_dir == '-X':
            pts = [(cx, cy - hh, cz - hw), (cx, cy - hh, cz + hw), (cx, cy + hh, cz + hw), (cx, cy + hh, cz - hw)]
            n = (-1, 0, 0)
        else:
            pts = [(cx - hw, cy - hh, cz), (cx + hw, cy - hh, cz), (cx + hw, cy + hh, cz), (cx - hw, cy + hh, cz)]
            n = (0, 0, 1)
        uvs = [(0, 1), (1, 1), (1, 0), (0, 0)]
        for p, uv in zip(pts, uvs):
            self.pos.append(p)
            self.nrm.append(n)
            self.uv0.append(uv)
            self.uv1.append(self._floor_uv2(p[0], p[2]))
        self.idx.extend([base, base + 1, base + 2, base, base + 2, base + 3])

    def to_dict(self):
        return {
            'name': self.name,
            'material': self.material_key,
            'positions': np.array(self.pos, dtype=np.float32),
            'normals': np.array(self.nrm, dtype=np.float32),
            'uv0': np.array(self.uv0, dtype=np.float32),
            'uv1': np.array(self.uv1, dtype=np.float32),
            'indices': np.array(self.idx, dtype=np.uint32),
        }


def add_tropical_plant(leaves_mesh, stems_mesh, cx, base_y, cz, scale=1.0, seed=1, dense=14):
    rng = np.random.default_rng(seed)
    for k in range(dense):
        yaw = (k / dense) * 2.0 * math.pi + rng.uniform(-0.22, 0.22)
        tier = k % 3
        pitch = rng.uniform(0.32, 0.65) if tier == 0 else (rng.uniform(0.68, 1.02) if tier == 1 else rng.uniform(0.15, 0.38))
        stem_h = rng.uniform(0.38, 0.85) * scale * (0.75 + 0.2 * tier)
        # Stem cylinder slightly tilted
        sx = cx + math.sin(yaw) * 0.06 * scale
        sz = cz + math.cos(yaw) * 0.06 * scale
        stems_mesh.add_cylinder((sx, sz), base_y, base_y + stem_h, 0.011 * scale, 0.007 * scale, segs=6)
        # Curved tropical blade
        leaf_len = rng.uniform(0.55, 0.95) * scale
        leaf_w = rng.uniform(0.24, 0.42) * scale
        leaves_mesh.add_tropical_leaf(
            (sx, base_y + stem_h * 0.92, sz),
            yaw=yaw,
            pitch=pitch,
            length=leaf_len,
            width=leaf_w,
            arch=rng.uniform(0.18, 0.32) * scale,
            splits=4 if k % 2 == 0 else 0,
        )


def build_showroom_glb():
    generate_arch_textures()
    print('[SHOWROOM] Constructing 1:1 metric 3D architectural geometry...')

    # Material-grouped structural meshes + explicitly named interactive doors!
    m_floor = MeshBuilder('ARCH_Floor_Limestone', 'floor')
    m_plaster = MeshBuilder('ARCH_Walls_Plaster', 'plaster')
    m_sandstone = MeshBuilder('ARCH_Walls_Sandstone', 'sandstone')
    m_cobogo = MeshBuilder('ARCH_Cobogo_Screen', 'sandstone')
    m_freijo = MeshBuilder('ARCH_Timber_Freijo', 'freijo')
    m_travertine = MeshBuilder('ARCH_DiningTable_Travertine', 'travertine')
    m_marble = MeshBuilder('ARCH_Sideboard_Marble', 'marble')
    m_bronze = MeshBuilder('ARCH_Trim_Bronze', 'bronze')
    m_linen = MeshBuilder('ARCH_Textiles_Linen', 'linen')
    m_fiber = MeshBuilder('ARCH_Placemats_Fiber', 'fiber')
    m_ceramic = MeshBuilder('ARCH_Vessels_Stoneware', 'ceramic')
    m_foliage = MeshBuilder('ARCH_Tropical_Foliage', 'foliage')
    m_stems = MeshBuilder('ARCH_Tropical_Stems', 'stems')
    m_window_glass = MeshBuilder('ARCH_Window_Glass', 'arch_glass')
    m_sconce_glow = MeshBuilder('ARCH_Sconce_Glow', 'sconce_glow')

    # Movable sliding portal doors (exact required Mesh IDs!)
    m_door_left = MeshBuilder('DOOR_Left', 'freijo')
    m_door_left_glass = MeshBuilder('DOOR_Left_Glass', 'door_glass')
    m_door_left_pull = MeshBuilder('DOOR_Left_Pull', 'bronze')
    m_door_right = MeshBuilder('DOOR_Right', 'freijo')
    m_door_right_glass = MeshBuilder('DOOR_Right_Glass', 'door_glass')
    m_door_right_pull = MeshBuilder('DOOR_Right_Pull', 'bronze')

    # 4 Backlit gallery panels (distinct materials so each gets its own crisp 768x1024 artwork!)
    m_gal_01 = MeshBuilder('GALLERY_Frame_01', 'gallery_01')
    m_gal_02 = MeshBuilder('GALLERY_Frame_02', 'gallery_02')
    m_gal_03 = MeshBuilder('GALLERY_Frame_03', 'gallery_03')
    m_gal_04 = MeshBuilder('GALLERY_Frame_04', 'gallery_04')

    CEIL_Y = 3.80

    # =========================================================================
    # CONTINUOUS FLOORS & CEILING PLENUM
    # =========================================================================
    # Main interior honed limestone floor slab (y_top = 0.000)
    m_floor.add_box(0.5, -0.05, -9.0, 14.0, 0.10, 31.0, uv_scale=0.45)
    # Exterior tropical garden deck along left side (x = -4.6 .. -9.5, z = -14 .. +6)
    m_sandstone.add_box(-7.2, -0.08, -4.5, 5.2, 0.10, 22.0, uv_scale=0.5)
    # Dark acoustic ceiling plenum above freijó slats
    m_plaster.add_box(0.5, CEIL_Y + 0.18, -9.0, 14.0, 0.12, 31.0, uv_scale=0.3)

    # =========================================================================
    # ACT 1: PORTAL & CIRCULAR ECONOMY GALLERY (z = +5.5 .. -4.0)
    # =========================================================================
    # Exterior portal canopy soffit & architectural freijó portal surround at z = +1.80
    m_plaster.add_box(-2.9, CEIL_Y * 0.5, 1.80, 3.5, CEIL_Y, 0.34, uv_scale=0.35)
    m_plaster.add_box(2.9, CEIL_Y * 0.5, 1.80, 3.5, CEIL_Y, 0.34, uv_scale=0.35)
    m_plaster.add_box(0.0, 3.30, 1.80, 2.40, 1.00, 0.34, uv_scale=0.35)
    # Portal wooden jamb surround & overhead track header
    m_freijo.add_box(-1.20, 1.40, 1.80, 0.10, 2.80, 0.38, uv_scale=0.8)
    m_freijo.add_box(1.20, 1.40, 1.80, 0.10, 2.80, 0.38, uv_scale=0.8)
    m_freijo.add_box(0.0, 2.84, 1.80, 2.50, 0.12, 0.40, uv_scale=0.8)
    m_bronze.add_box(0.0, 2.77, 1.80, 4.40, 0.04, 0.05, uv_scale=1.0)  # sliding bronze rail

    # Exterior vestibule side wing walls & travertine planters framing the portal
    m_plaster.add_box(-3.2, CEIL_Y * 0.5, 3.8, 0.25, CEIL_Y, 4.2, uv_scale=0.35)
    m_plaster.add_box(3.2, CEIL_Y * 0.5, 3.8, 0.25, CEIL_Y, 4.2, uv_scale=0.35)
    # Two architectural stone planters flanking entrance doors with real 3D tropical plants!
    for side_x, seed_v in [(-2.15, 11), (2.15, 22)]:
        m_travertine.add_box(side_x, 0.28, 2.55, 0.72, 0.56, 0.72, uv_scale=1.0)
        add_tropical_plant(m_foliage, m_stems, side_x, 0.52, 2.55, scale=0.85, seed=seed_v, dense=11)

    # SLIDING DOUBLE DOORS at z = +1.80 (DOOR_Left covers [-1.15, 0], DOOR_Right covers [0, +1.15])
    # Built in local origin centered at (0,0,0) so SceneManager slides their X smoothly!
    def build_sliding_door(frame_mb, glass_mb, pull_mb, x_center, pull_side_sign):
        # Outer timber stiles & top/bottom rails (width 1.15 m, height 2.74 m)
        w, h, d = 1.15, 2.74, 0.06
        frame_mb.add_box(x_center - w * 0.5 + 0.055, h * 0.5, 1.80, 0.11, h, d, uv_scale=0.9)
        frame_mb.add_box(x_center + w * 0.5 - 0.055, h * 0.5, 1.80, 0.11, h, d, uv_scale=0.9)
        frame_mb.add_box(x_center, 0.11, 1.80, w - 0.22, 0.22, d, uv_scale=0.9)
        frame_mb.add_box(x_center, h - 0.08, 1.80, w - 0.22, 0.16, d, uv_scale=0.9)
        # Architectural horizontal wooden mullion bar
        frame_mb.add_box(x_center, 1.18, 1.80, w - 0.22, 0.05, d * 0.85, uv_scale=0.9)
        # Translucent door glass pane
        glass_mb.add_box(x_center, h * 0.5 + 0.03, 1.80, w - 0.22, h - 0.38, 0.014, uv_scale=0.5)
        # Long brushed-bronze architectural pull handle on inner meeting stile
        px = x_center + pull_side_sign * (w * 0.5 - 0.09)
        pull_mb.add_box(px, 1.24, 1.855, 0.024, 0.72, 0.024, uv_scale=1.0)
        pull_mb.add_box(px, 1.24, 1.745, 0.024, 0.72, 0.024, uv_scale=1.0)
        for py in (0.94, 1.54):
            pull_mb.add_box(px, py, 1.80, 0.020, 0.020, 0.11, uv_scale=1.0)

    build_sliding_door(m_door_left, m_door_left_glass, m_door_left_pull, -0.575, +1.0)
    build_sliding_door(m_door_right, m_door_right_glass, m_door_right_pull, +0.575, -1.0)

    # Gallery Corridor Walls (z = +1.8 .. -4.0, width 4.6 m => x = +-2.30)
    m_plaster.add_box(-2.45, CEIL_Y * 0.5, -1.10, 0.30, CEIL_Y, 5.80, uv_scale=0.35)
    m_plaster.add_box(2.45, CEIL_Y * 0.5, -1.10, 0.30, CEIL_Y, 5.80, uv_scale=0.35)
    # Gallery Skirting / baseboard in bronze
    m_bronze.add_box(-2.29, 0.04, -1.10, 0.02, 0.08, 5.80, uv_scale=1.0)
    m_bronze.add_box(2.29, 0.04, -1.10, 0.02, 0.08, 5.80, uv_scale=1.0)

    # 4 Recessed Backlit Gallery Frames (2 on left wall x=-2.28, 2 on right wall x=+2.28)
    gallery_placements = [
        (m_gal_01, -2.27, +0.15, '+X'),
        (m_gal_02, +2.27, -0.75, '-X'),
        (m_gal_03, -2.27, -1.95, '+X'),
        (m_gal_04, +2.27, -2.85, '-X'),
    ]
    for g_mb, gx_p, gz_p, ndir in gallery_placements:
        fw, fh = 1.12, 1.50
        cy_f = 1.62
        g_mb.add_quad_panel((gx_p, cy_f, gz_p), ndir, fw, fh)
        # Freijó sculptural frame bezel around panel
        sign_x = 1.0 if ndir == '+X' else -1.0
        bx = gx_p + sign_x * 0.02
        m_freijo.add_box(bx, cy_f + fh * 0.5 + 0.03, gz_p, 0.07, 0.06, fw + 0.12, uv_scale=1.0)
        m_freijo.add_box(bx, cy_f - fh * 0.5 - 0.03, gz_p, 0.07, 0.06, fw + 0.12, uv_scale=1.0)
        m_freijo.add_box(bx, cy_f, gz_p - fw * 0.5 - 0.03, 0.07, fh + 0.12, 0.06, uv_scale=1.0)
        m_freijo.add_box(bx, cy_f, gz_p + fw * 0.5 + 0.03, 0.07, fh + 0.12, 0.06, uv_scale=1.0)

    # Continuous Slatted Freijó Ceiling Beams across Gallery + Dining Room + Lounge!
    # Corridor slats (z from +3.4 to -4.0)
    z_curr = 3.4
    while z_curr >= -4.0:
        m_freijo.add_box(0.0, CEIL_Y - 0.06, z_curr, 5.2, 0.14, 0.055, uv_scale=0.6)
        z_curr -= 0.22
    # Dining Hall slats (z from -4.2 to -12.6, wider span x in [-4.6, +4.6])
    z_curr = -4.22
    while z_curr >= -12.6:
        m_freijo.add_box(0.0, CEIL_Y - 0.06, z_curr, 9.2, 0.16, 0.06, uv_scale=0.55)
        z_curr -= 0.24
    # Lounge slats (z from -12.84 to -19.2, x in [-1.8, +5.4])
    z_curr = -12.84
    while z_curr >= -19.2:
        m_freijo.add_box(1.8, CEIL_Y - 0.06, z_curr, 7.2, 0.15, 0.058, uv_scale=0.55)
        z_curr -= 0.24

    # =========================================================================
    # ACT 2: SUNLIT DINING HALL · CENTRO DE MESA FOLHAS (z = -4.0 .. -12.8)
    # =========================================================================
    # Transition bulkhead walls widening from corridor (+-2.3) to dining hall (+-4.6) at z = -4.0
    m_plaster.add_box(-3.45, CEIL_Y * 0.5, -4.0, 2.30, CEIL_Y, 0.30, uv_scale=0.35)
    m_plaster.add_box(+3.45, CEIL_Y * 0.5, -4.0, 2.30, CEIL_Y, 0.30, uv_scale=0.35)
    # Right wall of dining room (x = +4.6, z = -4.0 .. -12.0) — mineral plaster with vertical relief piers
    m_plaster.add_box(4.75, CEIL_Y * 0.5, -8.0, 0.30, CEIL_Y, 8.20, uv_scale=0.35)
    for zp in (-5.5, -8.6, -11.5):
        m_plaster.add_box(4.52, CEIL_Y * 0.5, zp, 0.18, CEIL_Y, 0.42, uv_scale=0.4)
    # Back-left wall enclosing dining hall and framing transition toward lounge (+X)
    m_plaster.add_box(-3.0, CEIL_Y * 0.5, -12.8, 3.5, CEIL_Y, 0.32, uv_scale=0.35)

    # LEFT SUN WALL (x = -4.55): ARCHITECTURAL 3D COBOGÓ SCREEN + GLAZED TROPICAL GARDEN BAY!
    # Section A (z = -4.3 .. -8.3): True 3D Sculpted Hollow Cobogó Breeze-Blocks (10 cols x 9 rows!)
    cob_z0, cob_z1 = -4.35, -8.25
    n_cols, n_rows = 10, 9
    cell_z = (cob_z1 - cob_z0) / n_cols
    cell_y = 3.20 / n_rows
    # Low solid mineral plinth under cobogós & lintel above
    m_sandstone.add_box(-4.55, 0.22, -6.30, 0.26, 0.44, 4.20, uv_scale=0.6)
    m_sandstone.add_box(-4.55, 3.66, -6.30, 0.26, 0.28, 4.20, uv_scale=0.6)
    # Vertical & horizontal cobogó lattice ribs + interior diagonal geometric louvers!
    for ic in range(n_cols + 1):
        zc = cob_z0 + ic * cell_z
        m_cobogo.add_box(-4.55, 2.02, zc, 0.22, 3.20, 0.048, uv_scale=1.2)
    for ir in range(n_rows + 1):
        yc = 0.42 + ir * cell_y
        m_cobogo.add_box(-4.55, yc, -6.30, 0.22, 0.048, 3.92, uv_scale=1.2)
    # Sculptural hollow geometric inner frames inside each cobogó block (creates unmistakable Brazilian shadow play!)
    for ic in range(n_cols):
        zc = cob_z0 + (ic + 0.5) * cell_z
        for ir in range(n_rows):
            yc = 0.42 + (ir + 0.5) * cell_y
            # Rotated inner diamond/arch element inside each cell
            m_cobogo.add_box(-4.55, yc, zc, 0.20, 0.036, abs(cell_z) * 0.58, uv_scale=1.5)
            m_cobogo.add_box(-4.55, yc, zc, 0.20, cell_y * 0.52, 0.036, uv_scale=1.5)

    # Section B (z = -8.3 .. -12.6): Tall Floor-to-Ceiling Bronze Window Bay opening to 3D Tropical Garden!
    m_bronze.add_box(-4.55, 1.90, -8.30, 0.14, 3.80, 0.10, uv_scale=1.0)
    m_bronze.add_box(-4.55, 1.90, -10.45, 0.10, 3.80, 0.07, uv_scale=1.0)
    m_bronze.add_box(-4.55, 1.90, -12.60, 0.14, 3.80, 0.10, uv_scale=1.0)
    m_bronze.add_box(-4.55, 0.06, -10.45, 0.12, 0.12, 4.35, uv_scale=1.0)
    m_bronze.add_box(-4.55, 3.70, -10.45, 0.12, 0.20, 4.35, uv_scale=1.0)
    m_window_glass.add_box(-4.55, 1.90, -10.45, 0.015, 3.55, 4.25, uv_scale=0.3)

    # REAL 3D EXTERIOR BRAZILIAN TROPICAL GARDEN (x = -5.4 .. -8.2, z = -4.5 .. -13.0)
    # Multi-layered 3D sculptural garden wall + concrete planting beds + lush 3D Monstera & Palms!
    m_sandstone.add_box(-8.6, 2.2, -8.5, 0.35, 4.6, 13.5, uv_scale=0.32)
    m_sandstone.add_box(-6.4, 0.26, -8.6, 2.2, 0.52, 9.2, uv_scale=0.45)
    garden_spots = [
        (-5.7, 0.45, -5.4, 1.35, 31, 14),
        (-6.8, 0.45, -6.8, 1.65, 32, 16),
        (-5.6, 0.45, -8.5, 1.45, 33, 15),
        (-7.0, 0.45, -9.8, 1.75, 34, 16),
        (-5.8, 0.45, -11.3, 1.40, 35, 14),
        (-6.9, 0.45, -12.4, 1.55, 36, 13),
    ]
    for gx_p, gy_p, gz_p, sc, sd, dn in garden_spots:
        add_tropical_plant(m_foliage, m_stems, gx_p, gy_p, gz_p, scale=sc, seed=sd, dense=dn)

    # HONED TRAVERTINE DINING TABLE at (0.0, 0.0, -8.60) — EXACT TOP SURFACE y = 0.760 m!
    TX, TZ = 0.0, -8.60
    # Top slab: 2.60 m x 1.15 m x 0.068 m (y from 0.692 to 0.760)
    m_travertine.add_box(TX, 0.726, TZ, 2.60, 0.068, 1.15, uv_scale=0.55)
    # Subtle recessed underside shadow reveal
    m_travertine.add_box(TX, 0.678, TZ, 2.34, 0.028, 0.94, uv_scale=0.55)
    # Two sculptural fluted cylindrical travertine plinth legs (x = +-0.76, z = -8.60, y = 0.000..0.678)
    m_travertine.add_cylinder((TX - 0.76, TZ), 0.0, 0.678, 0.24, 0.22, segs=36, flute_n=18, flute_amp=0.008, uv_scale=0.8)
    m_travertine.add_cylinder((TX + 0.76, TZ), 0.0, 0.678, 0.24, 0.22, segs=36, flute_n=18, flute_amp=0.008, uv_scale=0.8)

    # 4 Woven Natural-Fiber Placemats + Folded Raw Linen Napkins on Table (ZERO STEMWARE / ZERO FOOD!)
    # Positioned generously away from the center (x = +-0.86, z = -8.6 +- 0.34) so Centro de Mesa Folhas reigns supreme!
    place_settings = [
        (TX - 0.84, TZ - 0.34, 0.0),
        (TX + 0.84, TZ - 0.34, 0.0),
        (TX - 0.84, TZ + 0.34, math.pi),
        (TX + 0.84, TZ + 0.34, math.pi),
    ]
    for px, pz, rot in place_settings:
        # Woven natural fiber placemat (0.44 x 0.31 x 0.005 m resting flush at y = 0.760)
        m_fiber.add_box(px, 0.7625, pz, 0.44, 0.005, 0.31, uv_scale=3.2, rot_y=rot)
        # Folded raw linen napkin neatly layered alongside placemat (0.14 x 0.24 x 0.012 m)
        nx = px + (0.11 if rot == 0.0 else -0.11)
        m_linen.add_box(nx, 0.771, pz, 0.135, 0.012, 0.245, uv_scale=4.0, rot_y=rot + 0.04)

    # 4 Modernist Brazilian Freijó & Raw Linen Dining Chairs (neatly tucked, never obstructing hero camera!)
    def add_dining_chair(cx, cz, rot_y):
        # 4 tapered freijó legs (y = 0 .. 0.45)
        cy_r, sy_r = math.cos(rot_y), math.sin(rot_y)
        def loc(lx, ly, lz):
            return (cx + lx * cy_r + lz * sy_r, ly, cz - lx * sy_r + lz * cy_r)
        for lx in (-0.21, 0.21):
            for lz in (-0.20, 0.20):
                wx, _, wz = loc(lx, 0.0, lz)
                m_freijo.add_cylinder((wx, wz), 0.0, 0.44, 0.017, 0.020, segs=10)
        # Seat frame & upholstered raw linen seat cushion
        m_freijo.add_box(cx, 0.44, cz, 0.47, 0.04, 0.45, uv_scale=1.2, rot_y=rot_y)
        m_linen.add_box(cx, 0.48, cz, 0.45, 0.052, 0.43, uv_scale=3.0, rot_y=rot_y)
        # Backrest uprights & curved architectural timber backrest rail (at local -Z)
        for lx in (-0.21, 0.21):
            wx, _, wz = loc(lx, 0.0, -0.21)
            m_freijo.add_cylinder((wx, wz), 0.44, 0.79, 0.018, 0.016, segs=10)
        bx, _, bz = loc(0.0, 0.74, -0.21)
        m_freijo.add_box(bx, 0.74, bz, 0.48, 0.11, 0.036, uv_scale=1.2, rot_y=rot_y)

    add_dining_chair(TX - 0.84, TZ - 0.76, 0.06)
    add_dining_chair(TX + 0.84, TZ - 0.76, -0.08)
    add_dining_chair(TX - 0.84, TZ + 0.76, math.pi - 0.07)
    add_dining_chair(TX + 0.84, TZ + 0.76, math.pi + 0.05)

    # =========================================================================
    # ACT 3: ARCHITECTURAL LOUNGE & APARADOR · TRAVESSA ZAFIRA (z = -12 .. -19)
    # =========================================================================
    # Right Feature Sandstone Wall (x = +5.25, z = -12.0 .. -19.2) with rhythmic architectural flutes!
    m_sandstone.add_box(5.40, CEIL_Y * 0.5, -15.6, 0.30, CEIL_Y, 7.60, uv_scale=0.35)
    for k in range(28):
        zf = -12.15 - k * 0.25
        m_sandstone.add_box(5.22, CEIL_Y * 0.5, zf, 0.055, CEIL_Y - 0.16, 0.18, uv_scale=0.55)
    # Connecting step wall from Dining Right Wall (x=4.6) to Lounge Sandstone Wall (x=5.25) at z=-12.0
    m_plaster.add_box(4.92, CEIL_Y * 0.5, -12.0, 0.72, CEIL_Y, 0.28, uv_scale=0.35)

    # 2 Brushed-Bronze Architectural Wall Sconces flanking the sideboard (z = -14.25 and z = -16.55)
    for sz_p in (-14.25, -16.55):
        m_bronze.add_box(5.16, 1.72, sz_p, 0.06, 0.44, 0.10, uv_scale=1.0)
        m_bronze.add_cylinder((5.11, sz_p), 1.50, 1.94, 0.042, 0.042, segs=16)
        m_sconce_glow.add_cylinder((5.11, sz_p), 1.48, 1.51, 0.036, 0.036, segs=14)
        m_sconce_glow.add_cylinder((5.11, sz_p), 1.93, 1.96, 0.036, 0.036, segs=14)

    # SCULPTURAL APARADOR / SIDEBOARD at (4.55, 0.0, -15.40) — EXACT TOP SURFACE y = 0.840 m!
    SX, SZ = 4.55, -15.40
    # Recessed dark bronze architectural plinth base (y = 0.000 .. 0.14)
    m_bronze.add_box(SX, 0.07, SZ, 0.44, 0.14, 1.98, uv_scale=0.8)
    # Freijó cabinet carcass (y = 0.14 .. 0.795)
    m_freijo.add_box(SX, 0.4675, SZ, 0.52, 0.655, 2.16, uv_scale=0.7)
    # Fluted vertical freijó wood ribs across front (-X) cabinet face!
    for k in range(34):
        zr = SZ - 1.04 + k * (2.08 / 33.0)
        m_freijo.add_box(SX - 0.27, 0.4675, zr, 0.025, 0.62, 0.036, uv_scale=1.0)
    # Honed brushed cream marble top slab (2.22 m long along Z, 0.58 m deep along X, y = 0.795 .. 0.840 EXACT!)
    m_marble.add_box(SX, 0.8175, SZ, 0.58, 0.045, 2.22, uv_scale=0.75)

    # Subtle architectural stoneware sculpture on FAR end of sideboard (z = -16.18, ZERO stemware, ZERO clutter near Zafira!)
    vase_prof = [
        (0.058, 0.840), (0.072, 0.875), (0.095, 0.945),
        (0.088, 1.035), (0.052, 1.105), (0.038, 1.145),
        (0.043, 1.168), (0.032, 1.168), (0.028, 1.110),
    ]
    m_ceramic.add_lathe_vase(SX + 0.03, SZ - 0.78, vase_prof, segs=28)
    # Two minimalist linen-bound art books resting horizontally at opposite far edge (z = -14.52)
    m_linen.add_box(SX + 0.02, 0.855, SZ + 0.82, 0.24, 0.030, 0.30, uv_scale=2.0, rot_y=0.06)
    m_sandstone.add_box(SX + 0.03, 0.880, SZ + 0.83, 0.21, 0.022, 0.26, uv_scale=2.0, rot_y=-0.04)

    # Modernist Brazilian Lounge Armchair (x = 1.65, z = -16.15, facing sideboard & garden)
    LX, LZ, LROT = 1.65, -16.15, 0.85
    m_freijo.add_box(LX, 0.22, LZ, 0.78, 0.06, 0.76, uv_scale=1.0, rot_y=LROT)
    for dx in (-0.34, 0.34):
        for dz in (-0.33, 0.33):
            wx = LX + dx * math.cos(LROT) + dz * math.sin(LROT)
            wz = LZ - dx * math.sin(LROT) + dz * math.cos(LROT)
            m_freijo.add_cylinder((wx, wz), 0.0, 0.24, 0.024, 0.026, segs=10)
    m_linen.add_box(LX, 0.34, LZ, 0.74, 0.18, 0.72, uv_scale=2.5, rot_y=LROT)
    bx_l = LX - 0.28 * math.sin(LROT)
    bz_l = LZ - 0.28 * math.cos(LROT)
    m_linen.add_box(bx_l, 0.58, bz_l, 0.74, 0.34, 0.16, uv_scale=2.5, rot_y=LROT)

    # Indoor 3D Sculptural Tropical Planter in Lounge Corner (x = 3.85, z = -17.65)
    m_travertine.add_cylinder((3.85, -17.65), 0.0, 0.56, 0.22, 0.27, segs=24)
    add_tropical_plant(m_foliage, m_stems, 3.85, 0.52, -17.65, scale=1.18, seed=77, dense=12)

    # =========================================================================
    # ACT 5: MANIFESTO MINERAL ALCOVE (z = -18.5 .. -23.5)
    # =========================================================================
    # Left architectural wall continuing cleanly past lounge into serene Manifesto alcove
    m_plaster.add_box(-1.65, CEIL_Y * 0.5, -17.8, 0.30, CEIL_Y, 10.2, uv_scale=0.35)
    # Right wall wrapping softly into back gallery wall
    m_plaster.add_box(5.40, CEIL_Y * 0.5, -21.2, 0.30, CEIL_Y, 4.4, uv_scale=0.35)
    # Monumental serene mineral rear gallery wall at z = -23.2 with warm recessed vertical light niche
    m_plaster.add_box(1.85, CEIL_Y * 0.5, -23.2, 7.6, CEIL_Y, 0.34, uv_scale=0.32)
    m_sandstone.add_box(1.85, 1.85, -22.96, 3.8, 2.8, 0.12, uv_scale=0.4)
    # Subtle rear botanical framing planter
    m_travertine.add_box(-0.75, 0.26, -21.8, 0.75, 0.52, 0.75, uv_scale=0.9)
    add_tropical_plant(m_foliage, m_stems, -0.75, 0.48, -21.8, scale=1.1, seed=91, dense=11)

    all_builders = [
        m_floor, m_plaster, m_sandstone, m_cobogo, m_freijo,
        m_travertine, m_marble, m_bronze, m_linen, m_fiber,
        m_ceramic, m_foliage, m_stems, m_window_glass, m_sconce_glow,
        m_door_left, m_door_left_glass, m_door_left_pull,
        m_door_right, m_door_right_glass, m_door_right_pull,
        m_gal_01, m_gal_02, m_gal_03, m_gal_04,
    ]
    export_showroom_glb(os.path.join(MODEL_DIR, 'vitazza-showroom.glb'), all_builders)


def export_showroom_glb(filepath, builders):
    # Map material keys to glTF material entries (runtime EnvironmentLoader attaches high-res PBR textures!)
    mat_defs = [
        ('floor', [0.85, 0.82, 0.76, 1.0], 0.0, 0.62),
        ('plaster', [0.91, 0.89, 0.85, 1.0], 0.0, 0.86),
        ('sandstone', [0.83, 0.76, 0.67, 1.0], 0.0, 0.84),
        ('freijo', [0.58, 0.41, 0.26, 1.0], 0.0, 0.52),
        ('travertine', [0.86, 0.82, 0.75, 1.0], 0.0, 0.68),
        ('marble', [0.87, 0.85, 0.81, 1.0], 0.0, 0.46),
        ('bronze', [0.35, 0.27, 0.20, 1.0], 0.82, 0.34),
        ('linen', [0.88, 0.85, 0.79, 1.0], 0.0, 0.90),
        ('fiber', [0.74, 0.65, 0.51, 1.0], 0.0, 0.92),
        ('ceramic', [0.79, 0.75, 0.69, 1.0], 0.0, 0.72),
        ('foliage', [0.21, 0.34, 0.20, 1.0], 0.0, 0.48),
        ('stems', [0.26, 0.32, 0.19, 1.0], 0.0, 0.68),
        ('arch_glass', [0.88, 0.94, 0.92, 0.16], 0.0, 0.06),
        ('door_glass', [0.84, 0.92, 0.90, 0.28], 0.0, 0.08),
        ('sconce_glow', [1.0, 0.89, 0.70, 1.0], 0.0, 0.2),
        ('gallery_01', [1.0, 0.99, 0.99, 1.0], 0.0, 0.35),
        ('gallery_02', [0.99, 1.0, 0.99, 1.0], 0.0, 0.35),
        ('gallery_03', [0.99, 0.99, 1.0, 1.0], 0.0, 0.35),
        ('gallery_04', [1.0, 1.0, 0.98, 1.0], 0.0, 0.35),
    ]
    mat_index = {k: idx for idx, (k, _, _, _) in enumerate(mat_defs)}
    materials = []
    for k, col, met, rgh in mat_defs:
        m = {
            'name': f'MAT_{k}',
            'pbrMetallicRoughness': {
                'baseColorFactor': col,
                'metallicFactor': met,
                'roughnessFactor': rgh,
            },
        }
        if k in ('arch_glass', 'door_glass'):
            m['alphaMode'] = 'BLEND'
        if k == 'sconce_glow':
            m['emissiveFactor'] = [1.0, 0.84, 0.56]
        materials.append(m)

    bin_chunks = []
    buffer_views = []
    accessors = []
    gltf_meshes = []
    nodes = []
    byte_offset = 0

    def push_buf(arr, target=None):
        nonlocal byte_offset
        raw = arr.tobytes()
        pad = (4 - (len(raw) % 4)) % 4
        if pad:
            raw += b'\x00' * pad
        bv = {'buffer': 0, 'byteOffset': byte_offset, 'byteLength': len(arr.tobytes())}
        if target is not None:
            bv['target'] = target
        idx = len(buffer_views)
        buffer_views.append(bv)
        bin_chunks.append(raw)
        byte_offset += len(raw)
        return idx

    # Group movable door parts under DOOR_Left and DOOR_Right parent nodes!
    door_left_children = []
    door_right_children = []
    root_nodes = []

    for b in builders:
        d = b.to_dict()
        if len(d['positions']) == 0:
            continue
        pos = np.ascontiguousarray(d['positions'], dtype=np.float32)
        nrm = np.ascontiguousarray(d['normals'], dtype=np.float32)
        uv0 = np.ascontiguousarray(d['uv0'], dtype=np.float32)
        uv1 = np.ascontiguousarray(d['uv1'], dtype=np.float32)
        idx = np.ascontiguousarray(d['indices'], dtype=np.uint32)

        bv_p = push_buf(pos, 34962)
        bv_n = push_buf(nrm, 34962)
        bv_u0 = push_buf(uv0, 34962)
        bv_u1 = push_buf(uv1, 34962)
        bv_i = push_buf(idx, 34963)

        acc_p = len(accessors)
        accessors.append({
            'bufferView': bv_p, 'componentType': 5126, 'count': len(pos), 'type': 'VEC3',
            'min': pos.min(axis=0).astype(float).tolist(), 'max': pos.max(axis=0).astype(float).tolist(),
        })
        acc_n = len(accessors)
        accessors.append({'bufferView': bv_n, 'componentType': 5126, 'count': len(nrm), 'type': 'VEC3'})
        acc_u0 = len(accessors)
        accessors.append({'bufferView': bv_u0, 'componentType': 5126, 'count': len(uv0), 'type': 'VEC2'})
        acc_u1 = len(accessors)
        accessors.append({'bufferView': bv_u1, 'componentType': 5126, 'count': len(uv1), 'type': 'VEC2'})
        acc_i = len(accessors)
        accessors.append({'bufferView': bv_i, 'componentType': 5125, 'count': len(idx), 'type': 'SCALAR'})

        mesh_i = len(gltf_meshes)
        gltf_meshes.append({
            'name': d['name'],
            'primitives': [{
                'attributes': {
                    'POSITION': acc_p,
                    'NORMAL': acc_n,
                    'TEXCOORD_0': acc_u0,
                    'TEXCOORD_1': acc_u1,
                },
                'indices': acc_i,
                'material': mat_index[d['material']],
            }],
        })

        node_i = len(nodes)
        nodes.append({'name': d['name'] + ('_Frame' if d['name'] in ('DOOR_Left', 'DOOR_Right') else ''), 'mesh': mesh_i})
        if d['name'].startswith('DOOR_Left'):
            door_left_children.append(node_i)
        elif d['name'].startswith('DOOR_Right'):
            door_right_children.append(node_i)
        else:
            root_nodes.append(node_i)

    # Create exact DOOR_Left and DOOR_Right parent transform nodes
    dl_idx = len(nodes)
    nodes.append({'name': 'DOOR_Left', 'children': door_left_children})
    root_nodes.append(dl_idx)

    dr_idx = len(nodes)
    nodes.append({'name': 'DOOR_Right', 'children': door_right_children})
    root_nodes.append(dr_idx)

    bin_data = b''.join(bin_chunks)
    gltf = {
        'asset': {'version': '2.0', 'generator': 'Vitazza ABUP 2027 Showroom Architect'},
        'scene': 0,
        'scenes': [{'nodes': root_nodes}],
        'nodes': nodes,
        'meshes': gltf_meshes,
        'materials': materials,
        'buffers': [{'byteLength': len(bin_data)}],
        'bufferViews': buffer_views,
        'accessors': accessors,
    }
    jb = json.dumps(gltf, separators=(',', ':')).encode('utf-8')
    jb += b' ' * ((4 - (len(jb) % 4)) % 4)
    total = 12 + 8 + len(jb) + 8 + len(bin_data)
    with open(filepath, 'wb') as f:
        f.write(struct.pack('<III', 0x46546C67, 2, total))
        f.write(struct.pack('<II', len(jb), 0x4E4F534A))
        f.write(jb)
        f.write(struct.pack('<II', len(bin_data), 0x004E4942))
        f.write(bin_data)

    total_tris = sum(len(b.idx) // 3 for b in builders)
    print(f'[SHOWROOM] Wrote {filepath} ({os.path.getsize(filepath)/1024:.1f} KB, {total_tris} tris)')


if __name__ == '__main__':
    build_showroom_glb()
    print('[DONE] Showroom GLB and architectural textures complete.')
