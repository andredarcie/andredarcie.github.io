# ENTREGA BRUTAL

Jogo 3D arcade ultrarrápido de entregas caóticas em uma pequena cidade: entregue a encomenda a qualquer custo enquanto atravessa multidões, explode postos de gasolina, destrói viaturas policiais, salta rampas e desvia de ataques aéreos.

## Celular e tablet

Jogue com o aparelho na vertical ou na horizontal. Use os dois polegares.

- Segure uma seta para virar. Deslize dela para cima para fazer drift na curva.
- Segure **Acelerar** e deslize para cima para ativar o nitro. Volte o dedo para baixo para voltar à aceleração normal.
- Segure **Freio / Ré** para desacelerar e, depois de parar, andar de ré.
- Toque em **Lançar** para arremessar o pacote. O botão escurece durante a recarga.
- Toque em **Pausa** para continuar, reiniciar, controlar o áudio ou alternar a tela cheia quando disponível. Ao sair do jogo, o turno fica pausado.

## Teclado

- **WASD / Setas:** Dirigir
- **ESPAÇO:** Nitro Aríete (velocidade extrema + arremessa e explode carros no impacto)
- **SHIFT:** Drift / Cavalo de pau (recarrega Nitro rápido)
- **E / F:** Arremessar o pacote (entrega aérea sem precisar parar!)
- **R:** Reinício instantâneo
- **M:** Ligar/desligar áudio procedural
- **P** pausa e retoma o turno.
- **Alt + Enter** alterna a tela cheia. **Esc** sai da tela cheia.

## Execução local

Com Python instalado, rode `python -m http.server 18478 --bind 127.0.0.1` nesta pasta e abra [o jogo](http://127.0.0.1:18478/). Use um navegador com WebGL e suporte a módulos JavaScript. O jogo aceita toque ou teclado.

A iluminação usa reflexos planares em resolução reduzida. Quando o navegador oferece WebGL 2 e suporte a renderização de cores em ponto flutuante, o jogo também aplica brilho e gradação de cor em HDR. Em dispositivos de toque, a resolução do cenário e a frequência dos reflexos podem diminuir se a taxa de quadros ficar baixa. O painel e os controles mantêm sua resolução. As fontes Anton e Barlow Condensed acompanham o jogo em `assets/`, junto com suas licenças.
