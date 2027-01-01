import path from 'node:path'
import fs from 'node:fs'
import { nome, pasta, raiz, salvar } from './base.mjs'
if (!process.argv[2]) throw Error('Use npm run novo -- 002-outbox')
if (fs.existsSync(pasta)) throw Error('O episódio '+nome+' já existe. Escolha outro identificador.')
const titulo = process.argv.slice(3).join(' ') || nome.slice(4).replaceAll('-',' ')
const modelo = {
  titulo, tema:titulo, serie:'Design de sistemas', numero:nome.slice(0,3).replace(/^0(?=\d\d)/,''),
  voz:{ motor:'omnivoice', perfil:'Minha voz', speed:1.5 },
  musica:'audio/musica.wav', musicaVolume:.15,
  falas:[
    {id:'falha', texto:'O que aconteceu com o pedido do cliente?', chamada:['Pedido recebido.', 'E a confirmação?'], fluxo:['Cliente','Serviço','Evento'], pausa:.26},
    {id:'causa', texto:'O serviço gravou o pedido, mas caiu antes de enviar a mensagem.', chamada:['Uma falha', 'entre duas escritas.'], fluxo:['Gravação','Falha','Fila vazia'], pausa:.19},
    {id:'regra', texto:'Grave o pedido e a mensagem na mesma transação.', chamada:['Uma transação.', 'Duas escritas.'], fluxo:['Pedido','Transação','Outbox'], solucao:true, pausa:.17},
    {id:'limite', texto:'Outro processo envia a mensagem depois. Se ele repetir o envio, o consumidor precisa reconhecer a duplicata.', chamada:['O envio ainda', 'pode se repetir.'], fluxo:['Outbox','Fila','Consumidor'], solucao:true, pausa:.78}
  ]
}
fs.mkdirSync(pasta)
salvar(path.join(pasta,'narracao.json'),modelo)
fs.copyFileSync(path.join(raiz,'modelo','cena.mjs'),path.join(pasta,'cena.mjs'))
console.log('Criado em',pasta,'\nPersonalize as falas, os fluxos e as cenas do exemplo de Outbox.')
