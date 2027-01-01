import fs from 'node:fs'
import { abrir, nome, ff, revisar } from './base.mjs'

abrir()
for (const sufixo of ['', '-envio']) {
  const arquivo = 'saida/'+nome+sufixo
  revisar('.', '--mix='+arquivo+'.mp4')
  fs.copyFileSync('revisao-audio.md',arquivo+'.revisao-audio.md')
}
ff('-i','saida/'+nome+'.mp4','-map','0:a:0','saida/narracao-final.wav')
revisar('saida/narracao-final.wav')
