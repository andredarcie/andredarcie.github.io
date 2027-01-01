// Revisão de áudio (skill audio-review). Não "ouve": mede. Procura o que costuma sair estranho em voz
// gerada e em mixagens, e diz o que consertar.
//
//   node revisar.mjs <pasta-do-video> [--mix=arquivo] [--tl=arquivo.json] [--nivelar] [--alvo=-16]
//   node revisar.mjs <arquivo.wav|.mp4> [...]        (avulso: checagens técnicas + transcrição)
//
// Pasta de vídeo = tem narracao.json (falas: id, texto [falado], legenda opcional) e audio/<id>.wav.
// Saída: <pasta>/revisao-audio.md e revisao-audio.json; código de saída 1 se houver problema.
// --nivelar: põe todas as falas no mesmo volume (cópia das originais em audio/antes-review/).
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';

const API = process.env.VOICE_API || 'http://localhost:3900';
const arg = (k, d) => { const a = process.argv.find(x => x.startsWith(`--${k}=`)); return a ? a.slice(k.length + 3) : d; };
const flag = (k) => process.argv.includes(`--${k}`);
const alvo = +arg('alvo', -16);
const alvos = process.argv.slice(2).filter(a => !a.startsWith('--'));
if (!alvos.length) { console.log('uso: node revisar.mjs <pasta|arquivo> [--mix=] [--tl=] [--nivelar] [--alvo=-16]'); process.exit(2); }

// ---------------------------------------------------------------- medições (ffmpeg)
const ff = (args) => spawnSync('ffmpeg', ['-hide_banner', '-nostats', ...args], { encoding: 'utf8', maxBuffer: 1e9 }).stderr;
const dur = (f) => +spawnSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f], { encoding: 'utf8' }).stdout.trim();
function loud(f, extra = '') {
  const r = ff(['-i', f, '-af', `${extra}ebur128=peak=true`, '-f', 'null', '-']);
  const last = (re) => { const m = [...r.matchAll(re)]; return m.length ? +m[m.length - 1][1] : NaN; };
  const M = [...r.matchAll(/t:\s*([\d.]+)\s+.*?M:\s*(-?[\d.]+)\s+S:\s*(-?[\d.]+).*?FTPK:\s*(-?[\d.inf]+)\s+(-?[\d.inf]+)/g)]
    .map(m => ({ t: +m[1], M: +m[2], pk: Math.max(+m[4] || -99, +m[5] || -99) }));
  return { I: last(/I:\s+(-?[\d.]+) LUFS/g), LRA: last(/LRA:\s+([\d.]+) LU/g), pico: last(/Peak:\s+(-?[\d.inf]+) dBFS/g), M };
}
function silencios(f, db = -42, d = .45) {
  const r = ff(['-i', f, '-af', `silencedetect=n=${db}dB:d=${d}`, '-f', 'null', '-']);
  const s = [...r.matchAll(/silence_start: (-?[\d.]+)/g)].map(m => +m[1]), e = [...r.matchAll(/silence_end: ([\d.]+) \| silence_duration: ([\d.]+)/g)].map(m => [+m[1], +m[2]]);
  return s.map((a, i) => ({ ini: Math.max(0, a), fim: e[i]?.[0] ?? dur(f), d: e[i]?.[1] ?? dur(f) - a }));
}
function agudos(f) {   // estalo/chiado: energia acima de 5 kHz muito acima do normal daquela voz (janelas de 40 ms)
  const r = ff(['-i', f, '-af', 'highpass=f=5000,aresample=24000,asetnsamples=960,astats=metadata=1:reset=1,ametadata=print:key=lavfi.astats.Overall.RMS_level', '-f', 'null', '-']);
  const v = [...r.matchAll(/RMS_level=(-?[\d.inf]+)/g)].map(m => (isFinite(+m[1]) ? +m[1] : -120));
  const ord = v.filter(x => x > -90).sort((a, b) => a - b); if (ord.length < 10) return [];
  const p95 = ord[Math.floor(ord.length * .95)];
  return v.map((x, i) => [i * .04, x - p95]).filter(([, x]) => x > 8).map(([t, x]) => ({ t, db: x }));
}
function cortes(f) {   // descontinuidade de amostra (clique digital): salto entre amostras vizinhas muito acima do normal
  const r = spawnSync('ffmpeg', ['-v', 'error', '-i', f, '-ac', '1', '-ar', '24000', '-f', 's16le', '-'], { maxBuffer: 1e9 });
  const b = r.stdout, n = b.length >> 1; if (n < 100) return [];
  const d = new Float32Array(n - 1); for (let i = 1; i < n; i++) d[i - 1] = Math.abs(b.readInt16LE(i * 2) - b.readInt16LE(i * 2 - 2));
  const s = Float32Array.from(d).sort(), lim = Math.max(6000, s[Math.floor(s.length * .9995)] * 2.2);
  const out = []; for (let i = 0; i < d.length; i++) if (d[i] > lim) { out.push(+(i / 24000).toFixed(2)); i += 2400; }
  return out;
}

