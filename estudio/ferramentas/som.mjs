import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import { ff } from './base.mjs'

const hz = 48000
const tau = Math.PI * 2
const amostra = t => Math.round(t*hz)
function evento(stem, tempo, duracao, sinal) {
  const inicio = amostra(tempo)
  const n = Math.min(amostra(duracao),stem.length-inicio)
  for (let i=0; i<n; i++) {
    const fade = Math.min(1, i/120, (n-i)/500)
    stem[inicio+i] += sinal(i/hz) * fade
  }
}

// A textura continua sob as pausas. O ataque curto fica reservado para as ações do diagrama.
function trilha(stem, total) {
  const acordes = [[38,53,57,64,65],[34,53,60,62,69],[41,53,55,60,64],[36,52,55,62,67]]
  const pulso = 60/86
  for (let compasso=0; compasso*8*pulso<total; compasso++) {
    const t0 = compasso*8*pulso
    const notas = acordes[compasso%acordes.length]
    notas.forEach((n,i) => {
      const w = tau * 440 * 2**((n-69)/12)
      evento(stem,t0+.064*i,7.25, t => {
        const envelope = (1-Math.exp(-t*2.8))*Math.exp(-t*.32)*Math.min(1,(7.25-t)/1.25)
        const timbre = Math.sin(w*t)+.37*Math.sin(w*1.003*t)+.16*Math.sin(2*w*t)
        return timbre * envelope * (i===0?.14:.065)
      })
    })
    for (const [p,i] of [[0,2],[2.5,4],[5,3],[6.5,1]]) {
      const w=tau*440*2**((notas[i]-69)/12)
      evento(stem,t0+pulso*p,1.7,t => .074*(1-Math.exp(-80*t))*Math.exp(-3*t)*
        (Math.sin(w*t+.6*Math.sin(2*w*t)*Math.exp(-9*t))+.15*Math.sin(3*w*t)))
    }
  }
  for (let i=0;i<stem.length;i++) stem[i]*=Math.min(1,(stem.length-i)/hz/1.1)
}

function toque(stem, t, f, v) {
  evento(stem,t,.45,s => v*(Math.sin(tau*(f*s+2.6*(1-Math.exp(-55*s))))*Math.exp(-27*s)
    +.22*Math.sin(tau*f*2.08*s)*Math.exp(-48*s)))
}
function normalizar(stem, destino, alvo) {
  const tmp = 'saida/stem.f32'
  fs.writeFileSync(tmp, Buffer.from(stem.buffer))
  const entrada = ['-f','f32le','-ar',String(hz),'-ac','1','-i',tmp]
  const filtro = 'loudnorm=I='+alvo+':TP=-2:LRA=8'
  const analise = spawnSync('ffmpeg',['-hide_banner','-nostats',...entrada,'-af',filtro+':print_format=json','-f','null','-'],{encoding:'utf8'}).stderr
  const m = JSON.parse(analise.slice(analise.lastIndexOf('{'),analise.lastIndexOf('}')+1))
  const ganho = ':measured_I='+m.input_i+':measured_LRA='+m.input_lra+':measured_TP='+m.input_tp+
    ':measured_thresh='+m.input_thresh+':offset='+m.target_offset+':linear=true'
  ff(...entrada,'-af',filtro+ganho,'-ar',String(hz),destino)
  fs.unlinkSync(tmp)
}
export function montarSom(n, tl, eventos) {
  const faixa = () => new Float32Array(amostra(tl.total))
  const voz = faixa(), cama = faixa(), efeitos = faixa()
  for (const {id, ajustes=[]} of n.falas) {
    const pcm = ff('-i','audio/'+id+'.wav','-ar',String(hz),'-ac','1','-f','f32le','-')
    const fala = new Float32Array(pcm.buffer, pcm.byteOffset, pcm.byteLength/4)
    for (const {centro,raio,db} of ajustes) {
      const inicio = amostra(centro-raio), fim = amostra(centro+raio)
      for (let i=Math.max(inicio,0);i<Math.min(fala.length,fim);i++) {
        const janela = .5-.5*Math.cos(tau*(i-inicio)/(fim-inicio))
        fala[i] *= 10**(db*janela/20)
      }
    }
    voz.set(fala,amostra(tl[id][0]))
  }
  trilha(cama,tl.total)
  for (const [id,tempo,frequencia,volume] of eventos) {
    toque(efeitos,tl[id][0]+tempo,frequencia,volume)
  }
  normalizar(cama,n.musica,-18.5)
  const audio = ff('-i',n.musica,'-f','f32le','-')
  const musica = new Float32Array(audio.buffer,audio.byteOffset,audio.byteLength/4)
  fs.writeFileSync('saida/efeitos.f32',Buffer.from(efeitos.buffer))
  ff('-f','f32le','-ar',String(hz),'-ac','1','-i','saida/efeitos.f32','audio/efeitos.wav')
  fs.unlinkSync('saida/efeitos.f32')
  for (let i=0;i<voz.length;i++) voz[i] += (musica[i]||0)*n.musicaVolume+efeitos[i]
  normalizar(voz,'saida/mix.wav',-16)
}
