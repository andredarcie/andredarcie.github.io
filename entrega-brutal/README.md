# ENTREGA BRUTAL

Jogo 3D arcade ultrarrápido de entregas caóticas em uma pequena cidade: entregue a encomenda a qualquer custo enquanto atravessa multidões, explode postos de gasolina, destrói viaturas policiais, salta rampas e desvia de ataques aéreos.

## Controles

- **WASD / Setas:** Dirigir
- **ESPAÇO:** Nitro Aríete (velocidade extrema + arremessa e explode carros no impacto)
- **SHIFT:** Drift / Cavalo de pau (recarrega Nitro rápido)
- **E / F:** Arremessar o pacote (entrega aérea sem precisar parar!)
- **R:** Reinício instantâneo
- **M:** Ligar/desligar áudio procedural
- **Alt + Enter** alterna a tela cheia. **Esc** sai da tela cheia.

## Execução local

Com Python instalado, rode `python -m http.server 18478 --bind 127.0.0.1` nesta pasta e abra [o jogo](http://127.0.0.1:18478/). O navegador precisa de WebGL e de um teclado para dirigir.

A iluminação usa reflexos planares em resolução reduzida. Quando o navegador oferece WebGL 2 e suporte a renderização de cores em ponto flutuante, o jogo também aplica brilho e gradação de cor em HDR. As fontes Anton e Barlow Condensed acompanham o jogo em `assets/`, junto com suas licenças.
