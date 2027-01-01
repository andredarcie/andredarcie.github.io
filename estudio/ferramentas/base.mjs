import fs from 'node:fs'
import path from 'node:path'
import { execFileSync } from 'node:child_process'

export const raiz = path.resolve(import.meta.dirname, '..')
export const nome = process.argv[2] ?? '001-idempotencia'
if (!/^\d{3}-[a-z0-9-]+$/.test(nome)) throw Error('Use um identificador como 002-outbox.')
export const pasta = path.join(raiz, 'episodios', nome)
export const ler = arq => JSON.parse(fs.readFileSync(arq, 'utf8'))
export const salvar = (arq, obj) => fs.writeFileSync(arq, JSON.stringify(obj, null, 2) + '\n')
export function abrir() {
  process.chdir(pasta)
  for (const dir of ['audio/bruto', 'saida']) fs.mkdirSync(dir, {recursive:true})
  return ler('narracao.json')
}
export const ff = (...args) => execFileSync('ffmpeg', ['-v', 'error', '-y', ...args], {maxBuffer: 128*1024*1024})
export const duracao = arquivo => Number(execFileSync('ffprobe', ['-v','error','-show_entries','format=duration','-of','csv=p=0',arquivo]))
export const revisor = path.join(raiz, '.agents','skills','audio-review','revisar.mjs')
export function revisar(...args) {
  execFileSync(process.execPath, [revisor, ...args], {stdio:'inherit'})
}
