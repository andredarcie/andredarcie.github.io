import { X,claro,verde,escuro,cinza,titulo,capaEditorial,ret,elipse,caminho,grupo,mono,texto,entra,suave,revelar,interpolar } from '../../ferramentas/arte.mjs'

export const eventos=[['inicio',1.3,400,.05],['tarefa',2.38,490,.05],['cupom',2.9,345,.07],['cupom',4.2,252,.045],['proposta',2.44,450,.04],['mensagem',1.47,395,.045],['entrega',1.29,370,.04],['entrega',2.24,440,.04],['entrega',3.24,510,.045],['fim',4.2,470,.05]]
export const acento=()=>verde
export const capa=()=>capaEditorial('De júnior','para pleno.','O que muda na prática?')

const painel='#192124',borda='#3b494c'
const forte=(s,x,y,tam=48,tom=claro,al='left',w=830)=>texto(s,x,y,tam,tom,'MonoBold',al,-1,w)
const fio=(x,y,x2,y2,tom=borda,e=3)=>caminho([[x,y],[x2,y2]],tom,e)
function caixa(x,y,s=1){
  grupo(x,y,s,0,1,()=>{
    caminho([[-86,-44],[0,-87],[86,-44],[86,46],[0,90],[-86,46],[-86,-44]],claro,5,painel)
    caminho([[-86,-44],[0,1],[86,-44]],claro,5)
    fio(0,1,0,90,claro,5)
    caminho([[-43,-65],[43,-21],[43,9]],verde,12)
  })
}
function caminhao(x,y){
  grupo(x,y,1,0,1,()=>{
    ret(-152,-89,184,130,9,painel,claro,5)
    caminho([[32,41],[32,-54],[99,-54],[150,-1],[150,41],[32,41]],verde,4,verde)
    caminho([[54,-36],[91,-36],[122,-4],[54,-4]],null,0,escuro)
    for(const dx of [-93,95]){
      elipse(dx,44,29,29,escuro,claro,5)
      elipse(dx,44,9,9,claro)
    }
    caixa(-60,-24,.46)
  })
}
function inicio(t){
  titulo('De júnior a pleno.','O que muda?',t+.3)
  const p=suave((t-.38)/1.56)
  fio(102,844,910,844)
  fio(102,844,102+808*p,844,verde,5)
  for(const [x,nome] of [[102,'Júnior'],[910,'Pleno']]){
    elipse(x,844,11,11,x===102||p===1?verde:cinza)
    forte(nome,x,929,47,x===102?claro:verde,x===102?'left':'right')
  }
  caixa(190+635*p,742,.86)
  revelar(t-2.05,()=>mono('Uma tarefa de loja virtual',X,1065,35,cinza))
}
function tarefa(t){
  titulo('A tarefa','parece simples.',t)
  caminhao(280+228*entra(t/2.18),763)
  fio(111,839,907,839)
  revelar(t-2.28,()=>forte('Frete grátis',X,935,69,verde,'center'))
  revelar(t-3.27,()=>mono('a partir de R$ 200',X,1035,49,claro))
}
function cupom(t){
  titulo('Com o cupom,','e o frete?',t)
  const valores=[['Produtos','R$ 210',.18],['Cupom','− R$ 30',2.3],['Total','R$ 180',3.16],['Frete','Grátis?',4.28]]
  for(const [i,[nome,valor,tempo]] of valores.entries()){
    const y=685+121*i
    revelar(t-tempo,()=>{
      mono(nome,94,y,43,cinza,'left')
      forte(valor,920,y,53,i>1?verde:claro,'right')
      if(i<3)fio(94,y+62,920,y+62)
    })
  }
}
function proposta(t){
  titulo('Uma dúvida.','Duas regras.',t)
  for(const [i,[nome,valor,status]] of [['Antes do cupom','R$ 210','Frete grátis'],['Depois do cupom','R$ 180','Frete pago']].entries()){
    const y=641+i*239
    revelar(t-.11-i*.98,()=>{
      ret(92,y,830,197,16,painel,borda)
      mono(nome,130,y+53,33,cinza,'left')
      forte(valor,130,y+132,51)
      forte(status,879,y+132,44,verde,'right')
    })
  }
}
function mensagem(t){
  titulo('Leve uma proposta','para a equipe.',t)
  mono('MENSAGEM PARA O TIME',92,664,29,cinza,'left')
  ret(92,729,830,372,22,painel,borda)
  const linhas=['Sugiro usar o valor','depois do desconto.','Assim, só bancamos o frete','a partir de R$ 200.','Faz sentido?']
  linhas.forEach((s,i)=>revelar(t-[.1,.99,2.05,3.04,4.55][i],()=>forte(s,129,783+i*65,i===4?48:44,i===1||i===4?verde:claro,'left',753)))
}
function entrega(t){
  titulo('Regra combinada.','E a entrega?',t)
  for(const [i,[a,b]] of [['Teste os limites','R$ 199,99  /  R$ 200,00'],['Peça revisão','Confira o cálculo com cupom.'],['Avise o time','Regra validada. Testes passaram.']].entries()){
    const y=676+167*i, k=entra((t-[.97,1.85,2.85][i])/.25)
    elipse(120,y,25,25,escuro,k?verde:borda,3)
    grupo(120,y,k,0,k,()=>caminho([[-11,0],[-3,8],[12,-9]],verde,5))
    forte(a,181,y,47)
    revelar(t-[.99,1.87,2.87][i],()=>mono(b,182,y+63,34,cinza,'left',0))
  }
}
function ajuda(t){
  titulo('Chegou alguém','novo no time.',t)
  revelar(t-.12,()=>{
    mono('PERGUNTA',92,667,29,cinza,'left')
    forte('Por que depois do cupom?',92,755,54)
  })
  fio(92,843,919,843)
  revelar(t-1.64,()=>{
    mono('DECISÃO DA EQUIPE',92,913,29,cinza,'left')
    forte('Vale o que o cliente',92,995,52,verde)
    forte('realmente paga.',92,1066,52,verde)
  })
}
function fim(t){
  titulo('Antes de começar,','o que perguntaria?',t)
  const p=suave((t-2.53)/.44)
  grupo(X,857,1,0,1-p,()=>{
    caixa(0,-68,.95)
    forte('Antes ou depois do desconto?',0,115,49,claro,'center')
  })
  grupo(X,interpolar(895,865,p),1,0,p,()=>{
    mono('QUER O ARTIGO COMPLETO?',0,-124,34,claro)
    ret(-317,-49,634,126,12,verde)
    forte('Comente PLENO',0,14,62,escuro,'center')
    mono('@andredarcie.dev',0,168,32,cinza)
  })
}
const cenas={inicio,tarefa,cupom,proposta,mensagem,entrega,ajuda,fim}
export const desenhar=(id,t)=>cenas[id](t)
