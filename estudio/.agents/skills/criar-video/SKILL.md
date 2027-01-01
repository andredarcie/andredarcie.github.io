---
name: criar-video
description: Produção dos vídeos curtos do estúdio de arquitetura de André Darcie, da escolha do problema à capa e às versões finais.
---

# Criar um vídeo

1. Defina um único conceito de arquitetura, design patterns, system design ou DevOps. Escolha um exemplo concreto e uma sequência de eventos que explique a decisão. Confira os detalhes na documentação da tecnologia. Registre o limite da solução no roteiro.
2. Use `npm run novo -- 002-assunto` para criar a pasta. Ajuste `narracao.json` e `cena.mjs`. Escreva em português brasileiro. Mantenha os identificadores estáveis. Use `fonetica` apenas para a síntese se precisar guiar a pronúncia. Use `legenda` para a forma escrita.
3. No VoiceStudio local, use o perfil **Minha voz** do André, motor OmniVoice, **speed 1.5**. Aplique 1,5× uma vez na geração. Preserve o tom. Nunca use uma voz genérica como substituta. Refaça as tomadas pouco claras com outra semente. Não inclua o áudio de referência nem o identificador privado no material publicado.
4. Grave com `npm run voz -- 002-assunto`. Siga a skill `audio-review` antes de continuar. Depois use `npm run montar -- 002-assunto` para sincronizar os textos, sintetizar a trilha e os efeitos e revisar a mixagem.
5. Desenhe para 1080 × 1920, 30 fps, até 179 segundos. Deixe 250 px livres no topo, 520 na base e 150 à direita para a interface das redes. Siga a [segunda imagem do carrossel de André](https://www.instagram.com/p/DeznYC-FDVR/?img_index=2). Use fundo uniforme `#101417`, texto creme `#f3eadb` e destaque verde `#43d783`. Use IBM Plex Mono Bold nos títulos, com a primeira frase em creme, um traço verde curto, depois a conclusão em verde. Alinhe títulos e legendas à esquerda. Use `titulo(a,b,t)` e `capaEditorial(a,b,tema)` de `ferramentas/arte.mjs`. A base já desenha o progresso em oito segmentos. Deixe a capa tipográfica. Sem cabeçalho, brilhos, sombras ou personagens. Mostre causa e efeito com diagramas planos e identifique os estados por escrito.
6. Use `npm run filmar -- 002-assunto --previas` para compor os quadros e a capa. Confira as legendas, o contraste e os tempos. O comando sem `--previas` exporta o MP4 em alta e o `-envio.mp4` mais leve, ambos com `capa.jpg` incorporada. Revise o áudio codificado. Entregue os caminhos dos arquivos sem publicar.
