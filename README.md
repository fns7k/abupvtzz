# Casa Vitazza · ABUP 2027 · v2

Showroom de vidro reciclado em português brasileiro. O arquivo independente está na distribuição para o estande. O pacote de desenvolvimento inclui a exportação estática em `out/` e todo o código necessário para atualizá-la.

## Usar e publicar

- **Estande** — extraia a distribuição offline e abra `Casa-Vitazza-v2.html` em Chrome ou Edge com WebGL 2. A navegação, o som sintetizado, os quatro modelos e a leitura do QR Code funcionam sem rede. A abertura de sites externos e o envio da solicitação no celular exigem conexão.
- **Servidor local** — na raiz deste projeto execute `node serve.mjs` e acesse `http://127.0.0.1:3000/`. O servidor de demonstração lê apenas arquivos de `out/` e usa módulos nativos do Node.
- **Hospedagem** — publique somente o conteúdo de `out/` na raiz de um domínio. Preserve `_next/` e os caminhos absolutos. Configure os tipos MIME de `.wasm` como `application/wasm`, de `.glb` como `model/gltf-binary` e de `.woff2` como `font/woff2`. Se usar CSP, permita workers e imagens em URLs blob e execução WebAssembly. Use a distribuição portátil para abrir por duplo clique.
- **Tour** — clique no ícone de reprodução do cabeçalho. O ciclo tem cerca de 90 segundos em condições normais. Ao agir sobre a visita o visitante assume o controle. O operador pode reiniciar o tour pelo mesmo botão. O som é opcional.

## Recompilar

Utilize Node 22.13+ ou Node 24, npm e as versões registradas em `package-lock.json`. A instalação inicial de dependências requer rede. O export inclui a fonte Archivo e os decodificadores Draco e Basis locais.

```sh
npm ci
npm run check
npm run build
node portable.mjs Casa-Vitazza-v2.html
```

Para desenvolvimento, use `npm run dev`. O gerador portátil reúne os recursos da exportação do Next.js em um HTML. O script foi testado com a versão do webpack usada neste projeto. Ao atualizar o Next.js, valide novamente a hidratação e a abertura com a rede desligada.

## Origem e fidelidade das peças

Os dois modelos Draco e os dez mapas de superfície e cáusticas vêm de `abupvtzz-main.zip`. Os arquivos são os originais do projeto fornecido. A montagem preserva a escala e a topologia das peças. As medidas abaixo são as medidas comerciais aproximadas.

| Peça | Arquivo | Malha | Dimensões |
| --- | --- | --- | --- |
| Folhas | `public/models/hero_folhas.glb` | `HERO_CentroMesa_Folhas` | Ø 39 × 9,5 cm |
| Zafira | `public/models/hero_zafira.glb` | `HERO_Travessa_Zafira` | 32 × 17 × 10 cm |

A Folhas traz 12 folhas nervuradas alternadas com 12 lóbulos lisos. A Zafira traz a malha de losangos, o encaixe circular e as 52 caneluras do pedestal. Em `src/three/ProductFactory.ts`, a classificação de superfície do atributo `COLOR_0` passa para `aSurfaceAttr`. Ela diferencia as faces, as bordas, os lóbulos e o pedestal. O material e a projeção das cáusticas foram adaptados dos shaders do projeto fornecido.

Os arquivos em `public/textures/` usam a convenção `<peça>_normal.png`, `<peça>_roughness.png`, `<peça>_ao.png`, `<peça>_thickness.png` e `caustics_<peça>.png`. Os canais guardam dados lineares. Preserve a orientação UV, os canais RGBA de `COLOR_0`, o centro da base na origem e o eixo Y para cima. O motor posiciona cada modelo em metros e aplica a rotação original.

## Cenografia, luz e inspeção

A galeria e a sala são os mesmos GLBs da primeira versão, modelados por scripts do Blender com iluminação calculada em Cycles nas superfícies principais. Consulte [o guia dos ambientes](blender/AMBIENTES.md). A fachada possui portas deslizantes com projeção de imagem. As ilustrações dos quadros são conceituais.

O trilho mantém a câmera no ambiente 3D até o fim de cada aproximação. A mesa, o aparador e os móveis continuam na cena durante a inspeção. A peça se eleva para permitir a leitura do verso e gira sobre seu centro com amortecimento. Ao sair, a câmera volta ao ponto do percurso onde a visita foi interrompida.

O vidro usa transmissão física, IOR 1,52, absorção por espessura, relevo e dispersão. Os reflexos são capturados nas posições dos produtos. Estúdio e Galeria Noturna alteram a luz e os reflexos, mantendo as superfícies arquitetônicas em cena. O modo Molde exibe o relevo com uma grade de 1 cm. Os arquivos `folhas.webp` e `zafira.webp` são capturas da cena completa, reservadas à visita estática em caso de falha na inicialização do 3D.

Os dados e cuidados ficam em `src/data/products.ts`. Os contatos, o destino do QR e os links oficiais ficam em `src/components/PhysicsFooter/PhysicsFooter.tsx`. A solicitação abre o WhatsApp do atendimento com a mensagem pronta. O visitante decide enviá-la. Confira o número antes da feira.

## Validação no equipamento do evento

1. Abra a edição offline sem rede. Entre na galeria e confira os quatro quadros. Verifique a ausência de alertas do navegador.
2. Em Folhas e Zafira teste clique na malha, giro, pinça ou roda, as três luzes, rotação da luz, modo de molde, cuidados, troca de peça e retorno por Esc.
3. Use tela cheia na resolução do telão. Verifique no painel de desempenho do navegador os tempos dos quadros durante o tour e durante a rotação. Para 60 FPS, a referência é 16,7 ms por quadro. Teste Eco caso necessário. Em repouso o WebGL só redesenha quando há alterações.
4. Arraste as letras e escaneie o QR do catálogo. Após fechar o contato, confira o retorno ao início e o reinício do tour.

Os testes de desenvolvimento foram feitos no Chromium com renderização por software e simulação de toque. O desempenho em 60 FPS permanece dependente da GPU, do navegador e da resolução do equipamento do estande.
