Original prompt: o jogo entrega brutal, melhore o visual do jogo de forma absurda, focando em alta qualidade visual next-gen

## Direção de arte
- Mantida a cidade arcade e a identidade amarela do carro. A nova arte de abertura orienta a luz de fim de tarde, o asfalto após chuva e o transporte de encomendas na corrida.
- Conferência pelo Chromium com servidor local. Artefatos de teste em ../_previews-wip/shots/entrega-brutal.

## Implementação
- Abertura responsiva com ilustração original em WebP, fontes locais e botão de áudio. A partida só renderiza a cidade depois do início do turno.
- Nova carroceria em seções, frisos, faróis, lanternas, aerofólio, carga e nitro. Câmera mais próxima e painel com direção, distância e minimapa.
- Céu procedural, reflexos planares com irregularidade do asfalto, sombras, neons, vegetação e detalhes das fachadas com geometria instanciada. Pós-processamento HDR em WebGL 2 com saída direta de reserva.
- Mantidos os controles e a pontuação. Alt + Enter alterna a tela cheia. Os ganchos de teste são window.render_game_to_text e window.advanceTime.

## Verificação
- Os 13 módulos JS passaram por node --check. Cliente Playwright da skill rodou com a seta para cima. Adicionado o ícone que faltava e repetido o teste sem erros de recursos.
- Chrome com resolução de 1440 × 810, 1280 × 720 e 390 × 844. Testados início, som, direção, nitro, rampa, entrega, drift, arremesso, caos máximo, saída sem HDR, fim do turno e reinício. Sem exceções no teste final.
- Amostra final de 100 quadros em 1280 × 720, carro parado na largada com Intel Iris Xe. Média de 75 FPS. O valor varia com a carga, a cena e o dispositivo.
- Capturas em ../_previews-wip/shots/entrega-brutal. Para jogar, usar servidor HTTP com o diretório do jogo como raiz. O controle de direção continua por teclado.

## Mobile
- Pedido de suporte ao celular com commit e envio. Adicionados controles por ponteiro para multitouch, troca de ações por arrasto, pausa e retomada, além de um guia de toque na abertura.
- Painel e câmera adaptados à área segura da tela. Sombreamento e texturas mais leves em dispositivos de toque, com redução adicional se a taxa de quadros cair.
- Chrome com eventos de toque pelo protocolo DevTools passou por aceleração e direção simultâneas, drift, nitro, cancelamento de toques, arremesso, pausa, troca de foco, rotação, entrega e reinício. As capturas do WebKit confirmaram a abertura, corrida, pausa e rotação.
- Commit 6253aa4 publicado. Teste completo por multitoque no site passou em 390 × 844 e 844 × 390, inclusive entrega e reinício. Capturas live*.jpg na mesma pasta de testes. Simulação local de baixa taxa de quadros reduziu o canvas de 618 para 412 px e manteve o painel. Validado também o reinício com armazenamento restrito.
- Próxima verificação opcional em iPhone e Android físicos para avaliar ergonomia e temperatura em sessões longas. Nesta sessão os testes foram em navegadores com dispositivos emulados.
