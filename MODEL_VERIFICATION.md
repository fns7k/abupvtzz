# MODEL VERIFICATION — VITAZZA (ABUP 2027)

Auditoria dimensional, geométrica e óptica comparando o arquivo CAD de fábrica (`Folhas.DXF`), as 6 fotografias reais fornecidas das duas peças-estrela e os modelos 3D finais (`.glb` Draco).

---

## 1. Análise do CAD `Folhas.DXF` vs. Fotos Reais (Regra de Ouro)

Arquivo CAD inspecionado: `C:\Users\vendas03\Downloads\Folhas.DXF` (AutoCAD `AC1015`, 21,05 MB, 20.538 `SPLINE`, 1.936 `LWPOLYLINE`, 1.500 `ARC`, 92 `LINE`, plano 2D `Z = 0`).

### Descobertas Medidas Diretamente no DXF
1. **Diâmetro do Desenho Planificado (`495,32 mm`):**
   - Extensão medida: `X ∈ [-247,64 mm, +247,64 mm]`, `Y ∈ [-247,64 mm, +247,64 mm]`.
   - **Explicação física / geométrica:** O DXF representa a **planificação 2D da gravação CNC do molde** antes da curvatura tridimensional da tigela. Quando curvado em perfil de lótus com base plana (`r ≈ 36 mm`) subindo até `95 mm` de altura e `Ø 390 mm` de abertura final, o comprimento de arco do centro à borda resulta em `~247 mm` (`Ø 494 mm` planificado) — correspondência exata!
2. **Contagem e Simetria Radial (`12 + 12 = 24` Pétalas):**
   - Picos radiais medidos a cada `30°` (`0°, 30°, 60°, ..., 330°` → **12 folhas principais**) e elementos intercalados a cada `15°` (`15°, 45°, 75°, ..., 345°` → **12 pétalas secundárias**), totalizando **24 elementos radiais**.
   - **Conflito resolvido (Regra 1):** Descartada integralmente qualquer especificação antiga de "18 pétalas". O modelo final segue estritamente o padrão real `12 + 12 = 24`.
3. **Resolução de Divergência CAD Planificado × Peça Pronta (Fotos Reais 1, 5 e 6):**
   - **Motivo botânico das 12 folhas largas:** As 1.649 curvas vetoriais de nervura em espinha de peixe/samambaia do setor `0°` (`r = 33,0 mm .. 208,0 mm` no DXF) correspondem 1:1 às gravações das fotos reais e foram extraídas diretamente do `Folhas.DXF` para gerar os mapas `folhas_normal.png`, `folhas_roughness.png` e `folhas_thickness.png` (2048×2048).
   - **Recorte externo e pétalas intercaladas:** Nas fotos reais do produto pronto (especialmente a vista de topo e o perfil lateral), as **12 pétalas intercaladas menores são completamente lisas, brilhantes, estreitas e arredondadas**, separadas das 12 folhas maiores por **fendas radiais pronunciadas (`R_cleft ≈ 132 mm`, `R_narrow ≈ 174 mm`, `R_wide ≈ 195 mm`)**, enquanto o DXF de chapa bruta apresenta recorte mais raso e raminhos suaves nos setores alternados. Seguindo a Regra de Ouro (fotos reais do produto acabado + vetores botânicos do DXF), a silhueta 3D recortada e a lisura polida das 12 pétalas intercaladas seguem fielmente as fotografias reais da peça física!
4. **Medalhão Central e Coroa Acetinada:**
   - Raios internos medidos no DXF: disco central liso `r ≈ 15,5 mm` (`Ø 31 mm`) + anel/coroa externa `r ≈ 30–32,5 mm` (`Ø 62–65 mm`).
   - Correspondência 1:1 com a foto de topo: medalhão central rebaixado liso envolvido pela coroa fosca onde convergem as raízes das 24 pétalas.

---

## 2. Verificação Dimensional & Geométrica dos Modelos Finais

