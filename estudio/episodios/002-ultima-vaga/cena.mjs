import { X, claro, cinza, verde, escuro, titulo, capaEditorial, ret, texto, mono, elipse, caminho, revelar, grupo, suave, limite } from '../../ferramentas/arte.mjs'

export const eventos = [['gancho',1.8,420,.055],['gancho',2.24,335,.055],['telas',3.26,420,.045],['pedido',3.55,480,.06],['regra',2.3,495,.04],['teste',1.02,530,.05],['teste',2.58,380,.04]]
export const acento = () => verde
export const capa=()=>capaEditorial('Uma vaga.','Duas\nconfirmações?', 'Arquitetura de software')
const borda='#435051', papel='#192022'
const forte=(s,x,y,tam=45,tom=claro,max=820)=>texto(s,x,y,tam,tom,'MonoBold','center',-1,max)
const linha=(x,y,xf,yf,tom=borda)=>caminho([[x,y],[xf,yf]],tom,3)
function visto(x,y){
  elipse(x,y,22,22,verde)
  caminho([[x-10,y],[x-3,y+7],[x+11,y-8]],escuro,5)
}
function cadeira(x,y,tom,livre=false){
  ret(x-42,y-37,84,68,15,livre?escuro:tom,tom,3)
  ret(x-50,y+9,100,24,9,livre?escuro:tom,escuro,4)
  if(livre)ret(x-49,y+10,98,22,9,null,tom,3)
  for(const lado of [-1,1])linha(x+lado*36,y+33,x+lado*36,y+44,tom)
}
function turma(y,p=0){
  for(let i=0;i<10;i++){
    const x=X-296+(i%5)*148,cy=y+Math.floor(i/5)*118
    if(i<9)cadeira(x,cy,'#5e696d')
    else{
      cadeira(x,cy,verde,true)
      grupo(x,cy,1,0,p,()=>cadeira(0,0,verde))
    }
  }
}
function certificado(x,y,nome){
  ret(x-194,y-62,388,124,15,papel,borda)
  mono(nome,x,y-25,28,cinza)
  visto(x-120,y+22)
  forte('Confirmada',x+30,y+22,36,claro)
}
function botao(x,y,largura,label,p=0){
  grupo(x,y,1-.045*Math.sin(Math.PI*limite(p)),0,1,()=>{
    ret(-largura/2,-48,largura,96,12,verde)
    forte(label,0,0,37,escuro,largura-36)
  })
}
function gancho(t){
  titulo('Uma vaga.','Duas confirmações?',t+.35)
  turma(694)
  for(const [i,nome] of ['Ana','Bruno'].entries()){
    const x=X-208+i*416
    revelar(t-1.8-.44*i,()=>certificado(x,1020,nome))
  }
}
function telas(t){
  titulo('Duas telas.','A mesma vaga.',t)
  for(const [i,nome] of ['Ana','Bruno'].entries()){
    const x=X-213+i*426
    revelar(t-.1-i*.92,()=>{
      ret(x-191,652,382,407,18,papel,borda)
      mono(nome,x,715,32,cinza)
      linha(x-190,764,x+190,764)
      forte('1 vaga',x,843,54)
      botao(x,966,323,'Matricular',(t-3.26)/.36)
    })
  }
}
function pedido(t){
  titulo('Você pediu','um botão à IA.',t)
  mono('VOCÊ',92,673,26,cinza,'left')
  revelar(t-.16,()=>{
    ret(90,724,835,119,14,papel,borda)
    mono('Crie um botão de matrícula.',X,783,43,claro,'center',0)
  })
  revelar(t-2.55,()=>{
    linha(X,844,X,973)
    botao(X,1023,437,'Matricular',(t-3.55)/.38)
  })
}
function pergunta(t){
  titulo('E a regra','do sistema?',t)
  for(const [i,s] of ['O que nunca','pode acontecer?'].entries()){
    revelar(t-.54-i*.55,()=>texto(s,90,780+i*105,86,i?verde:claro,'MonoBold','left',-1))
  }
  revelar(t-2.04,()=>mono('Pense na turma.',91,1055,34,cinza,'left'))
}
function regra(t){
  titulo('Dez vagas.','No máximo dez.',t)
  const p=suave((t-1.85)/.45)
  turma(705,p)
  mono('MATRÍCULAS CONFIRMADAS',X,981,29,cinza)
  forte(p>.5?'10 de 10':'9 de 10',X,1068,68,verde)
}
function teste(t){
  titulo('Ana entrou.','E o Bruno?',t)
  revelar(t-.2,()=>{
    mono('ANA',96,714,29,cinza,'left')
    visto(122,798)
    texto('Matrícula confirmada',171,798,48,claro,'MonoBold','left',-1)
  })
  linha(91,882,921,882)
  revelar(t-1.56,()=>mono('BRUNO',96,946,29,cinza,'left'))
  revelar(t-2.58,()=>texto('Turma lotada.',92,1015,48,claro,'MonoBold','left',-1))
  revelar(t-3.45,()=>mono('Entrar na lista de espera?',94,1094,43,verde,'left',0))
}
function pratica(t){
  titulo('Antes do código,','complete a frase.',t)
  const frase='Meu sistema nunca pode…'
  const n=Math.floor(frase.length*limite((t-.22)/2))
  mono(frase.slice(0,n),94,741,52,claro,'left',0)
  linha(94,821,922,821)
  revelar(t-2.55,()=>{
    mono('EXEMPLO',94,916,26,cinza,'left')
    for(const [i,s] of ['…confirmar 11 matrículas','numa turma de 10 vagas.'].entries())
      mono(s,94,993+65*i,47,verde,'left',0)
  })
}
function proximo(t){
  titulo('Arquitetura','começa na regra.',t)
  for(const [i,nome] of ['Ana','Bruno'].entries()){
    const x=X-218+436*i
    forte(nome,x,688,46)
    const p=suave((t-1.4)/1.5)
    linha(x,750,X,910)
    elipse(x+(X-x)*p,750+p*160,11,11,verde)
  }
  cadeira(X,942,verde,true)
  revelar(t-2.65,()=>mono('Como evitar a 11ª matrícula?',X,1097,41,verde,'center',0))
}
const cenas={gancho,telas,pedido,pergunta,regra,teste,pratica,proximo}
export const desenhar=(id,t)=>cenas[id](t)
