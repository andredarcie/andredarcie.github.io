---
name: audio-review
description: Revisão das falas, trilha, efeitos e áudio final dos vídeos de André. Usa o VoiceStudio local para transcrever as tomadas e obter os tempos das palavras.
---

# Revisar áudio

A ferramenta local deriva de `audio-review/revisar.mjs` do André. Ela salva as marcações de palavras para a montagem. Requer FFmpeg, FFprobe e o VoiceStudio na porta 3900.

- `npm run voz -- 001-idempotencia` transcreve cada tomada e analisa volume, ritmo, pausas, estalos e agudos. O modo `--falas` do revisor ignora qualquer mixagem anterior.
- Em caso de troca ou perda de palavra, mude a `seed` da fala ou ajuste a `fonetica`. Regenere a fala com `npm run voz -- 001-idempotencia indice`, substituindo o último argumento pelo ID desejado. Preserve 1,5×. Compare as palavras com a frase inteira antes de classificar erro de reconhecimento. Registre a justificativa de qualquer falso positivo.
- Confira os arquivos `revisao-audio.md` e `.json` da pasta do episódio. Elimine discrepâncias de volume acima de 1,5 dB da mediana. Refaça a tomada se houver pico acima de −0,5 dBFS, clique, chiado ou pausa indevida. O revisor também oferece `--nivelar` com cópia de segurança.
- `npm run montar -- 001-idempotencia` revisa de novo as falas e o conjunto. Procure −16 LUFS integrados e pico verdadeiro abaixo de −1 dBTP na entrega. A trilha deve ficar cerca de 17 dB abaixo da voz e os efeitos devem ser discretos. Ajuste a fonte do problema, remonte e repita a revisão antes de filmar.
- `npm run filmar -- 001-idempotencia` confere os arquivos finais. Para revisar um áudio avulso use `node .agents/skills/audio-review/revisar.mjs arquivo.wav`. Não entregue com problemas em aberto. Informe correções, avisos e os trechos em que a entonação merece escuta humana.
