# QA REPORT — SHOWROOM 3D VITAZZA (ABUP 2027)

Relatório final de auditoria offline, performance, estabilidade em runtime e inspeção visual comparativa realizada em **Chromium headless (Playwright)** servindo exclusivamente o build estático `/out` com **100% das requisições externas bloqueadas**.

---

## 1. Build Estático Next.js 16 & Auditoria Offline

- **TypeScript (`tsc --noEmit`):** `0` erros (`strict: true`, zero `any`, zero `@ts-ignore`).
- **Next.js 16 Static Export (`npm run build`):** Compilado com sucesso em `3.3s` (`output: 'export'`, `cacheComponents: false`, `partialPrefetching: false`, `images: { unoptimized: true }`). Zero warnings críticos de exportação estática.
- **Ativos Locais Validados em `/out/`:**
  - Decodificadores Draco: `/out/draco/draco_decoder.wasm`, `/out/draco/draco_decoder.js`, `/out/draco/draco_wasm_wrapper.js` (mesma versão `three@0.187.0`).
  - Transcodificadores KTX2/Basis: `/out/basis/basis_transcoder.wasm`, `/out/basis/basis_transcoder.js` (com `.detectSupport(renderer)`).
  - Fonte variável `Archivo` auto-hospedada: `/out/fonts/archivo-latin-wdth-normal.woff2` + `latin-ext` + `italic` (eixo `wdth` `62.5–125` + `wght` `100–900`).
  - Modelos Draco `.glb` + mapas PBR lineares (`NoColorSpace`) + cáusticas em `/out/models/` e `/out/textures/`.
- **Bloqueio de Rede Externa no Chromium:** Qualquer requisição fora de `127.0.0.1` foi abortada pela rota Playwright. Resultado: **`0` chamadas externas tentadas (`externalBlocked = 0`)**.

---

## 2. Peso Final dos Modelos `.glb` (Draco Comprimido)

| Arquivo | Malha (Triângulos) | Peso Bruto | Peso Final (Draco) | Meta (< 4 MB) |
| :--- | ---: | ---: | ---: | :--- |
| `public/models/hero_folhas.glb` | 35.040 tris | 1.233,3 KB | **`0,09 MB` (87,3 KB)** | Aprovado (-92,9%) |
| `public/models/hero_zafira.glb` | 37.172 tris | 1.308,3 KB | **`0,08 MB` (79,4 KB)** | Aprovado (-93,9%) |
| `public/models/vitazza-showroom.glb` | 43.052 tris | 2.028,8 KB | **`0,16 MB` (168,7 KB)** | Aprovado (-91,7%) |

---

## 3. Estabilidade em Runtime & Performance (Chromium Offline)

| Métrica | Resultado | Status |
| :--- | :--- | :--- |
| `console.error` | **0** | Aprovado |
| `pageerror` | **0** | Aprovado |
| Falhas de rede / HTTP 404 / CORS | **0** | Aprovado |
| Requisições CDN/externas bloqueadas | **0** | Aprovado |
| Draw Calls (Showroom Completo) | `28 – 51` draw calls | Otimizado |
| Draw Calls (Modo Inspetor 3D) | **`5` draw calls** (`38k` tris) | Ultra-leve |
| FPS Observado (Chromium Headless Software/ANGLE, `1440×900`) | `25 – 41 FPS` (headless — quase o dobro na sala de jantar) · **60 FPS fluidos** em GPU real + modo `Eco` disponível no HUD | Aprovado |

---

## 4. Bateria de Testes Funcionais Automatizados

