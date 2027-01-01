import { c, X, claro, verde, capaEditorial, cinza, escuro, mono, texto, titulo, elipse, ret,
  caminho, cor, grupo, suave, entra, revelar, limite, interpolar } from '../../ferramentas/arte.mjs'

export const eventos = [
  ['clique',.52,560,.085],['clique',1.84,370,.1],['clique',2.16,510,.09],
  ['reenvio',1.72,320,.06],['reenvio',3.32,440,.07],['consulta',1,440,.06],
  ['corrida',2.74,380,.06],['corrida',2.84,300,.06],['duplicado',.21,320,.091],
  ['duplicado',.52,410,.094],['chave',1.68,580,.092],['chave',3.52,720,.05],
  ['indice',1.4,320,.08],['espera',2.74,363,.06],['conflito',.79,410,.085],
  ['conflito',2.05,290,.06],['retorno',1.04,460,.065],['retorno',3.31,257,.066],
  ['fim',.58,360,.08],['fim',.71,540,.07]
]

const a=X-202, b=X+202
const polaridade = id => ['clique','reenvio','consulta','corrida','duplicado'].includes(id) ? claro : verde
export const acento = polaridade
const face = (x,y,w,h,r,tom='#59636f') => {
  ret(x,y,w,h,r,'#1a2028',tom,2)
}

function certo(x,y,r,tom) {
  elipse(x,y,r,r,tom)
  caminho([[x-.43*r,y],[x-.12*r,y+.3*r],[x+.46*r,y-.32*r]],escuro,r*.16)
}
function caixa() {
  const d='#262933'
  caminho([[-52,-25],[0,-53],[52,-25],[52,30],[0,58],[-52,30],[-52,-25]],d,6)
  caminho([[-52,-25],[0,3],[52,-25]],d,6)
  caminho([[0,3],[0,58]],d,6)
  caminho([[-26,-39],[26,-11],[26,8]],d,6)
}

function recibo(x,y,s,rot,id,tom,opacidade=1,compra=0) {
  grupo(x,y,s,rot,opacidade,()=>{
    const papel = [[-153,194],[-153,-176],[-153,-202,-127,-202],[127,-202],[153,-202,153,-176],[153,194]]
    for(let i=1;i<=18;i++) papel.push([153-17*i,i%2?178:194])
    caminho(papel,escuro,4,claro)
    ret(-121,-168,242,119,14,verde)
    grupo(0,-108,.78,0,1,caixa)
    mono('PEDIDO',-116,-10,22,'#545762','left',2.5)
    texto('#'+id,-119,43,65,'#18212b','Bold','left',-3)
    if(tom===claro) certo(89,35,27,verde)
    c.setLineDash([6,8])
    caminho([[-120,92],[120,92]],'#989da1',2)
    c.setLineDash([])
    let k=0
    while(k<232) {
      const w=[3,5,2,4,7,2,3][(k+id)%7]
      ret(-117+k,117,w,27,0,'#303139')
      k+=w+3
    }
    if (compra>0) {
      grupo(0,0,1,0,compra,()=>{
        ret(-149,-38,298,206,0,claro)
        texto('1 unidade',0,4,36,escuro,'Med')
        ret(-125,58,250,90,19,verde)
        texto('Comprar',0,102,40,escuro,'Semi')
      })
    }
  })
}
function ponteiro(x,y,s) {
  grupo(x,y,s,-.15,1,()=>{
    caminho([[0,0],[0,87],[24,66],[43,103],[61,94],[42,57],[72,54]],escuro,5,claro)
  })
}
function abertura(t) {
  const p=suave((t-1.53)/.66)
  titulo('Um clique.','Dois pedidos?',t+.32)
  const y=877
  const click = Math.sin(Math.PI*limite((t-.45)/.23))
  const z=1-.045*click
  recibo(X-151*p,y-12*p,z,-.05-.115*p,841,claro,1,1-suave((t-.66)/.24))
  recibo(X+149*p,y+22*p,z,.16*p,842,claro,p)
  const r=suave((t-.49)/.58)
  if(r>0 && r<1) elipse(X+56,987,130*r,130*r,null,cor(escuro,(1-r)*.48),4)
  ponteiro(X+56+93*(1-entra(t/.54))+p*142,987+105*(1-entra(t/.54))+p*33,1.1-.14*click)
}
export const capa=()=>capaEditorial('Um clique.','Dois\npedidos?', 'Idempotência')

