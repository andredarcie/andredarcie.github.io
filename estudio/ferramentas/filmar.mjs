import { once } from 'node:events'
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { abrir, ler, nome, pasta } from './base.mjs'
import { base, legenda, tela, FPS, W, H } from './arte.mjs'

const n=abrir(), tl=ler('saida/tl.json'), legendas=ler('saida/legendas.json')
const { desenhar, acento, capa } = await import(pathToFileURL(path.join(pasta,'cena.mjs')))
const resumo = ler('revisao-audio.json')
if (!resumo.mix || resumo.problemas.some(p=>p.nivel==='problema') ||
    JSON.stringify(n)!==JSON.stringify(ler('saida/montagem.json'))) {
  throw Error('Remonte e revise o áudio antes de filmar.')
}
const etapas = n.falas.map(({id})=>({id,inicio:tl[id][0],fim:tl[id][1]}))
const amostra = process.argv.includes('--previas')
function pintar(t) {
  const {id,inicio} = etapas.findLast(e=>e.inicio<=t) || etapas[0]
  const tom = acento(id)
  base(n,t,tl.total,tom,false)
  desenhar(id,Math.max(0,t-inicio))
  legenda(legendas.find(l=>l.ini<=t && t<l.fim),t,tom)
}
function foto(arq) {
  fs.writeFileSync(arq,tela.toBuffer('image/jpeg',96))
}
base(n,0,tl.total,acento(etapas[0].id),true)
capa()
foto('saida/capa.jpg')
if (amostra) {
  fs.mkdirSync('previas',{recursive:true})
  for(const [i,etapa] of etapas.entries()) {
    for(const f of [.43,.84]) {
      pintar(etapa.inicio+(etapa.fim-etapa.inicio)*f)
      foto('previas/'+String(i).padStart(2,'0')+'-'+etapa.id+'-'+f+'.jpg')
    }
  }
} else {
  const alta = 'saida/'+nome+'.mp4', envio = 'saida/'+nome+'-envio.mp4'
  const frames=Math.round(tl.total*FPS)
  const saida = (arquivo,crf) => ['-map','0:v:0','-map','1:a:0','-map','2:v:0','-c:v:0','libx264',
    '-preset:v:0','veryfast','-threads:v:0','5','-crf:v:0',String(crf),'-pix_fmt:v:0','yuv420p',
    '-color_primaries:v:0','bt709','-color_trc:v:0','bt709','-colorspace:v:0','bt709',
    '-filter:v:0','scale=out_color_matrix=bt709','-c:v:1','copy','-disposition:v:1','attached_pic',
    '-c:a','aac','-b:a','192k','-movflags','+faststart','-metadata','title='+n.titulo,'-metadata','artist=André Darcie',arquivo]
  const encoder=spawn('ffmpeg',['-hide_banner','-loglevel','error','-y','-f','rawvideo','-pix_fmt','rgba',
    '-s',W+'x'+H,'-framerate',String(FPS),'-i','pipe:0','-i','saida/mix.wav','-i','saida/capa.jpg',
    ...saida(alta,16),...saida(envio,26)],{stdio:['pipe','ignore','inherit']})
  const fim=once(encoder,'close')
  for (let i=0;i<frames;i++) {
    pintar(i/FPS)
    if(!encoder.stdin.write(tela.data())) await once(encoder.stdin,'drain')
    if (i%150===0) console.log(i+'/'+frames)
  }
  encoder.stdin.end()
  if ((await fim)[0]!==0) throw Error('Falha na codificação do vídeo.')
  await import('./revisar-entrega.mjs')
  console.log('Concluído',alta,envio)
}
