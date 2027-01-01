// Os cortes manuais são contagens acumuladas de palavras. Sem cortes, use orações curtas.
function dividir(palavras) {
  const cortes = []
  let ini = 0
  for (let i = 0; i < palavras.length; i++) {
    const restantes = palavras.length - i - 1
    const frase = palavras.slice(ini, i+1).join(' ')
    if (restantes >= 2 && (/[.!?]$/.test(frase) ||
      (frase.length > 20 && /,$/.test(frase)) || frase.length >= 36 || i-ini >= 6)) {
      cortes.push(i+1)
      ini = i+1
    }
  }
  return cortes
}
export function legendar(fala, tomada, inicio) {
  const palavras = (fala.legenda || fala.texto).trim().split(/\s+/)
  const marcacoes = tomada.palavras
  if (!marcacoes.length) throw Error('Transcrição sem tempos em '+fala.id)
  const tempos = palavras.map((p,i) => inicio + marcacoes[Math.round(i*(marcacoes.length-1)/Math.max(1,palavras.length-1))].t)
  const cortes = [0, ...(fala.cortes || dividir(palavras)), palavras.length]
  const fim = inicio + tomada.dur + Math.min(0.14, fala.pausa ?? 0.18)
  return cortes.slice(1).map((ate,i) => {
    const de = cortes[i]
    if (ate <= de || ate > palavras.length) throw Error('Corte inválido em '+fala.id)
    return {ini:tempos[de],fim:tempos[ate] ?? fim, palavras:palavras.slice(de,ate), tempos:tempos.slice(de,ate)}
  })
}
export function srt(legendas) {
  const tempo = s => new Date(Math.round(s*1000)).toISOString().slice(11,23).replace('.',',')
  return legendas.map((l,i)=>[i+1,tempo(l.ini)+' --> '+tempo(l.fim),l.palavras.join(' '),''].join('\n')).join('\n')
}
