# Estúdio de arquitetura · André Darcie

Uma série curta para quem precisa decidir como um sistema deve funcionar, mesmo quando a IA escreve a implementação. Cada vídeo começa com algo que o usuário consegue observar e termina com uma regra de projeto que o desenvolvedor consegue explicar.

## Episódio 01 · Um clique, dois pedidos?

[Vídeo em alta](episodios/001-idempotencia/saida/001-idempotencia.mp4) · [Versão de envio](episodios/001-idempotencia/saida/001-idempotencia-envio.mp4) · [Capa](episodios/001-idempotencia/saida/capa.jpg) · [Legendas](episodios/001-idempotencia/saida/001-idempotencia.srt) · [Nota técnica](episodios/001-idempotencia/README.md)

Os arquivos de mídia ficam no computador de produção. O repositório guarda o roteiro, o código de animação e as ferramentas. As referências de voz permanecem no VoiceStudio. As saídas, as transcrições e as tomadas estão no `.gitignore`.

## Começar um episódio

Com Node.js 22 ou superior, FFmpeg e FFprobe no PATH, execute `npm ci` uma vez dentro de `estudio`. Abra o VoiceStudio local com OmniVoice, o perfil **Minha voz** e o transcritor habilitado. A voz do André sai a **1,5×** direto do motor. A montagem mantém a velocidade e sincroniza as legendas com as gravações.

```powershell
npm run novo -- 002-outbox "O pedido sumiu da fila?"
```

O comando cria uma pasta nova em `episodios/` com um exemplo editável de Outbox. Para outro assunto, substitua as falas e os diagramas. O modelo aceita três nós por fluxo. Para animações específicas, use o episódio 01 como referência.

1. Em `narracao.json`, defina a pergunta, a falha observada, a causa, a garantia e um limite. Cada fala tem um `id` estável, `texto` e `pausa` em segundos. O modelo usa também `chamada`, `fluxo` e `solucao`.
2. Em `cena.mjs`, desenhe a relação entre os elementos. O relógio de `desenhar(id, t)` começa em zero a cada fala. Os sons em `eventos` usam a mesma origem e recebem o identificador, os segundos, a frequência e a amplitude. `capa()` compõe a miniatura.
3. Produza as falas e consulte o relatório antes de montar. Se uma palavra sair errada, ajuste `seed` ou `fonetica` nessa fala e repita a gravação. A síntese reutiliza arquivos inalterados.

```powershell
npm run voz -- 002-outbox
npm run montar -- 002-outbox
npm run filmar -- 002-outbox --previas
npm run filmar -- 002-outbox
```

A montagem aceita `cortes` como posições acumuladas das palavras. Por exemplo, `[3, 8]` encerra uma legenda após a terceira palavra e outra após a oitava. Use `legenda` para corrigir a grafia sem mudar a leitura. Ajustes locais de ganho usam `centro` e `raio` em segundos e `db` em decibéis. Reavalie esses tempos ao trocar uma tomada.

A pasta `previas/` contém quadros de cada cena. A versão final em `saida/` inclui o MP4 em alta, o MP4 de envio, a capa incorporada e avulsa, o SRT e os relatórios. Para repetir só a revisão dos arquivos finais, use `npm run revisar -- 002-outbox`. Nenhum comando publica o material.

## Direção da série

- Uma consequência concreta abre cada episódio. Mostre a sequência que produz o erro antes de apresentar o nome do padrão.
- Diagramas escuros em 1080 × 1920 a 30 fps. A identidade segue a [segunda imagem do carrossel de André](https://www.instagram.com/p/DeznYC-FDVR/?img_index=2). Sobre grafite, títulos em IBM Plex Mono Bold alinham à esquerda uma frase creme e uma conclusão verde, separadas por um traço curto. A barra de oito segmentos mostra o avanço do vídeo. Mantenha nomes e estados escritos para que a explicação funcione sem depender das cores.
- O identificador da operação deve continuar visível quando o estado muda. Nos vídeos de concorrência, use o mesmo eixo de tempo para as duas instâncias.
- As regras de produção estão em [criar-video](.agents/skills/criar-video/SKILL.md) e [audio-review](.agents/skills/audio-review/SKILL.md).

## Perguntas para a próxima pauta

| Área | Pergunta de abertura | Conceito |
| --- | --- | --- |
| Arquitetura de software | O pedido foi salvo. Por que a fila ficou vazia? | Transactional Outbox e a falha entre duas escritas |
| Design patterns | Se o fornecedor caiu, por que toda a loja parou? | Circuit Breaker e o limite das novas tentativas |
| System design | Por que o endereço antigo voltou depois de salvar? | Atraso de replicação e leitura após escrita |
| DevOps | Como a versão nova quebrou os servidores antigos? | Migração de esquema em etapas e compatibilidade |