function chave(t) {
  titulo('Uma chave', 'por compra.',t)
  const k=entra((t-.46)/.98)
  const v=suave((t-1.9)/.8)
  const y=interpolar(810,707,v)
  for (const [i,x] of [a,b].entries()) {
    grupo(0,0,1,0,v,()=>trilho(X,y+44,x,976,(t-2.58-.25*i)/.84,verde))
    revelar(t-3.15-.23*i,()=>{
      face(x-165,939,330,153,26,'#39766e')
      mono('TENTATIVA 0'+(i+1),x,981,23,cinza)
      texto('K7F3',x,1041,53,verde,'Mono','center',2)
    })
  }
  grupo(X,y,1-.1*v,0,1,()=>{
    ret(-208,-81,416,166,83,verde)
    grupo(-87,0,.92,-.48+.48*k,1,()=>{
      elipse(-41,0,30,30,null,escuro,12)
      caminho([[-11,0],[68,0],[68,25]],escuro,12)
      caminho([[40,2],[40,22]],escuro,12)
    })
    texto('K7F3'.slice(0,Math.floor(4*k+.01)),75,0,62,escuro,'Mono','center',1)
  })
}
function indice(t) {
  titulo('A regra fica','no banco.',t)
  banco(X,732,1,verde)
  revelar(t-.07,()=>{
    face(113,892,790,233,28,'#425b61')
    mono('CREATE UNIQUE INDEX',162,949,39,verde,'left',0)
    mono('ux_pedido ON pedidos',162,1007,39,claro,'left',0)
    const cliente=entra((t-1.72)/.54),ch=entra((t-2.38)/.56)
    ret(182,1041,170*cliente,50,8,cor(verde,.15))
    ret(391,1041,137*ch,50,8,cor(verde,.15))
    mono('(cliente, chave);',162,1068,39,claro,'left',0)
  })
}
function inserir(t,confirmando) {
  const tempo=confirmando?t+4.43:t
  const confirma=confirmando?entra((t-.34)/.56):0
  const conflito=confirmando?entra((t-1.52)/.51):0
  if(confirmando) titulo('Um conflito.', 'Um só pedido.',t)
  else titulo('Uma operação','atômica.',t)
  for(const [i,x] of [a,b].entries()) {
    const estado = i ? (conflito?'conflito':tempo>3.03?'aguarda':'insere') : (confirma?'confirmou':'insere')
    const tom = i && tempo>3.03 ? '#f3eadb' : verde
    trilho(x,781,X,897,(tempo-1.76-.31*i)/1.06,tom)
    face(x-171,628,342,153,24,cor(tom,.52))
    mono((i?'B':'A')+'   INSERT',x,673,30,claro)
    texto(estado,x,731,42,tom,'Semi','center',-1)
    if(i && tempo>3.03 && !conflito) {
      const p=(tempo*1.25)%1
      elipse(x+117,730,9+p*10,9+p*10,null,cor(tom,1-p),3)
    }
  }
  ret(X-243,866,486,83,41,'#153636',verde,2)
  mono('UNIQUE (cliente, chave)',X,907,30,verde,'center',-.6)
  trilho(X,951,X,1047,confirmando?t/.69:0,verde)
  if (!confirmando) {
    revelar(t-.45,()=>mono('cliente 27   /   chave K7F3',X,1071,33,claro))
  } else {
    revelar(t-.28,()=>{
      ret(X-224,1029,448,97,21,verde)
      certo(X-164,1077,28,verde)
      texto('Pedido #841',X+35,1075,46,escuro,'Semi','center',-1.6)
    })
  }
}
function retorno(t) {
  titulo('Mesma chave.', 'E os dados?',t)
  const itens=[
    [0,'1 unidade','Mesmos dados','Devolve #841',verde],
    [2.36,'2 unidades','Dados diferentes','Rejeita',claro]
  ]
  mono('K7F3   /   ORIGINAL COM 1 UNIDADE',X,643,27,cinza)
  for (const [i,[delay,quantidade,rotulo,resultado,tom]] of itens.entries()) {
    const y=792+i*218
    revelar(t-delay,()=>{
      face(109,y-89,798,178,26,cor(tom,.42))
      ret(142,y-53,106,106,18,tom)
      grupo(195,y,.64,0,1,caixa)
      texto(rotulo,280,y-29,32,cinza,'Med','left',-.8)
      texto(quantidade,280,y+24,43,claro,'Semi','left',-1.7)
      revelar(t-delay-.52,()=>texto(resultado,869,y,42,tom,'Semi','right',-1.6))
    })
  }
}
function fim(t) {
  titulo('Duas tentativas.', 'Um só pedido.',t)
  mono('Idempotência',90,589,34,claro,'left')
  const p=suave((t-.12)/.67)
  recibo(X-149*(1-p),869,1+.12*p,-.15+.06*p,841,verde)
  recibo(X+149*(1-p),869,1,.15-.24*p,841,verde,1-p)
  const v=entra((t-.69)/.51)
  grupo(X+132,984,v,0,v,()=>{
    elipse(0,0,71,71,escuro)
    certo(0,0,63,verde)
  })
}
const cenas={clique:abertura,reenvio,consulta,corrida,duplicado,chave,indice,
  espera:t=>inserir(t,false), conflito:t=>inserir(t,true), retorno, fim}
