import { createCanvas, GlobalFonts } from '@napi-rs/canvas'
import path from 'node:path'
import { raiz } from './base.mjs'
const fonts = path.join(raiz,'node_modules','@expo-google-fonts')
for (const [peso,alias] of [['500Medium','Med'],['600SemiBold','Semi'],['700Bold','Bold']]) {
  GlobalFonts.registerFromPath(path.join(fonts,'geist',peso,'Geist_'+peso+'.ttf'),alias)
}
GlobalFonts.registerFromPath(path.join(fonts,'ibm-plex-mono','500Medium','IBMPlexMono_500Medium.ttf'),'Mono')

GlobalFonts.registerFromPath(path.join(fonts,'ibm-plex-mono','700Bold','IBMPlexMono_700Bold.ttf'),'MonoBold')

export const W=1080, H=1920, X=508, FPS=30
export const claro='#f3eadb', cinza='#b2b8bb', verde='#43d783', escuro='#101417'
export const tela=createCanvas(W,H), c=tela.getContext('2d')
export const limite = t => Math.max(0,Math.min(1,t))
export const suave = t => limite(t)**2*(3-2*limite(t))
export const entra = t => 1-(1-limite(t))**3
export const cor = (hex,alpha) => hex+Math.round(limite(alpha)*255).toString(16).padStart(2,'0')
export const interpolar = (a,b,t) => a+(b-a)*t
export function grupo(x,y,s,angulo,opacidade,fn) {
  if (opacidade<=0 || s<=0) return
  c.save()
  c.translate(x,y)
  c.rotate(angulo)
  c.scale(s,s)
  c.globalAlpha*=limite(opacidade)
  fn()
  c.restore()
}
function pintar(fundo,borda,espessura) {
  if (fundo) { c.fillStyle=fundo; c.fill() }
  if (borda) { c.lineWidth=espessura; c.strokeStyle=borda; c.stroke() }
}
export function ret(x,y,w,h,r,fundo,borda,espessura=2) {
  c.beginPath()
  c.roundRect(x,y,w,h,r)
  pintar(fundo,borda,espessura)
}
export function elipse(x,y,rx,ry,fundo,borda,espessura=2) {
  c.beginPath()
  c.ellipse(x,y,rx,ry,0,0,Math.PI*2)
  pintar(fundo,borda,espessura)
}
export function caminho(pontos,borda,espessura=2,fundo=null) {
  c.beginPath()
  for (const [i,p] of pontos.entries()) {
    if (!i) c.moveTo(...p)
    else if (p.length===2) c.lineTo(...p)
    else if (p.length===4) c.quadraticCurveTo(...p)
    else c.bezierCurveTo(...p)
  }
  if (fundo) c.closePath()
  pintar(fundo,borda,espessura)
}
export function fonte(tam,tipo='Semi',tracking=0) {
  c.font = tam+'px '+tipo
  c.letterSpacing = tracking+'px'
  c.textBaseline='middle'
}
export function texto(t,x,y,tam,ink=claro,tipo='Semi',alinhamento='center',tracking=0,largura=844) {
  fonte(tam,tipo,tracking)
  const w = c.measureText(t).width
  if (w>largura) fonte(Math.floor(tam*largura/w),tipo,tracking*largura/w)
  c.fillStyle=ink
  c.textAlign=alinhamento
  c.fillText(t,x,y)
}
export const mono = (t,x,y,tam=27,ink=cinza,align='center',tracking=1) => texto(t,x,y,tam,ink,'Mono',align,tracking)
const margem=90, larguraUtil=836
export function titulo(a,b,t=1) {
  const p=entra(t/.32), q=entra((t-.12)/.33)
  const tam=Math.min(101,Math.floor(larguraUtil/(Math.max(a.length,b.length)*.60)))
  grupo(margem,340+(1-p)*12,1,0,.4+.6*p,()=>texto(a,0,0,tam,claro,'MonoBold','left',-1,larguraUtil))
  ret(margem,411,Math.max(1,131*entra(t/.36)),9,0,verde)
  grupo(margem,491+(1-q)*12,1,0,.25+.75*q,()=>texto(b,0,0,tam,verde,'MonoBold','left',-1,larguraUtil))
}
export function capaEditorial(a,b,tema) {
  const linhas=(bloco,y,tom)=>{
    for(const linha of bloco.split('\n')){
      texto(linha,margem,y,130,tom,'MonoBold','left',-2,larguraUtil)
      y+=138
    }
    return y
  }
  const fim=linhas(a,450,claro)
  ret(margem,fim-42,133,10,0,verde)
  linhas(b,fim+70,verde)
  mono(tema,margem,1248,37,claro,'left',1)
}
export function revelar(t,fn,d=.36) {
  const p=entra(t/d)
  grupo(0,24*(1-p),1,0,p,fn)
}

export function base(n,t,dur,accent,capa) {
  c.fillStyle=escuro
  c.fillRect(0,0,W,H)
  c.lineCap='round'
  c.lineJoin='round'
  const passo=106
  const ativos=capa?1:Math.min(8,1+Math.floor(8*t/dur))
  for(let i=0;i<8;i++) ret(margem+i*passo,1378,94,7,3,i<ativos?verde:'#2a3037')
}
export function legenda(l,t) {
  if (!l) return
  const {palavras,tempos}=l
  fonte(46,'Mono',-.7)
  const largura = trecho => c.measureText(trecho.join(' ')).width
  let linhas = [palavras]
  if (largura(palavras)>815) {
    let custo=Infinity
    for(let i=1;i<palavras.length;i++) {
      const a=palavras.slice(0,i), b=palavras.slice(i)
      const penalidade = /^(de|que|com|o|a|as|os|um|uma|na|no|e|da|do)$/i.test(a.at(-1)) ? 215 : 0
      const valor=Math.abs(largura(a)-largura(b))+penalidade
      if(valor<custo) {linhas=[a,b]; custo=valor}
    }
  }
  const tam=Math.min(46,Math.floor(46*819/Math.max(...linhas.map(largura))))
  let index=0
  for(const [j,linha] of linhas.entries()) {
    fonte(tam,'Mono',-.7)
    let x=margem
    const y=1254+(j-(linhas.length-1)/2)*62
    for (const p of linha) {
      const ativo = t>=tempos[index] && t<(tempos[index+1]??l.fim)
      texto(p,x,y,tam,ativo?verde:claro,'Mono','left',-.7)
      x+=c.measureText(p+' ').width
      index++
    }
  }
}
