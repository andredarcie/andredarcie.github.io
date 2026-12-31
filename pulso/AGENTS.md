---
description: Regras invioláveis de direção de arte, personagem e arquitetura do jogo PULSO.
---

# Regras do Jogo PULSO (`pulso/`)

Estas regras são **obrigatórias e permanentes** para qualquer alteração futura no jogo PULSO:

## 1. Regra Inviolável do Personagem (Riscos Brancos Apenas)
- O personagem deve ser composto **exclusivamente pelos seus riscos brancos 3D** (esqueleto vetorial low-poly oco com animações biomecânicas realistas) e **mais nada além disso**.
- **PROIBIDO** adicionar qualquer elemento extra sobre, dentro ou ao redor do personagem:
  - Sem núcleo/coração colorido interno.
  - Sem pontos, esferas ou octaedros nas articulações.
  - Sem tênis, visor ou segmentos coloridos — todos os traços do corpo, cabeça, membros e pés são sempre brancos puros.
  - Sem hexágono, anel, sombra ou disco luminoso no chão sob o personagem.
  - Sem fitas espectrais, rastros luminosos ou faíscas saindo do personagem.
  - Sem satélites orbitais, anéis de vida, escudo holográfico, anel de scan de spawn ou auras ao redor do personagem.
  - Sem tingimento colorido (rosa, ciano, dourado) nem ecos de glitch colorido sobre o corpo do personagem (apenas piscar sutil de opacidade durante a invulnerabilidade temporária e quebra em riscos brancos puros nas colisões).

## 2. 100% 3D e Sem Imagens 2D
- Todo o mundo do jogo deve ser renderizado **100% em 3D WebGL (Three.js + shaders GLSL)**, sem imagens 2D externas ou renderização de mundo em Canvas 2D.

## 3. Gameplay Sem HUD
- Durante o gameplay ativo (`mode === 'play'`), **não exibir nenhum elemento de HUD** na tela (sem placar, vidas, combo, banners, pop-ups flutuantes ou botões). Overlays apenas no Menu, Pausa e Fim de Jogo.

## 4. Direção Visual Minimalista
- Manter o visual minimalista, limpo e sem excesso de brilho ou bloom ofuscante: arquitetura fosca escura com detalhes discretos, portais geométricos finos, poças refletindo o céu estrelado e contraste nítido destacando os riscos brancos do personagem.

## 5. Coletáveis e Física
- Coletáveis são cristais 3D de vidro girando (octaedros) com uma bolinha interna que, ao colidir, quebram em estilhaços 3D com impacto e som, sugando a bolinha para o personagem.
- Manter velocidade +25% (`27.5 → 52.5 m/s`), animações realistas (corrida, salto, slide, curva) e efeitos sonoros sintetizados em F# menor (Web Audio API).