// ---------------------------------------------------------------- transcrição e comparação
async function transcreve(f, lingua = 'pt') {
  const chave = createHash('sha256').update(lingua).update(fs.readFileSync(f)).digest('hex');
  const cache = path.join(path.dirname(f), '.transcricoes', chave + '.json');
  if (fs.existsSync(cache)) return JSON.parse(fs.readFileSync(cache, 'utf8'));
  for (let i = 0; ; i++) {
    try {
      const tr = await pedirTranscricao(f, lingua);
      fs.mkdirSync(path.dirname(cache), { recursive:true });
      fs.writeFileSync(cache, JSON.stringify(tr));
      return tr;
    } catch (e) {
      if (i >= 2) throw e;
      await new Promise(done => setTimeout(done, 1200));
    }
  }
}
async function pedirTranscricao(f, lingua) {
  const body = new FormData();
  body.set('file', new Blob([fs.readFileSync(f)], { type: 'audio/wav' }), path.basename(f));
  body.set('language', lingua); body.set('response_format', 'verbose_json'); body.append('timestamp_granularities[]', 'word');
  const r = await fetch(`${API}/v1/audio/transcriptions`, { method: 'POST', headers: {connection:'close'}, body });
  if (!r.ok) throw new Error(`transcrição ${r.status}`);
  const j = await r.json();
  const words = j.words?.length ? j.words : (j.segments || []).flatMap(s => s.words || []);
  return { texto: j.text ?? '', palavras: words.map(w => ({ p: w.word.trim(), t: +w.start, fim: +w.end })) };
}
const UN = ['zero', 'um', 'dois', 'três', 'quatro', 'cinco', 'seis', 'sete', 'oito', 'nove', 'dez', 'onze', 'doze', 'treze', 'quatorze', 'quinze', 'dezesseis', 'dezessete', 'dezoito', 'dezenove'];
const DZ = ['', '', 'vinte', 'trinta', 'quarenta', 'cinquenta', 'sessenta', 'setenta', 'oitenta', 'noventa'];
const CT = ['', 'cento', 'duzentos', 'trezentos', 'quatrocentos', 'quinhentos', 'seiscentos', 'setecentos', 'oitocentos', 'novecentos'];
function extenso(n) {
  if (n < 20) return UN[n];
  if (n < 100) return DZ[Math.floor(n / 10)] + (n % 10 ? ' e ' + UN[n % 10] : '');
  if (n === 100) return 'cem';
  if (n < 1000) return CT[Math.floor(n / 100)] + (n % 100 ? ' e ' + extenso(n % 100) : '');
  if (n < 1e6) { const m = Math.floor(n / 1000), r = n % 1000; return (m === 1 ? 'mil' : extenso(m) + ' mil') + (r ? (r < 100 || r % 100 === 0 ? ' e ' : ' ') + extenso(r) : ''); }
  if (n < 1e9) { const m = Math.floor(n / 1e6), r = n % 1e6; return (m === 1 ? 'um milhão' : extenso(m) + ' milhões') + (r ? ' ' + extenso(r) : ''); }
  return String(n);
}
const semAcento = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
function tokens(s) {
  s = s.toLowerCase().replace(/(\d)[ .](?=\d{3}\b)/g, '$1').replace(/(\d+)%/g, '$1 por cento');
  s = s.replace(/\d+/g, (d) => ' ' + extenso(+d) + ' ');
  return semAcento(s).replace(/[-–—]/g, ' ').replace(/[^a-z0-9 ]+/g, ' ').split(/\s+/).filter(Boolean);
}
function distChar(a, b) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[a.length][b.length];
}
const parecido = (a, b) => a === b || (a.length >= 5 && b.length >= 5 && distChar(a, b) <= 1);
const FUNCAO = new Set('a o e de do da dos das em no na nos nas um uma uns umas com por para pra que se ao aos as os eh e'.split(' '));
// alinha esperado × ouvido por palavras; devolve trechos que não batem
function compara(esp, ouv, textoOuvido) {
  // as palavras vêm do texto inteiro (o reconhecedor às vezes parte "999.999" em duas palavras);
  // o tempo de cada uma vem das palavras com marcação, por proporção quando a contagem não bate
  const E = tokens(esp), porPalavra = ouv.flatMap(w => tokens(w.p).map(k => ({ k, t: w.t })));
  const inteiro = tokens(textoOuvido ?? ouv.map(w => w.p).join(' '));
  const O = inteiro.map((k, i) => ({ k, t: porPalavra[Math.min(porPalavra.length - 1, Math.round(i * porPalavra.length / Math.max(1, inteiro.length)))]?.t ?? 0 }));
  const n = E.length, m = O.length, D = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(0));
  for (let i = 0; i <= n; i++) D[i][0] = i; for (let j = 0; j <= m; j++) D[0][j] = j;
  for (let i = 1; i <= n; i++) for (let j = 1; j <= m; j++) D[i][j] = Math.min(D[i - 1][j] + 1, D[i][j - 1] + 1, D[i - 1][j - 1] + (parecido(E[i - 1], O[j - 1].k) ? 0 : 1));
  const ops = []; let i = n, j = m;
  while (i > 0 || j > 0) {
    if (i > 0 && j > 0 && D[i][j] === D[i - 1][j - 1] + (parecido(E[i - 1], O[j - 1].k) ? 0 : 1)) { ops.push([parecido(E[i - 1], O[j - 1].k) ? '=' : '~', E[i - 1], O[j - 1].k, O[j - 1].t]); i--; j--; }
    else if (i > 0 && D[i][j] === D[i - 1][j] + 1) { ops.push(['-', E[i - 1], null, O[Math.min(j, m - 1)]?.t]); i--; }
    else { ops.push(['+', null, O[j - 1].k, O[j - 1].t]); j--; }
  }
  ops.reverse();
  const trechos = []; let cur = null;
  for (const o of ops) {
    if (o[0] === '=') { if (cur) { trechos.push(cur); cur = null; } continue; }
    cur ||= { esperado: [], ouvido: [], t: o[3] }; if (o[1]) cur.esperado.push(o[1]); if (o[2]) cur.ouvido.push(o[2]);
  }
  if (cur) trechos.push(cur);
  const acerto = 1 - D[n][m] / Math.max(1, n);
  // grave: palavra de conteúdo faltando/trocada; leve: só palavrinhas de função
  for (const t of trechos) t.grave = t.esperado.some(w => !FUNCAO.has(w)) || t.ouvido.some(w => !FUNCAO.has(w) && t.esperado.length === 0 && w.length > 3);
  return { acerto, trechos, esperado: E.join(' ') };
}
const mmss = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const mediana = (a) => { const s = [...a].sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };

