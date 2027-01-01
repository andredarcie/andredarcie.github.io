Original prompt: melhore brutalemnte a qualidade visual da casa, mantendo a esutrutra e tudo

Build 22 — preservar planta, aberturas, posições de mobiliário, cota de rua, câmera de subida, colisões e topografia do build 21. Revisar luz ambiente e reflexos, telhas, acabamentos, materiais e estofados.

- Mantidos os dados da planta, os sete trechos do telhado, a câmera de subida e as rotinas de movimento e colisão. Os detalhes de acabamento não criam colisores.
- `finishes.js` gera materiais de madeira e tecido, UV em metros, estofados, gravuras, telhas, folhagem e nuvens. `game.js` aplica os acabamentos nos objetos e preserva cores de vértices durante a fusão.
- `lighting.js` calcula a contribuição de janelas e luminárias por cômodo. No desktop compatível com WebGL 2 e HDR multiamostra, a câmera usa oclusão por profundidade e composição linear. A versão de toque usa renderização direta. Corrigido o intervalo negativo que concentrava luzes na origem ao carregar.
- Comparação autorizada pelo usuário com Playwright no servidor local. Foram revisados 16 pares de imagens em 1280 × 800 e seis vistas com toque simulado em 844 × 390. Verificados movimento, giro, passagem pelo portão com colisão, exposição, sombras e redimensionamento. O comparador e as capturas ficam fora do repositório.
- Checagens de sintaxe de game.js, lighting.js e finishes.js e git diff --check concluídas. Ainda não houve teste em aparelho móvel físico.
- No Chromium local com Intel Iris Xe, a preparação desta versão passou de 17,6 s para 5,1 s após pré-compilar os shaders no alvo linear e uniformizar a resolução dos mapas de reflexão. Medição pontual do carregamento até a disponibilidade dos controles. O céu visível preserva a resolução original. Alternar sombras reaproveita o mapa estático.

Build 24 — escada saindo da porta da sala, integralmente dentro do lote.

- A calçada mantém seu declive e fica livre. O acesso começa no portão, com patamar inferior e folha recolhida em duas partes. Os cinco degraus de pedra começam a 0,72 m da divisa e terminam na soleira a 1,99 m. A câmera suaviza a transição entre as pisadas.
- A opção `?escada` abre a vista da sala para a rua. A entrada normal parte da calçada. A opção `?subida` foi preservada.
- Percurso verificado no Chromium com colisões ligadas, da calçada à cozinha e de volta. Foram registrados os cinco níveis nas duas direções, sem erro de console. Revisadas as vistas da rua, do portão e da porta da sala.

Build 25 — cozinha baseada na referência Planta Completa de Sala e Cozinha.

- Mantidos os limites de 4,74 × 4,16 m da cozinha no modelo e a saída de 2,20 m para o quintal. Arco de 2,40 × 2,10 m, mesa longitudinal de oito lugares, cristaleira de café de 1,40 m, bancada e aparelhos na parede direita. Luzes e materiais próprios do ambiente.
- Atalho local `?cozinha` inicia na sala. Verificados os enquadramentos da sala, bancada, mesa e café. Percursos com colisão da sala ao quintal e à suíte pelas duas laterais da mesa concluídos. Sintaxe e git diff --check sem erros.

Build 26 — sala conforme a referência compartilhada com a cozinha.

- Mantidos os limites da sala e as aberturas. Sofá claro com aparador-bar, poltronas verdes, tapete estampado, mesa oval, rack, TV e molduras. Piso e lustre seguem a cozinha. Rack deslocado para respeitar a porta aberta.
- Atalho local `?sala`. Oito enquadramentos revisados. Testados os percursos com colisões até o quintal e a suíte. Sintaxe e git diff --check sem erros.

Build 27 — suíte master conforme a prancha.

- Cama queen com cabeceira de linho, quadros botânicos, arandelas, molduras, cortinas duplas, pendente e espelho arqueado com reflexo dinâmico. Closet iluminado no nicho existente. Mantidas as aberturas e a circulação até o banheiro.
- Atalho local `?suite`. Sete vistas capturadas no Chromium. Percursos até a janela e pelo closet até o banheiro passaram com colisões ativas. Sintaxe e git diff --check sem erros.

