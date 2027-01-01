import fs from 'node:fs'
import { abrir, ler, salvar, duracao, ff, revisar } from './base.mjs'
const n = abrir()
const api = 'http://127.0.0.1:3900'
async function chamar(rota, form) {
  const r = await fetch(api + rota, form && { method:'POST', body:form })
  if (!r.ok) throw Error(rota+' '+r.status+' '+(await r.text()).slice(0,400))
  return r
}
const perfis = (await (await chamar('/profiles')).json()).filter(p => p.name === n.voz.perfil)
if (perfis.length !== 1) throw Error('Selecione um perfil inequívoco no VoiceStudio.')
const ids = process.argv.slice(3)
if (ids.some(id => !n.falas.find(f => f.id === id))) throw Error('Fala não encontrada.')
for (const f of n.falas) {
  const arquivo = 'audio/'+f.id+'.wav'
  const raw = 'audio/bruto/'+f.id
  const dados = {engine:n.voz.motor, profile_id:perfis[0].id, language:'pt', speed:n.voz.speed,
    text:f.fonetica || f.texto, seed:f.seed ?? 37}
  const assinatura = JSON.stringify(dados)
  if (!ids.includes(f.id) && fs.existsSync(arquivo) && fs.existsSync(raw+'.json') &&
      JSON.stringify(ler(raw+'.json'))===assinatura) continue
  const form = new FormData()
  for (const [k,v] of Object.entries(dados)) form.set(k,String(v))
  const r = await chamar('/generate',form)
  fs.writeFileSync(raw+'.wav',Buffer.from(await r.arrayBuffer()))
  const corte = 'silenceremove=start_periods=1:start_threshold=-48dB:start_silence=0.05'
  const tratamento = ['highpass=f=70',corte,'areverse',corte,'areverse','afade=t=in:d=0.005',
    'loudnorm=I=-18:TP=-3:LRA=7','aresample=24000']
  ff('-i',raw+'.wav','-af',tratamento.join(','),'-ac','1',arquivo)
  salvar(raw+'.json',dados)
  console.log(f.id, duracao(arquivo).toFixed(2)+' s', n.voz.speed+'×')
}
revisar('.', '--falas')
