# BLENDER EXPORT GUIDE — VITAZZA SHOWROOM 3D (ABUP 2027)

Guia técnico de referência para artistas 3D / CAD da **Vitazza** manterem ou atualizarem as malhas do showroom (`vitazza-showroom.glb`) e das peças-estrela (`hero_folhas.glb`, `hero_zafira.glb`) mantendo 100% de compatibilidade com os shaders GLSL, câmera e decodificadores offline do projeto.

---

## 1. Escala, Eixos e Pivôs Obrigatórios

- **Sistema de Unidades:** Métrico (`1 unidade = 1 metro`, `Unit Scale = 1.0`).
- **Orientação:** Padrão glTF 2.0 (`+Y Up`, `-Z Forward`, `+X Right`).
- **Apply Transforms:** Sempre aplicar `Ctrl+A → All Transforms` (Scale `1, 1, 1`, Rotation `0, 0, 0`) antes da exportação.
- **Pivô das Peças-Estrela:** Centralizado em **X = 0, Z = 0** e apoiado exatamente na **base inferior em `Y = 0.000`** para assentamento perfeito sobre tampos sem flutuar nem afundar.
- **Peças Limpas e Vazias:** Nunca incluir frutas, bolos, doces, flores, velas ou quaisquer acessórios dentro ou sobre as peças de vidro.
- **Proibição Absoluta de Taças:** Nunca adicionar taças de vinho, champanhe ou qualquer copo com haste no showroom.

---

## 2. Nomes Exatos dos Meshes e Nós (`Mesh IDs`)

### Peças-Estrela
| Arquivo | Mesh ID Obrigatório | Posição no Showroom (m) | Tampo (`surfaceY`) |
| :--- | :--- | :--- | :--- |
| `public/models/hero_folhas.glb` | `HERO_CentroMesa_Folhas` | `(0.00, 0.760, -8.60)` | `0.760 m` (Mesa Travertino) |
| `public/models/hero_zafira.glb` | `HERO_Travessa_Zafira` | `(4.55, 0.840, -15.40)` | `0.840 m` (Aparador Mármore) |

### Showroom (`public/models/vitazza-showroom.glb`)
| Nó / Mesh ID | Função no Runtime (`SceneManager.ts` / `EnvironmentLoader.ts`) |
| :--- | :--- |
| `DOOR_Left` | Folha deslizante esquerda do portal (`position.x` animado de `0.00 → -1.12 m`) |
| `DOOR_Right` | Folha deslizante direita do portal (`position.x` animado de `0.00 → +1.12 m`) |
| `ARCH_Floor_Limestone` | Piso em pedra calcária com canal `UV2` ligado ao lightmap assado |
| `ARCH_Walls_Plaster`, `ARCH_Walls_Sandstone`, `ARCH_Cobogo_Screen` | Paredes minerais, arenito canelado e cobogós 3D reais |
| `ARCH_Timber_Freijo` | Forro ripado, pórtico, cadeiras e corpo ripado do aparador |
| `ARCH_DiningTable_Travertine`, `ARCH_Sideboard_Marble` | Tampos exatos em `y = 0.760 m` e `y = 0.840 m` |
| `ARCH_Tropical_Foliage`, `ARCH_Tropical_Stems` | Vegetação tropical brasileira 3D real (proibido billboards 2D) |
| `GALLERY_Frame_01` .. `GALLERY_Frame_04` | 4 quadros retroiluminados da galeria Economia Circular |

---

## 3. Canais UV e Atributo de Superfície (`COLOR_0` → `aSurfaceAttr`)

### Showroom (`vitazza-showroom.glb`)
- **`UV1` (`TEXCOORD_0`):** Mapeamento métrico contínuo para mapas PBR tileáveis (`albedo`, `normal`, `roughness`).
- **`UV2` (`TEXCOORD_1`):** Projeção não-sobreposta no espaço do showroom (`x ∈ [-6, +7]`, `z ∈ [-24, +6]`) para o lightmap/AO assado em Cycles (`public/textures/arch_floor_lightmap.png`).

