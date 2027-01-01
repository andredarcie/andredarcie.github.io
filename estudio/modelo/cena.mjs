// Este arquivo é copiado para episodios/<nome>/ pelo comando npm run novo.
import { ler } from '../../ferramentas/base.mjs'
import { X, claro, verde, capaEditorial, escuro, titulo, elipse, texto, mono, ret, caminho, suave } from '../../ferramentas/arte.mjs'

const n = ler('narracao.json')
const fala = id => n.falas.find(f=>f.id===id)
export const eventos = n.falas.map(f=>[f.id,.45,f.solucao?510:320,.08])
export const acento = id => fala(id).solucao ? verde : claro
export function capa() {
  const [a,b]=n.falas[0].chamada
  capaEditorial(a,b,n.tema)
}
export function desenhar(id,t) {
  const {chamada,fluxo} = fala(id)
  const tom=acento(id)
  titulo(chamada[0],chamada[1],t)
  const p=suave((t-.2)/1.75)
  caminho([[X-280,856],[X+280,856]],'#435164',4)
  caminho([[X-280,856],[X-280+p*560,856]],tom,4)
  for(const [i,nome] of fluxo.entries()) {
    const x=X+(i-1)*280
    const ativo=p>=i/2
    ret(x-71,785,142,142,31,escuro,ativo?tom:'#435164',3)
    elipse(x,856,34,34,ativo?tom:'#435164')
    texto(String(i+1),x,855,40,escuro)
    texto(nome,x,990,38,claro,'Med','center',-1,245)
  }
}