export function desenhar(id,t) { cenas[id](t) }

function trilho(x1,y1,x2,y2,p,tom,aceso=true) {
  const m=(y1+y2)/2
  const pts=[[x1,y1],[x1,m,x2,m,x2,y2]]
  caminho(pts,aceso?cor(tom,.34):'#425161',3)
  if(p<=0 || p>=1) return
  const pos = k => [interpolar(x1,x2,suave(k)),y1+(y2-y1)*(1.5*k-1.5*k*k+k**3)]
  const [x,y]=pos(p)
  elipse(x,y,9,9,tom)
}
function servidor(x,y,id,atividade,tom=claro) {
  grupo(x,y,1,0,1,()=>{
    for (const i of [-1,1]) {
      const cy=i*26
      face(-92,cy-22,184,42,10,atividade>.5?cor(tom,.68):'#505e70')
      elipse(-65,cy,6,6,atividade>.5?tom:'#7d8d9b')
      for(let j=0;j<5;j++) caminho([[25+10*j,cy-6],[25+10*j,cy+6]],'#70818f',3)
    }
    texto('Instância '+id,0,94,35,claro,'Med','center',-1)
  })
}
function banco(x,y,escala,tom,pulso=0) {
  grupo(x,y,escala,0,1,()=>{
    for(let i=2;i>=0;i--) {
      const h=i*49-64
      const g='#1a2028'
      caminho([[-132,h],[-132,h+39],[-132,h+87,132,h+87,132,h+39],[132,h]],'#687583',2,g)
      elipse(0,h,132,36,'#252e39',i===0?tom:'#5c6d80',2+2*pulso)
      elipse(90,h+46,4,4,tom)
      elipse(75,h+49,4,4,tom)
    }
  })
}
function chamada(x,y,tag,rota,tom,escala=1) {
  grupo(x,y,escala,0,1,()=>{
    face(-191,-45,382,90,20,cor(tom,.6))
    mono(tag,-158,0,32,tom,'left',0)
    mono(rota,153,0,31,claro,'right',0)
  })
}
function reenvio(t) {
  titulo('Uma compra.', 'Duas tentativas.',t)
  const repetiu=suave((t-1.36)/.46)
  trilho(X,720,a,958,limite((t-.14)/.95),claro)
  trilho(X,720,b,958,limite((t-1.8)/1.46),claro,repetiu>.5)
  chamada(X,683,'POST','/pedidos',claro,1+.035*Math.sin(Math.PI*repetiu))
  servidor(a,1003,'A',entra((t-.93)/.3))
  servidor(b,1003,'B',entra((t-3.13)/.3))
  const ang=Math.min(t*4,Math.PI*2)
  grupo(X,850,1,0,1-repetiu,()=>{
    elipse(0,0,42,42,escuro,'#6d798a',2)
    caminho([[0,-22],[0,0],[18*Math.sin(ang),-18*Math.cos(ang)]],claro,4)
  })
  revelar(t-1.59,()=>{
    ret(X-96,815,192,65,30,'#1c2326','#717976',2)
    mono('reenvio',X,848,28,claro)
  })
}
function consulta(t) {
  titulo('O pedido','já existe?',t)
  for (const [i,x] of [a,b].entries()) {
    servidor(x,667,i?'B':'A',1)
    trilho(x,802,X,988,limite((t-1.06-.11*i)/1.62),claro)
    revelar(t-.49-.08*i,()=>{
      ret(x-80,794,160,61,16,'#1c2426','#6e787b')
      mono('GET',x,824,32,claro)
    })
  }
  banco(X,1018,.91,claro,Math.sin(Math.PI*limite((t-2.44)/.85)))
  mono('SELECT',X,1066,25,claro)
}