### Peça 1 — `HERO_CentroMesa_Folhas` (`public/models/hero_folhas.glb`)
| Parâmetro | Referência Real (Fotos + DXF) | Modelo 3D Final (`.glb`) | Status |
| :--- | :--- | :--- | :--- |
| **Diâmetro Externo** | ~39,0 cm | `39,75 cm` (inclui borda arredondada polida a fogo) | Validado |
| **Altura Total** | 9,5 cm | `9,50 cm` (base exata em `y = 0.000 m`) | Validado |
| **Contagem de Pétalas** | 12 folhas largas + 12 pétalas lisas (24 total) | 12 + 12 = 24 pétalas radiais com fendas profundas | Validado |
| **Relevo das Nervuras** | Samambaia / espinha de peixe no verso + fundo stippled fosco | Extraído de 1.649 vetores reais do `Folhas.DXF` + relevo físico 3D no verso + normalMap 2048px | Validado |
| **Medalhão Central** | Disco liso plano `Ø 3,1 cm` + coroa acetinada `Ø 6,2 cm` | Base central 100% plana (`y_top = 7,2 mm` uniforme, zero bico/cone central) + `roughnessMap` diferenciado (`0.035` vs `0.31`) | Validado |
| **Malha / Peso Draco** | < 4 MB | 17.522 vértices / 35.040 triângulos · **`0,09 MB` (87,3 KB)** | Validado |
| **Peça Limpa e Vazia** | Obrigatório | 100% limpa e vazia (sem frutas/objetos) | Validado |

### Peça 2 — `HERO_Travessa_Zafira` (`public/models/hero_zafira.glb`)
| Parâmetro | Referência Real (Fotos 2, 3 e 4) | Modelo 3D Final (`.glb`) | Status |
| :--- | :--- | :--- | :--- |
| **Dimensões (C × L × A)** | 32,0 × 17,0 × 10,0 cm | `32,36 × 17,36 × 9,86 cm` (inclui borda arredondada; base exata `y = 0.000 m`) | Validado |
| **Bandeja Superior** | Retangular, paredes inclinadas ~42°, cantos suavemente arredondados, topo liso | Malha 132×74 de parede dupla com friso liso entre fundo e abas inclinadas | Validado |
| **Malha de Losangos** | Pirâmides quadradas a 45° no verso do fundo (~26×12) + 2 fileiras nas abas inclinadas | Esculpida fisicamente em 3D no verso (`2,1 mm`) + `normalMap` / `thicknessMap` 2048×1024 | Validado |
| **Junção Central** | Anel/poço circular concêntrico espesso verde-esmeralda escuro visto de cima | Cavidade oca interna no pedestal + anel espesso em `thicknessMap` (`#2A5B4E` Beer-Lambert) | Validado |
| **Pedestal / Pé** | Campânula cônica acinturada (`Ø ~12,3 cm`) com caneluras verticais contínuas | 52 caneluras verticais esculpidas diretamente na malha 3D (`312` divisões radiais) + borda inferior facetada | Validado |
| **Imperfeições Naturais** | Micro-bolhas esparsas e leve ondulação de prensagem | Ruído procedural orgânico de baixa frequência + micro-bolhas 3D esparsas visíveis em macro | Validado |
| **Malha / Peso Draco** | < 4 MB | 18.590 vértices / 37.172 triângulos · **`0,08 MB` (79,4 KB)** | Validado |
| **Peça Limpa e Vazia** | Obrigatório | 100% limpa e vazia (sem doces/objetos) | Validado |

---

## 3. Verificação Óptica da Tonalidade `Natural` (Vidro 100% Reciclado)

- **Paredes finas:** `#EBF4F0` (translúcido mineral frio com leve traço verde-água).
- **Espessura média:** `#9DC9BD` (verde-água soda-cal reciclado natural).
- **Bordas, pontas, quinas e anel/coluna do pedestal:** `#3F7366` → `#234E43` (verde-água/esmeralda frio por absorção física Beer-Lambert dependente da espessura e do ângulo de incidência).
- **Reflexos:** Capturados via `CubeCamera` → `PMREMGenerator` diretamente nas posições reais de cada peça dentro do showroom 3D (forro ripado de freijó, cobogós iluminados, arenito e folhagem tropical 3D).
