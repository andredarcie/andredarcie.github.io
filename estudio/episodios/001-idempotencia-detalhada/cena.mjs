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
const polaridade = id => ['clique','objetivo','reenvio','incerteza','memoria','consulta','corrida','passos','duplicado','janela','limite'].includes(id) ? claro : verde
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
  titulo('Índice único','no PostgreSQL.',t)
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
const cenas={objetivo,incerteza,memoria,passos,janela,exemplar,par,desfazer,sql,buscar,limite:cartao,pagamento,clique:abertura,reenvio,consulta,corrida,duplicado,chave,indice,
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

function livro(x,y,tom) {
  grupo(x,y,1,0,1,()=>{
    ret(-62,-85,124,170,8,'#1e252e',tom,3)
    caminho([[-40,-84],[-40,84]],tom,2)
    for(let i=0;i<3;i++) caminho([[-20,-47+i*14],[i===2?9:41,-47+i*14]],tom,3)
    caminho([[-61,62],[61,62]],tom,2)
  })
}
function objetivo(t) {
  titulo('O mesmo livro.', 'Qual é a intenção?',t)
  const p=suave((t-2.25)/.72)
  livro(X-203*p,805,claro)
  revelar(t-2.72,()=>{
    livro(b,805,claro)
    caminho([[X,667],[X,1080]],'#424b55',2)
    texto('Nova compra',a,973,43,claro)
    mono('OUTRO EXEMPLAR',a,1045,24,claro)
  })
  revelar(t-4.1,()=>{
    texto('Reenvio',b,973,43,claro)
    mono('MESMA COMPRA',b,1045,24,claro)
  })
}
function incerteza(t) {
  titulo('Sem resposta.', 'E o pedido?',t)
  for(const [i,x] of [a,b].entries()){
    texto(i?'Servidor':'Aplicativo',x,676,40,claro)
    caminho([[x,730],[x,1110]],'#495565',2)
  }
  const seta=(de,ate,y,p,tom)=>{
    if(p<=0)return
    const x=interpolar(de,ate,entra(p)),d=Math.sign(ate-de)*16
    caminho([[de,y],[x,y]],tom,3)
    caminho([[x-d,y-12],[x,y],[x-d,y+12]],tom,3)
  }
  mono('POST',X,756,28,cinza)
  seta(a,b,797,t/.85,claro)
  revelar(t-1,()=>{face(b-148,838,296,76,16);mono('Pedido #841',b,876,32,claro)})
  seta(b,X,984,(t-1.7)/.8,claro)
  revelar(t-2.35,()=>{
    for(const k of [-1,1]) caminho([[X-12,984+k*12],[X+12,984-k*12]],claro,4)
    mono('resposta perdida',X,1063,29,claro)
  })
}
function memoria(t) {
  titulo('Uma trava local.', 'Duas memórias.',t)
  for(const [i,x] of [a,b].entries()){
    revelar(t-i*2.45,()=>{
      ret(x-170,643,340,451,24,null,'#424c57')
      servidor(x,756,i?'B':'A',1)
      mono(i?'LIVRE':'EM USO',x,984,32,i?claro:claro)
      mono(i?'pode gravar':'trava local',x,1037,26,cinza)
    })
  }
}
function lista(t,tom,linhas){
  for(const [i,[tempo,nome,valor,corValor=tom]] of linhas.entries()){
    const y=714+i*154
    revelar(t-tempo,()=>{
      mono(String(i+1).padStart(2,'0'),114,y,27,cinza,'left')
      texto(nome,192,y,39,claro,'Med','left',-1,399)
      mono(valor,900,y,33,corValor,'right',0)
      caminho([[114,y+66],[901,y+66]],'#353e48',2)
    })
  }
}
function passos(t){
  titulo('Antes de gravar,','os dois leem.',t)
  lista(t,claro,[[0,'A consulta','vazio'],[2.95,'B consulta','vazio'],[5.1,'Pedidos gravados','0',claro]])
}
function janela(t){
  titulo('Condição','de corrida.',t)
  const p=suave((t-3.15)/1.48)
  const x=interpolar(818,604,p)
  mono('A',126,760,35,claro)
  mono('B',126,955,35,claro)
  for(const y of [760,955]) caminho([[183,y],[890,y]],'#526070',3)
  for(const [xx,y,tag] of [[304,760,'SELECT'],[x,760,'INSERT'],[(304+x)/2,955,'SELECT']]){
    elipse(xx,y,10,10,claro)
    mono(tag,xx,y-53,30,claro)
  }
  caminho([[304,798],[304,818],[x,818],[x,798]],claro,2)
  revelar(t-4.2,()=>texto('B ainda consegue ler antes.',X,1081,42,claro))
}
function exemplar(t) {
  titulo('Nova compra.', 'Nova chave.',t)
  for(const [i,x] of [a,b].entries()){
    revelar(t-i*1.64,()=>{
      mono('COMPRA 0'+(i+1),x,685,26,cinza)
      livro(x,850,claro)
      face(x-141,992,282,92,16)
      mono(i?'M2A9':'K7F3',x,1038,46,verde)
    })
  }
}
function par(t) {
  titulo('O que precisa','ser único?',t)
  for(const [i,[cliente,chave,resultado,tom]] of [
    ['CLIENTE','CHAVE','RESULTADO',cinza],['27','K7F3','cria',verde],
    ['27','K7F3','conflito',claro],['38','K7F3','cria',verde]
  ].entries()){
    revelar(t-[0,.45,2.65,5.2][i],()=>{
      const y=694+116*i
      if(i===2)ret(108,y-49,799,99,10,cor(claro,.075))
      for(const [j,v] of [cliente,chave,resultado].entries())mono(v,[240,490,763][j],y,i?39:27,i&&j<2?claro:tom)
      if(!i)caminho([[115,746],[900,746]],'#485360',2)
    })
  }
}
function desfazer(t){
  titulo('E se A falhar?', 'B pode inserir.',t)
  lista(t,verde,[[0,'A desfaz','ROLLBACK',claro],[2.45,'Chave K7F3','livre'],[4.24,'B insere','confirmado']])
}
function codigo(t,linhas,resultado){
  face(107,651,802,340,20)
  for(const [i,linha] of linhas.entries()){
    revelar(t-.31*i,()=>mono(linha,143,704+i*(linhas.length===5?60:73),32,(linha.includes('CONFLICT')||linha.includes('NOTHING')||linha.includes('WHERE'))?verde:claro,'left',-.5))
  }
  revelar(t-2.95,()=>texto(resultado,X,1087,40,verde))
}
function sql(t){
  titulo('A confirmou.', 'E a tentativa B?',t)
  codigo(t,['INSERT INTO pedidos','  (cliente, chave, quantidade)', 'VALUES (27, \'K7F3\', 1)','ON CONFLICT (cliente, chave)','DO NOTHING RETURNING id;'],'Nenhuma linha inserida por B.')
}
function buscar(t){
  titulo('Nova consulta','após o conflito.',t)
  mono('READ COMMITTED',X,606,25,cinza)
  codigo(t,['SELECT id, quantidade','FROM pedidos','WHERE cliente = 27',"  AND chave = 'K7F3';"],'Pedido #841    ·    1 unidade')
}
function cartao(t){
  titulo('Um pedido.', 'Duas cobranças?',t)
  banco(X,732,.82,verde)
  mono('PEDIDO #841',X,872,30,verde)
  for(const [i,x] of [a,b].entries()){
    const p=t-2.7-i*1.4
    trilho(X,902,x,1006,p/.72,claro)
    revelar(p-.55,()=>{
      face(x-155,986,310,129,19)
      mono('COBRANÇA 0'+(i+1),x,1023,24,cinza)
      texto('R$ 60,00',x,1075,43,claro)
    })
  }
}
function pagamento(t){
  titulo('Pagamento','idempotente.',t)
  for(const [i,x] of [a,b].entries()){
    const p=t-.75-i*1.8
    revelar(p,()=>{
      mono('TENTATIVA 0'+(i+1),x,688,26,cinza)
      face(x-160,746,320,98,16)
      mono('PG-841',x,795,40,verde)
    })
    trilho(x,844,X,995,(p-.48)/1.18,verde)
  }
  revelar(t-4,()=>{
    ret(X-295,993,590,102,19,'#1c302c',verde)
    texto('1 cobrança de R$ 60,00',X,1044,42,verde)
  })
}