// ---------------------------------------------------------------- revisão
async function revisa(alvoArg) {
  const ehPasta = fs.statSync(alvoArg).isDirectory();
  const pasta = ehPasta ? alvoArg : path.dirname(alvoArg);
  const P = []; const add = (nivel, onde, oque, conserto) => P.push({ nivel, onde, oque, conserto });
  const rel = { alvo: alvoArg, falas: [], mix: null };
  let saude = false;
  try {
    const resposta = await fetch(`${API}/health`, { headers:{ connection:'close' } });
    saude = resposta.ok && (await resposta.json()).status === 'ok';
  } catch { saude = false; }
  if (!saude) throw Error('Abra o VoiceStudio e repita a revisão para transcrever as falas.');

  const nPath = path.join(pasta, 'narracao.json');
  const N = ehPasta && fs.existsSync(nPath) ? JSON.parse(fs.readFileSync(nPath, 'utf8')) : null;
  const tlPath = arg('tl', ['saida-tl.json', 'saida/tl.json', 'tl.json'].map(f => path.join(pasta, f)).find(f => fs.existsSync(f)));
  const TL = tlPath && fs.existsSync(tlPath) ? JSON.parse(fs.readFileSync(tlPath, 'utf8')) : null;

  // ---- falas
  if (N) {
    for (const f of N.falas) {
      const wav = path.join(pasta, 'audio', `${f.id}.wav`);
      if (!fs.existsSync(wav)) { add('problema', f.id, 'fala sem áudio gerado', 'gerar a voz (voz.mjs --continua)'); continue; }
      const L = loud(wav), d = dur(wav), sil = silencios(wav), ag = agudos(wav), ct = cortes(wav);
      const palavras = tokens(f.texto).length;
      const r = { id: f.id, I: L.I, pico: L.pico, dur: d, pps: palavras / d, sil, agudos: ag, cortes: ct };
      if (saude) { const tr = await transcreve(wav); Object.assign(r, { palavras:tr.palavras, ouvido: tr.texto }, compara(f.texto, tr.palavras, tr.texto)); }
      rel.falas.push(r);
    }
    const mI = mediana(rel.falas.map(r => r.I)), mP = mediana(rel.falas.map(r => r.pps));
    for (const r of rel.falas) {
      const ini = TL?.[r.id]?.[0], quando = (t) => (ini != null ? `${mmss(ini + t)} no vídeo, ` : '') + `${t.toFixed(1)} s da fala`;
      for (const t of r.trechos || []) if (t.grave) add('problema', r.id, `palavra errada/engolida em ${quando(t.t ?? 0)}: esperado "${t.esperado.join(' ') || '∅'}", saiu "${t.ouvido.join(' ') || '∅'}"`, 'regerar a fala (ver SKILL.md: semente nova; se repetir, reescrever o trecho ou grafia fonética + legenda)');
      if (r.acerto != null && r.acerto < .85 && !(r.trechos || []).some(t => t.grave)) add('aviso', r.id, `transcrição só ${(r.acerto * 100).toFixed(0)}% igual ao texto`, 'conferir o trecho');
      if (Math.abs(r.I - mI) > 1.5) add('aviso', r.id, `volume ${r.I.toFixed(1)} LUFS (mediana ${mI.toFixed(1)}): ${(r.I - mI > 0 ? 'mais alta' : 'mais baixa')} ${Math.abs(r.I - mI).toFixed(1)} dB`, 'nivelar (--nivelar)');
      if (r.pico > -.5) add('problema', r.id, `pico ${r.pico} dBFS: risco de distorção`, 'nivelar (--nivelar) ou regerar');
      if (Math.abs(r.pps / mP - 1) > .22 && r.dur > 2.5) add('aviso', r.id, `ritmo ${r.pps.toFixed(2)} palavras/s (mediana ${mP.toFixed(2)}): ${r.pps > mP ? 'corrida' : 'arrastada'}`, 'regerar ou ajustar speed da fala');
      for (const s of r.sil) if (s.ini > .05 && s.fim < r.dur - .05) add('aviso', r.id, `pausa de ${s.d.toFixed(2)} s no meio, em ${quando(s.ini)}`, 'ouvir; se for palavra sumida, regerar');
      for (const a of r.agudos) add('problema', r.id, `chiado/estalo agudo em ${quando(a.t)} (+${a.db.toFixed(0)} dB acima do normal da voz)`, 'regerar a fala (semente nova)');
      for (const t of r.cortes) add('problema', r.id, `clique digital (descontinuidade) em ${quando(t)}`, 'regerar ou cortar com fade de 5 ms');
    }
  }

  // ---- trilha e efeitos (stems), se existirem
  if (N && rel.falas.length && !flag('falas')) {
    const vozI = mediana(rel.falas.map(r => r.I));
    const mus = N.musica && path.join(pasta, N.musica);
    if (mus && fs.existsSync(mus)) {
      const vol = N.musicaVolume ?? .16, Lm = loud(mus, `volume=${vol},`);
      const gap = vozI - Lm.I; rel.musica = { I: Lm.I, gap };
      if (gap > 21) add('aviso', 'música', `trilha ${gap.toFixed(0)} dB abaixo da voz: quase não se ouve`, `subir musicaVolume de ${vol} para ~${(vol * 10 ** ((gap - 17) / 20)).toFixed(2)}`);
      if (gap < 12) add('problema', 'música', `trilha só ${gap.toFixed(0)} dB abaixo da voz: compete com a narração`, `baixar musicaVolume de ${vol} para ~${(vol * 10 ** ((gap - 17) / 20)).toFixed(2)}`);
    }
    const fx = path.join(pasta, 'audio', 'efeitos.wav');
    if (fs.existsSync(fx)) { const Lf = loud(fx); const maxM = Math.max(...Lf.M.map(m => m.M)); rel.efeitos = { maxM }; if (maxM > vozI + 2) add('aviso', 'efeitos', `efeito mais alto (${maxM.toFixed(0)} LUFS momentâneo) passa da voz (${vozI.toFixed(0)})`, 'baixar o efeito mais forte'); }
  }

  // ---- mixagem final (ou o arquivo avulso)
  const mix = !ehPasta ? alvoArg : arg('mix', (() => {
    const s = path.join(pasta, 'saida'); if (!fs.existsSync(s)) return null;
    if (fs.existsSync(path.join(s, 'mix.wav'))) return path.join(s, 'mix.wav');
    const v = fs.readdirSync(s).filter(f => /\.(mp4|wav|m4a|mp3)$/.test(f) && !/envio|celular|previa/.test(f)).map(f => path.join(s, f));
    return v.sort((a, b) => fs.statSync(b).mtimeMs - fs.statSync(a).mtimeMs)[0] || null;
  })());
  if (flag('falas')) {
    // A primeira revisão precede a montagem. Uma mixagem antiga pode ter outros tempos.
  } else if (mix && fs.existsSync(mix)) {
    const L = loud(mix), d = dur(mix), voz = (t) => TL && Object.entries(TL).some(([k, v]) => k !== 'total' && t >= v[0] - .1 && t <= v[1] + .5);
    rel.mix = { arquivo: mix, I: L.I, LRA: L.LRA, pico: L.pico, dur: d };
    if (Math.abs(L.I - alvo) > 1.5) add('aviso', 'mix', `volume geral ${L.I} LUFS (alvo ${alvo})`, `loudnorm=I=${alvo}:TP=-1.5 na mixagem`);
    if (L.pico > -1) add('problema', 'mix', `pico ${L.pico} dBFS (acima de -1): distorce depois da compressão das redes`, 'limitador/loudnorm TP=-1.5');
    for (let i = 5; i < L.M.length; i++) {
      const { t, M } = L.M[i], salto = M - L.M[i - 3].M;
      if (salto > 12 && M > -14 && !(TL && voz(t) && !voz(t - .6))) { add('aviso', 'mix', `salto brusco de volume em ${mmss(t)} (+${salto.toFixed(0)} dB)`, 'ouvir: efeito alto demais ou corte'); i += 10; }
    }
    for (const s of silencios(mix, -55, 1.5)) if (s.ini > .5 && s.fim < d - .5) add('aviso', 'mix', `buraco de silêncio de ${s.d.toFixed(1)} s em ${mmss(s.ini)}`, 'conferir se faltou fala/trilha');
    for (const t of cortes(mix)) add('problema', 'mix', `clique digital em ${mmss(t)}`, 'ver qual faixa tem o corte (fala, efeito ou junção)');
    if (!N && saude) { const tr = await transcreve(mix); rel.mix.ouvido = tr.texto; }
  } else if (ehPasta) add('aviso', 'mix', 'sem mixagem final para revisar (saida/mix.wav ou .mp4)', 'rodar de novo depois de montar');

  // ---- conserto automático: nivelar falas
  if (flag('nivelar') && rel.falas.length) {
    const ref = mediana(rel.falas.map(r => r.I)), bak = path.join(pasta, 'audio', 'antes-review'); fs.mkdirSync(bak, { recursive: true });
    for (const r of rel.falas) {
      const g = ref - r.I; if (Math.abs(g) < .5 && r.pico <= -.5) continue;
      const wav = path.join(pasta, 'audio', `${r.id}.wav`), b = path.join(bak, `${r.id}.wav`);
      if (!fs.existsSync(b)) fs.copyFileSync(wav, b);
      const tmp = wav + '.tmp.wav';
      spawnSync('ffmpeg', ['-v', 'error', '-y', '-i', b, '-af', `volume=${(ref - loud(b).I).toFixed(2)}dB,alimiter=limit=0.89:attack=2:release=40:level=disabled`, tmp]);
      fs.renameSync(tmp, wav); console.log(`[nivelar] ${r.id}: ${g >= 0 ? '+' : ''}${g.toFixed(1)} dB`);
    }
  }

  // ---- relatório
  const md = [`# Revisão de áudio: ${alvoArg}`, '', `${P.filter(p => p.nivel === 'problema').length} problema(s), ${P.filter(p => p.nivel === 'aviso').length} aviso(s).`, ''];
  if (P.length) { md.push('| nível | onde | o quê | conserto |', '|---|---|---|---|'); for (const p of P) md.push(`| ${p.nivel} | ${p.onde} | ${p.oque.replace(/\|/g, '/')} | ${p.conserto} |`); md.push(''); }
  if (rel.falas.length) {
    md.push('## Falas', '', '| id | LUFS | pico | pal/s | acerto | ouvido |', '|---|---|---|---|---|---|');
    for (const r of rel.falas) md.push(`| ${r.id} | ${r.I.toFixed(1)} | ${r.pico} | ${r.pps.toFixed(2)} | ${r.acerto != null ? (r.acerto * 100).toFixed(0) + '%' : '-'} | ${(r.ouvido || '').replace(/\|/g, '/')} |`);
    md.push('');
  }
  if (rel.mix) md.push('## Mixagem', '', `${rel.mix.arquivo}: ${rel.mix.I} LUFS, LRA ${rel.mix.LRA}, pico ${rel.mix.pico} dBFS, ${rel.mix.dur.toFixed(1)} s` + (rel.musica ? `; trilha ${rel.musica.gap.toFixed(0)} dB abaixo da voz` : ''), '');
  if (rel.mix?.ouvido) md.push('## Transcrição', '', rel.mix.ouvido, '');
  md.push('_Medições não substituem ouvir: o reconhecedor erra nomes próprios e estrangeirismos; confira de ouvido os trechos apontados._');
  const base = ehPasta ? path.join(pasta, 'revisao-audio') : alvoArg.replace(/\.[^.]+$/, '') + '.revisao-audio';
  fs.writeFileSync(base + '.md', md.join('\n')); fs.writeFileSync(base + '.json', JSON.stringify({ problemas: P, ...rel }, null, 1));
  console.log(md.slice(0, P.length + 6).join('\n')); console.log(`\nrelatório: ${base}.md`);
  return P.some(p => p.nivel === 'problema');
}

let ruim = false;
for (const a of alvos) ruim = (await revisa(a)) || ruim;
process.exitCode = ruim ? 1 : 0;
