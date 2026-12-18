# Galeria, sala de jantar e lounge

Os arquivos prontos ficam em `public/models/galeria.glb` e `public/models/sala.glb`. O código gera os ambientes em metros. O eixo Y do Blender corresponde a −Z na cena Three.js. As coordenadas dos quadros e dos tampos permanecem fixas para o alinhamento com as obras e o vidro em tempo real.

| Elemento | Posição no Three.js em metros | Medidas |
| --- | --- | --- |
| Quadros | X ±1,878 · Y 1,76 · Z −3 e −7 | 1,45 × 1,92 |
| Mesa oval | X 0 · Y 0,78 · Z −12 | 1,90 × 1,00 |
| Aparador | X 2,10 · Y 0,86 · Z −15,90 | 1,95 × 0,60 |

O Blender calcula luz e sombra em Cycles por projeção ortográfica e preserva a transformação AgX. Os mapas de cor cobrem as superfícies principais. As laterais, a vegetação próxima e detalhes do mobiliário recebem cor por vértice. As texturas do jardim usam um recorte UV de `blender/jardim.webp`. O GLB reúne as superfícies por material e incorpora os JPEGs. Mantenha `material.toneMapped = false` nos materiais de arquitetura com `KHR_materials_unlit` para preservar a cor original.

## Gerar novamente

Execute a partir da raiz do projeto com Blender 4.3.2, Cycles, Open Image Denoise e o exportador glTF habilitado.

```sh
blender -b -t 2 --factory-startup -P blender/gallery.py
blender -b -t 2 --factory-startup -P blender/room.py
```

Os comandos substituem os dois GLBs. Para prévias leves sem exportação, acrescente `-- --preview`. Os mapas de luz em `blender/cache` são reutilizados. Ao alterar a geometria ou a luz, use outro diretório para a variável de ambiente `VITAZZA_CACHE`. A opção `-- --assemble` remonta os GLBs usando os mapas existentes.

Em uma instalação Linux sem o Open Image Denoise integrado, instale `oidn==0.2.1` em uma pasta separada, indique essa pasta em `OIDN_PYTHON` e aponte `OIDN_EXEC` para um Python 3 com NumPy. Em instalações sem o codificador Draco do Blender, comprima os arquivos exportados com os comandos abaixo.

```sh
npm install --prefix blender --no-save --ignore-scripts @gltf-transform/core@4.5.1 @gltf-transform/extensions@4.5.1 draco3dgltf@1.5.9
node blender/compress.mjs
```

Após gerar os ativos, rode a exportação estática novamente. As ferramentas do Blender e da compactação são usadas apenas na preparação dos ambientes.