### Peças de Vidro (`hero_folhas.glb` e `hero_zafira.glb`)
- **`UV1` (`TEXCOORD_0`):** Projeção planar ortogonal alinhada entre face superior e face inferior (`[0..1, 0..1]`), garantindo correspondência pixel-a-pixel na refração de dupla camada do shader GLSL (`recycledGlass.glsl.ts`).
- **Vertex Color (`COLOR_0` — renomeado em runtime para `aSurfaceAttr`):**
  - **Canal R (`surfaceType`):** `0.0` = face superior lisa polida; `0.5` = borda arredondada polida a fogo; `1.0` = face inferior com relevo gravado do molde.
  - **Canal G (`rimEdge`):** `0.0` → `1.0` próximo às bordas externas e junções espessas (amplifica absorção Beer-Lambert verde-água).
  - **Canal B (`specialMask`):** Em `Folhas`, marca as 12 pétalas estreitas lisas intercaladas; em `Zafira`, `1.0` identifica as 52 caneluras verticais do pedestal campânula (usando normais geométricas puras).

---

## 4. Baking High-Poly → Low-Poly (Mapas Lineares `NoColorSpace`)

Todos os mapas ópticos das peças devem ser exportados em espaço linear (**Non-Color / `THREE.NoColorSpace`**):

1. **`normalMap` (`folhas_normal.png`, `zafira_normal.png` — 2048px):** Tangent-space OpenGL (`+Y Up`), assado a partir do relevo do verso (nervuras de samambaia do `Folhas.DXF` + stippling fosco; grade de losangos/pirâmides da Zafira).
2. **`roughnessMap` (`folhas_roughness.png`, `zafira_roughness.png` — 2048px RGB packed):**
   - `R`: Rugosidade física da face inferior (`0.26–0.32` nas folhas foscas / coroa central da Folhas; `0.04` nas pétalas lisas; `0.05–0.14` nas facetas da Zafira).
   - `G`: Rugosidade da face superior polida (`0.022–0.04`).
   - `B`: Máscara de contraste do relevo/fosco refratado através da espessura do vidro.
3. **`thicknessMap` (`folhas_thickness.png`, `zafira_thickness.png` — 2048px L):** Espessura óptica normalizada (`0.0` fino → `1.0` borda espessa / anel central da junção do pedestal) usando Ambient Occlusion invertido (*Inside* / Ray Distance `0.016 m`) no Cycles.
4. **`aoMap` (`folhas_ao.png`, `zafira_ao.png` — 2048px L):** Oclusão de cavidade nas fendas radiais e vales entre losangos.
5. **Cáusticas (`caustics_folhas.png`, `caustics_zafira.png` — 1024px RGB):**
   - `R`: Intensidade de cáustica solar focada (leques radiais na Folhas; 52 raios estriados do pedestal + trama da bandeja na Zafira).
   - `G`: Sombra suave refratada esverdeada.
   - `B`: Sombra de contato rente à base (`y = 0`).

---

## 5. Parâmetros de Exportação glTF 2.0 + Draco / KTX2

Ao exportar do Blender (`File → Export → glTF 2.0 (.glb)`):
- **Format:** `glTF Binary (.glb)`
- **Include:** Selected Objects, Custom Properties, Punctual Lights OFF.
- **Transform:** `+Y Up` marcado.
- **Geometry:** Apply Modifiers ON, UVs ON, Normals ON, Tangents OFF (calculados no shader), Vertex Colors ON (para `COLOR_0` das peças de vidro).
- **Compression (Draco):**
  - Quantization Position: **`14 bits`** (peças de vidro CAD) / **`13 bits`** (arquitetura showroom)
  - Quantization Normal: **`10 bits`**
  - Quantization Tex Coord: **`12 bits`**
  - Compression Level: `5–6` (Edgebreaker)
  - Meta de peso: **< 4 MB** por arquivo (arquivos atuais: `0.14 MB` a `0.17 MB`!).
- **Texturas Offline:** Manter mapas PBR locais em `public/textures/` ou comprimidos em `.ktx2` (UASTC para normal/thickness/roughness lineares; ETC1S para albedos sRGB) — o `KTX2Loader` já está configurado em `EnvironmentLoader.ts` apontando exclusivamente para `/basis/` com `.detectSupport(renderer)`.

Para regenerar automaticamente todos os `.glb` + mapas PBR + compressão Draco a partir do CAD local:
```bash
python scripts/build_hero_pieces.py
python scripts/build_showroom.py
node scripts/compress_draco.mjs
```
