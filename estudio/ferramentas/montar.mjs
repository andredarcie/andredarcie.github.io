import { pathToFileURL } from 'node:url'
import fs from 'node:fs'
import path from 'node:path'
import { abrir, ler, salvar, revisar, pasta, nome } from './base.mjs'
import { legendar, srt } from './legendas.mjs'
import { montarSom } from './som.mjs'

const n = abrir()
revisar('.', '--falas')
const {falas} = ler('revisao-audio.json')
const tl = {}, legendas = []
let t = .15
for (const [i, f] of n.falas.entries()) {
  const clip = falas[i]
  const bruto = ler('audio/bruto/'+f.id+'.json')
  if (bruto.text !== (f.fonetica || f.texto) || bruto.speed !== n.voz.speed || bruto.seed !== (f.seed ?? 37)) {
    throw Error('Grave a nova versão de '+f.id+' antes de montar.')
  }
  tl[f.id] = [t,t+clip.dur]
  legendas.push(...legendar(f,clip,t))
  t += clip.dur + (f.pausa ?? .18)
}
tl.total = Math.ceil(t*30)/30
if (tl.total>179) throw Error('Encurte o roteiro para caber em 179 s.')
salvar('saida/tl.json',tl)
salvar('saida/legendas.json',legendas)
fs.writeFileSync('saida/'+nome+'.srt',srt(legendas))
const { eventos } = await import(pathToFileURL(path.join(pasta,'cena.mjs')))
montarSom(n,tl,eventos)
revisar('.', '--mix=saida/mix.wav')
salvar('saida/montagem.json', n)