Build 28 — demais ambientes e quintal.

- Escritório com duas estações, quarto infantil, banheiros com cubas e espelhos dinâmicos, garagem, corredor, lavanderia, churrasqueira e deck com pergolado. Varal lateral e mobiliário recuado para circulação.
- Atalhos locais `?quintal`, `?escritorio`, `?garagem`, `?infantil`, `?banho`, `?social`, `?lavanderia` e `?churrasqueira`.
- Chromium desktop, 8 vistas iniciais e 14 finais. Seis percursos aprovados com colisões ativas, inclusive os dois acessos ao deck. Sintaxe dos módulos e git diff --check sem erros.

Build 30 — BYD Dolphin Mini branco modelado em dolphin.js. Sedãs da rua preservados. Atalho ?garagem com vista da calçada. Quatro ângulos revisados e seis percursos aprovados com colisões, incluindo a passagem entre o carro e o corredor.

Build 31 — horário na HUD em passos de 15 minutos. T libera o mouse e foca o slider. Arco solar simulado, 15h30 preserva a direção original. Sombras recalculadas ao mudar horário. Céu, luz interna e luminárias externas adaptados ao ciclo.

- Testado em Chromium com mouse e teclado de 00h00 a 23h45 e toque simulado em retrato e paisagem. Conferidas as vistas do quintal às 07h30, 12h00, 17h30 e 21h30. Sintaxe e diff verificados.

Build 32 — remoção da topografia e minimapa. HUD com relógio e nome temporário do ambiente. Colisão padrão inclusive nas portas. Caminhada e corrida com inércia, balanço reduzível e som procedural para sete superfícies. M silencia os passos.

- Validados seis trajetos e subida da calçada à sala com oito passadas e oito disparos de áudio. Sem novos disparos ao pressionar contra a porta. Joystick testado com toque emulado. Checagem de sintaxe e diff.

Build 35 — revisão da Rua São Felipe pelo lote assinalado na imagem aérea e quatro vistas locais do Street View de novembro de 2024. O Build 34 já incluía a vizinhança. Ajustadas as fachadas, a vegetação e as conexões da São Felipe com São Tiago e das Sennas. Dimensões aproximadas e horizonte ilustrativo. Atalhos ?fachada, ?subida, ?descida, ?frente e ?esquina.

- Verificadas duas voltas completas no modelo com colisão e a entrada pela escada. Nove vistas finais no Chromium. Sintaxe e git diff --check aprovados.

Build 36 — revisão da São Felipe com base na imagem aérea e na correção do morador. Removidas as duas casas estimadas na encosta. Mata contínua depois da transversal, lote único na esquina em frente e fachadas com larguras variáveis na descida. Preservados o lote principal e os acessos laterais. Nove vistas locais e dois percursos fechados conferidos. As medidas dos vizinhos permanecem aproximadas.

Build 37 — Rua São Felipe. Ajustados o beiral e as janelas da casa bege, o sobrado da esquina, o nº 167, a garagem aberta na descida, a vegetação, o vale e as sarjetas. Conferidas nove vistas e duas voltas com colisão no Chromium. Comparação local de cinco ângulos das versões 36 e 37 com fotos do Street View de novembro de 2024. As posições e o relevo ainda são estimativas.

Build 38 — Fachada modelada pela placa LSR, com telhados de quatro águas, marquises, portões por aproximação, painel de madeira, iluminação, jardim e piso intertravado. A vista ?frente começa às 18h15 e retorna à altura normal no primeiro passo. Conferidos cinco enquadramentos e as colisões com os portões abertos e fechados no Chromium. Cotas da elevação estimadas pela perspectiva.

Build 39 — Porta social de giro para dentro da sala, por E ou botão, com colisão ao longo do arco. Portão com recolhimento em vão no muro. Janelas frontais com bandeira fixa e vidro transparente, abertura com réguas no muro e circulação junto à janela. Coberturas frontais com cumeeiras e espigões, calhas e rufos. Verificados no Chromium oito ângulos, acesso e bloqueio pela folha, pausa do giro com pessoa no caminho e passagem até a janela. Vistas ?janelaSala, ?janelaEscritorio e ?telhado.