function corrida(t) {
  titulo('Duas leituras.', 'Nenhuma reserva.',t)
  const x0=211, x1=851, leitura=394, gravacao=746
  const pos=interpolar(x0,gravacao-55,suave(t/3.3))
  const zona=entra((t-1.15)/.65)
  ret(leitura,676,(gravacao-leitura)*zona,357,8,cor(claro,.065))
  for(const x of [leitura,gravacao]) {
    c.setLineDash([5,10])
    caminho([[x,666],[x,1040]],'#6a7480',2)
    c.setLineDash([])
  }
  mono('GET',leitura,634,32,claro)
  mono('INSERT',gravacao,634,32,cinza)
  for(const [i,y] of [766,940].entries()) {
    face(104,y-43,84,86,21)
    texto(i?'B':'A',146,y,40,claro,'Semi')
    caminho([[x0,y],[x1,y]],'#4c5866',3)
    caminho([[x1-16,y-13],[x1,y],[x1-16,y+13]],'#657380',3)
    caminho([[x0,y],[pos,y]],claro,4)
    elipse(leitura,y,12,12,pos>=leitura?claro:escuro,claro,3)
    elipse(gravacao,y,12,12,escuro,'#7f8d9c',3)
    elipse(pos,y,6,6,claro)
    revelar(t-2.49-i*.12,()=>{
      ret(461,y-36,178,72,17,'#202728','#7f8787')
      mono('vazio',550,y,33,claro)
    })
  }
  revelar(t-1.58,()=>{
    caminho([[leitura,1054],[leitura,1072],[gravacao,1072],[gravacao,1054]],claro,2)
    texto('Condição de corrida',(leitura+gravacao)/2,1113,32,claro,'Med','center',-.6)
  })
}
function duplicado(t) {
  titulo('Sem índice único.', 'Dois pedidos.',t)
  for (const [i,x] of [a,b].entries()) {
    const v=entra((t-.03-.29*i)/.57)
    mono('INSTÂNCIA '+(i?'B':'A'),x,650,27,cinza)
    trilho(x,692,x,882,(t-i*.26)/.45,claro)
    recibo(x,interpolar(801,947,v),v*.83,(i?1:-1)*v*.07,841+i,claro,v)
  }
}