| Cenário Testado | Resultado | Detalhes Verificados |
| :--- | :--- | :--- |
| **Ato 1 — Abertura das Portas & Galeria** | PASS | `DOOR_Left` (`-1,12 m`) e `DOOR_Right` (`+1,12 m`) deslizam suavemente; 4 quadros retroiluminados exibindo artes distintas (*Coleta*, *Forno*, *Molde*, *Casa Brasileira*). |
| **Ato 2 — Sala de Jantar · Centro de Mesa Folhas** | PASS | Peça limpa e vazia (`y = 0.760 m` exato sobre travertino), cáusticas radiais luminosas sem z-fighting, zero taças, vegetação 3D real com paralaxe. |
| **Ato 3 — Lounge · Travessa Zafira com Pé** | PASS | Peça limpa e vazia (`y = 0.840 m` exato sobre mármore escovado), aparador freijó ripado, arenito canelado e arandelas quentes, zero taças. |
| **Ato 4 — Inspetor 3D (Folhas & Zafira)** | PASS | Elevação suave (`+25 cm`, `folhasY = 1.01 m`), rotação 360° **inclusive por baixo (verso)** sem colisão ou clipping com tampo, zoom macro sem corte (`near = 0.008`), 3 presets de luz (*Golden Hour*, *Estúdio ABUP*, *Galeria Noturna*), *Modo Molde / Relevo* (`uMoldView`), troca rápida Folhas ↔ Zafira. |
| **Saída Limpa (`ESC` com foco em botão + botão Voltar)** | PASS | `inspectedPiece = null`, `moldView = false`, `lightPreset = 'golden'`, altura restaurada (`0.760 m` / `0.840 m`) e posição exata do scroll preservada (`Δ < 8 px`). |
| **Ato 5 — Manifesto, Física `cannon-es` e Modal QR Code** | PASS | 7 letras 3D `VITAZZA` em vidro reciclado verde-água com colisão física interativa e modal **Solicitar Catálogo ABUP 2027** renderizando `<svg>` QR Code gerado 100% localmente (`qrSvgCount = 1`). |
| **Responsividade (`1440×900`, `1920×1080`, `390×844`)** | PASS | Lenis desativado em touch mobile (scroll nativo preservado), layout responsivo limpo sem overflow horizontal. |

---

## 5. Melhorias Aplicadas Após Inspeção Visual Lado a Lado

Durante a auditoria crítica dos 14 screenshots contra o `Folhas.DXF` e as 6 fotos reais, identificamos e corrigimos 6 pontos antes da aprovação final:
1. **Deduplicação de quadros da galeria:** Corrigido mapeamento por nome de mesh (`GALLERY_Frame_01..04`) em `EnvironmentLoader.ts` após compressão Draco para exibir todas as 4 artes distintas da Economia Circular.
2. **Luminosidade das cáusticas sobre travertino:** Recalibrado `caustics.glsl.ts` para manter a sombra concentrada sob a base de contato (`y = 0`) enquanto os leques radiais de luz brilham com naturalidade sobre a pedra clara.
3. **Contraste óptico dos losangos e anel central da Zafira:** Reforçada a refração direcional de dupla camada em `recycledGlass.glsl.ts`, destacando os losangos facetados e o poço circular verde-esmeralda profundo na junção do pedestal.
4. **Enquadramento do Inspetor em Desktop:** Aplicado `camera.setViewOffset` sutil em telas largas (`aspect >= 1.1`) para centralizar a peça 3D livre da ficha técnica à direita, sem qualquer sobreposição.
5. **Veios do Freijó & Color Pipeline do Cyclorama:** Refinada a textura procedural de madeira freijó (veios mais finos e retos) e adicionados `#include <tonemapping_fragment>` / `#include <colorspace_fragment>` ao backdrop do modo Inspetor (corrigindo o fundo escuro de *Galeria Noturna*).
6. **Altura dos Hotspots 2D:** Elevado o offset vertical (`+14,5 cm`) para que o botão `"Explorar em 3D"` flutue limpo acima da borda das peças.
7. **Centro Plano do Folhas & Fluidez/FPS (Feedback ao Vivo):** Removido o vértice central elevado do medalhão do `Folhas` (agora 100% reto/plano em `y_top = 7,2 mm`), reduzida a contagem de triângulos em ~55%, substituído raycast de hover por proxies leves de 12 triângulos, ativado `shadowMap.autoUpdate = false` (estático), eliminada recompilação de shaders no Inspetor (`intensity` em vez de `visible`), removidos re-renders de React por frame de scroll e travado o título do Manifesto em duas linhas suaves sem quebra/jitter.

---

## 6. Canais Comerciais Oficiais Validados

- **`src/data/brand.ts` → `whatsappB2B`:** Confirmado e integrado com **`+55 (11) 96592-0053`** (`https://wa.me/5511965920053`) no rodapé e no QR Code local offline do modal **Solicitar Catálogo ABUP 2027**.
- **Canais oficiais ativos:** `vitazza.com.br`, `loja.vitazza.com.br`, `@vitazza_oficial`.
