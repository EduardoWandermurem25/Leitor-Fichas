/* Leitura: conversa com o servidor intermediário (Cloudflare Worker) e transforma a resposta do Google/Azure em registros. */
(function () {
'use strict';
const $ = id => document.getElementById(id);
const { CAMPOS, leit, leitCmp, alinhar, consolidar, caixaOk, recorte } = Nucleo;
const cy = w => (w.caixa[1] + w.caixa[3]) / 2, cx = w => (w.caixa[0] + w.caixa[2]) / 2;

function agruparLinhas(palavras) {
  const p = [...palavras].sort((a, b) => cy(a) - cy(b));
  const hs = p.map(w => w.caixa[3] - w.caixa[1]).sort((a, b) => a - b), med = hs.length ? hs[hs.length >> 1] : 10;
  const linhas = [];
  for (const w of p) {
    const L = linhas.find(l => Math.abs(l.y - cy(w)) < med * 0.6);
    if (L) { L.palavras.push(w); L.y = (L.y * (L.palavras.length - 1) + cy(w)) / L.palavras.length; } else linhas.push({ y: cy(w), palavras: [w] });
  }
  linhas.forEach(l => l.palavras.sort((a, b) => a.caixa[0] - b.caixa[0]));
  return linhas.sort((a, b) => a.y - b.y);
}
function campo(ws) {
  if (!ws.length) return { v: '', conf: null, caixa: null };
  return { v: ws.map(w => w.texto).join(' ').trim(), conf: Math.min(...ws.map(w => w.conf == null ? 1 : w.conf)),
    caixa: [Math.min(...ws.map(w => w.caixa[0])), Math.min(...ws.map(w => w.caixa[1])), Math.max(...ws.map(w => w.caixa[2])), Math.max(...ws.map(w => w.caixa[3]))] };
}
const RE_MAIL = /[^\s@]+@[^\s@]+\.[^\s@]+/;
const RE_CPF = /(\d{3}[.\s]?\d{3}[.\s]?\d{3}[-\s]?\d{2})/, RE_DATA = /(\d{1,2})\s*[\/\-.]\s*(\d{1,2})\s*[\/\-.]\s*(\d{2,4})/;

// layout (opcional): { nome:[x0,x1], cpf:[x0,x1], nascimento:[x0,x1] } em milésimos da largura. Recomendado para fichas em tabela.
function extrairRegistros(palavras, layout) {
  const linhas = agruparLinhas(palavras), saida = [];
  for (const l of linhas) {
    let r;
    if (layout) {
      const col = k => campo(l.palavras.filter(w => cx(w) >= layout[k][0] && cx(w) < layout[k][1]));
      r = { nome: col('nome'), cpf: col('cpf'), nascimento: col('nascimento'), email: layout.email ? col('email') : { v: '', conf: null, caixa: null } };
      if (!r.cpf.v && !r.nascimento.v) continue; // linha de cabeçalho ou sem dados
    } else {
      const texto = l.palavras.map(w => w.texto).join(' '), mc = texto.match(RE_CPF), md = texto.match(RE_DATA), me = texto.match(RE_MAIL);
      if (!mc && !md) continue;
      const resto = texto.replace(RE_CPF, ' ').replace(RE_DATA, ' ').replace(RE_MAIL, ' ').replace(/[^\p{L}'’ -]/gu, ' ').replace(/\s+/g, ' ').trim();
      const sel = rx => campo(l.palavras.filter(w => rx.test(w.texto)));
      r = { nome: { v: resto, conf: campo(l.palavras.filter(w => /\p{L}/u.test(w.texto))).conf, caixa: null }, cpf: { ...sel(/\d/), v: mc ? mc[1] : '' }, nascimento: { ...sel(/\d/), v: md ? md[0] : '' }, email: { ...sel(/@/), v: me ? me[0] : '' } };
    }
    r.y = l.y; saida.push(r);
  }
  return saida;
}

const cfg = {
  get url() { return (localStorage.getItem('ocr.url') || '').replace(/\/$/, ''); }, set url(v) { localStorage.setItem('ocr.url', v.trim()); },
  get token() { return sessionStorage.getItem('ocr.tok') || ''; }, set token(v) { sessionStorage.setItem('ocr.tok', v); },
  get gkey() { return sessionStorage.getItem('ocr.gkey') || ''; }, set gkey(v) { sessionStorage.setItem('ocr.gkey', v.trim()); },
  get greserva() { return (localStorage.getItem('g.reserva') || '').split(',').map(x => x.trim()).filter(Boolean); }, set greserva(v) { localStorage.setItem('g.reserva', String(v || '')); }, nmodelos: 1,
  get gmodel() { return localStorage.getItem('ocr.gmodel') || ''; }, set gmodel(v) { localStorage.setItem('ocr.gmodel', v.trim()); },
  disponiveis: [], layout: JSON.parse(localStorage.getItem('ocr.layout') || 'null')
};
const mes = () => new Date().toISOString().slice(0, 7);
const Uso = { // contador local (ajuda a vigiar a cota gratuita; não é o valor oficial do provedor). gemini = leituras concluídas; gemini_tent = tentativas enviadas ao Google
  ler() {
    try { const u = JSON.parse(localStorage.getItem('ocr.uso') || '{}'); if (u.mes !== mes()) return { mes: mes(), v: 2 };
      if (!u.v) { u.gemini_tent = u.gemini || 0; u.gemini = 0; u.v = 2; localStorage.setItem('ocr.uso', JSON.stringify(u)); } // versão antiga contava cada tentativa como "chamada"
      return u; } catch (e) { return { mes: mes(), v: 2 }; }
  },
  somar(p, n) { const u = this.ler(); u.v = 2; u[p] = (u[p] || 0) + (n || 1); localStorage.setItem('ocr.uso', JSON.stringify(u)); if (Leitura.aoUso) Leitura.aoUso(u); },
  zerar() { localStorage.setItem('ocr.uso', JSON.stringify({ mes: mes(), v: 2 })); localStorage.removeItem('g.diario'); if (Leitura.aoUso) Leitura.aoUso(this.ler()); }
};
async function req(path, opts) {
  if (!cfg.url || !cfg.token) throw new Error('Configure o endereço do servidor e a chave de acesso.');
  const r = await fetch(cfg.url + path, Object.assign({}, opts, { headers: Object.assign({ Authorization: 'Bearer ' + cfg.token }, opts && opts.headers) }));
  if (r.status === 401) throw new Error('Chave de acesso recusada.');
  if (r.status === 403) throw new Error('Este site não tem permissão no servidor (origem).');
  return r;
}
const b64 = blob => new Promise((res, rej) => { const fr = new FileReader(); fr.onload = () => res(String(fr.result).split(',')[1]); fr.onerror = rej; fr.readAsDataURL(blob); });
function paraPadraoGoogle(fta) {
  const pg = fta && fta.pages && fta.pages[0]; if (!pg) return [];
  const W = pg.width, H = pg.height, palavras = [];
  for (const b of pg.blocks || []) for (const p of b.paragraphs || []) for (const w of p.words || []) {
    const v = (w.boundingBox && w.boundingBox.vertices) || [], xs = v.map(q => q.x || 0), ys = v.map(q => q.y || 0);
    palavras.push({ texto: (w.symbols || []).map(s => s.text).join(''), conf: w.confidence, caixa: [Math.min(...xs) / W * 1000, Math.min(...ys) / H * 1000, Math.max(...xs) / W * 1000, Math.max(...ys) / H * 1000] });
  }
  return palavras;
}
function paraPadraoAzure(ar) {
  const pg = ar && ar.pages && ar.pages[0]; if (!pg) return [];
  return (pg.words || []).map(w => { const xs = w.polygon.filter((_, i) => i % 2 === 0), ys = w.polygon.filter((_, i) => i % 2 === 1);
    return { texto: w.content, conf: w.confidence, caixa: [Math.min(...xs) / pg.width * 1000, Math.min(...ys) / pg.height * 1000, Math.max(...xs) / pg.width * 1000, Math.max(...ys) / pg.height * 1000] }; });
}
function jsonDe(t) { // aceita JSON puro ou dentro de ```
  t = String(t || '').replace(/```(?:json)?/gi, '').trim(); const i = t.search(/[\[{]/), j = Math.max(t.lastIndexOf(']'), t.lastIndexOf('}'));
  if (i < 0 || j < i) throw new Error('resposta do Gemini sem JSON'); return JSON.parse(t.slice(i, j + 1));
}
const trocaCaixa = c => (Array.isArray(c) && c.length === 4 ? [c[1], c[0], c[3], c[2]] : null); // Gemini: [ymin,xmin,ymax,xmax] -> [x0,y0,x1,y1]
function deGemini(o) { const cx = o.caixa || {}; return Object.assign({}, o, { modelo: (window.Leitura && window.Leitura.ultimoModelo) || '', caixa: { nome: trocaCaixa(cx.nome), cpf: trocaCaixa(cx.cpf), nascimento: trocaCaixa(cx.nascimento), email: trocaCaixa(cx.email) } }); }
const EMAIL_REGRA = 'O campo "email" é o e-mail escrito logo depois da data de nascimento; depois dele vem a área de ASSINATURA: nunca leia a assinatura nem inclua rabiscos ou nomes assinados no e-mail. Se não houver e-mail escrito, devolva "email":"" (texto vazio). Se houver e-mail mas não der para ler, devolva null e inclua "email" em "ilegivel". Aceite e-mails de qualquer provedor (gmail, hotmail, outlook, yahoo, uol, bol, endereços corporativos, .com.br, .org, .gov.br, .edu.br etc.) e transcreva exatamente, sem corrigir domínios nem completar; um "@" manuscrito pode parecer "a" ou "0": se houver dúvida, liste as leituras possíveis em "alternativas_email".';
const REGRAS_G = 'Transcreva exatamente o que está escrito; NÃO complete nem deduza informação ilegível (use null e liste em "ilegivel"); NÃO corrija o CPF para que ele fique válido; nomes brasileiros e estrangeiros são comuns: preserve acentos e não troque um sobrenome raro por um mais comum; "confianca" deve ser honesta; em "nascimento" use DD/MM/AAAA (padrão brasileiro) e em "nascimento_original" a data exatamente como escrita; marque "data_ambigua" se dia e mês puderem ser lidos de outra forma. Ignore cabeçalhos e assinaturas.';
const PROMPT_FICHA = 'Você lê fichas manuscritas de presença em treinamento, no Brasil. Leia TODAS as linhas de trabalhadores, na ordem em que aparecem, e devolva SOMENTE um array JSON. Cada objeto: {"nome":string|null,"cpf":string|null,"nascimento":string|null,"email":string|null,"nascimento_original":string|null,"confianca":{"nome":0-1,"cpf":0-1,"nascimento":0-1,"email":0-1},"ilegivel":["nome"|"cpf"|"nascimento"|"email"],"alternativas_nome":[até 3],"alternativas_cpf":[até 3],"alternativas_email":[até 3],"digitos_duvidosos":[posições de 1 a 11 do CPF],"data_ambigua":boolean,"linha_y":número de 0 a 1000,"caixa":{"nome":[ymin,xmin,ymax,xmax],"cpf":[ymin,xmin,ymax,xmax],"nascimento":[ymin,xmin,ymax,xmax],"email":[ymin,xmin,ymax,xmax]}}. "caixa" é o retângulo de cada campo, em milésimos da altura e da largura da imagem (0 a 1000), na ordem [ymin, xmin, ymax, xmax]. Regras: ' + REGRAS_G + ' ' + EMAIL_REGRA;
const ROTULO_G = { nome: 'NOME completo', cpf: 'CPF (11 dígitos)', nascimento: 'DATA DE NASCIMENTO', email: 'E-MAIL (escrito depois da data de nascimento, antes da assinatura)' };
const promptCampo = k => 'A imagem é o recorte de um único campo de ' + ROTULO_G[k] + ' de uma ficha manuscrita. Transcreva exatamente o que está escrito, sem deduzir, completar ou corrigir. Devolva SOMENTE um objeto JSON {"valor":string|null,"confianca":0-1,"ilegivel":boolean,"ambiguos":[{"pos":posição do caractere a partir de 1,"opcoes":[caracteres plausíveis]}]}. ' + (k === 'cpf' ? 'Informe só os dígitos escritos; não ajuste para o CPF ficar válido. ' : k === 'nascimento' ? 'Use DD/MM/AAAA (padrão brasileiro). ' : k === 'email' ? 'Transcreva só o e-mail e ignore qualquer assinatura. Se não houver e-mail escrito, use valor "" e ilegivel false. ' : 'Preserve acentos e sobrenomes incomuns. ') + 'Se o recorte não mostrar o campo, use valor null e ilegivel true.';
const GURL = m => 'https://generativelanguage.googleapis.com/v1beta/models/' + encodeURIComponent(m);
const REDE_G = 'Gemini: não foi possível conectar (internet, bloqueio do navegador ou da rede).';
/* ---- Gemini: tentativas automáticas, espera progressiva com jitter, fila com limite de uso e cache ---- */
const GC = { // ajustáveis em Configuração
  get rpm() { return Math.max(1, +localStorage.getItem('g.rpm') || 8); },
  get conc() { return Math.min(3, Math.max(1, +localStorage.getItem('g.conc') || 1)); },
  get tent() { return Math.min(8, Math.max(1, +localStorage.getItem('g.tent') || 5)); },
  get dia() { return Math.max(0, +localStorage.getItem('g.dia') || 0); }
};
const GS = { ativos: 0, espera: [], janela: [], pausaAte: 0, falhas: 0, ctl: null, cache: new Map() };
const abortErr = () => { const e = new Error('Leitura cancelada.'); e.cancelado = true; return e; };
const sinalAtual = () => (GS.ctl ? GS.ctl.signal : null);
function dormir(ms, sinal) {
  return new Promise((res, rej) => {
    if (sinal && sinal.aborted) return rej(abortErr());
    const ab = () => { clearTimeout(t); rej(abortErr()); }, t = setTimeout(() => { if (sinal) sinal.removeEventListener('abort', ab); res(); }, ms);
    if (sinal) sinal.addEventListener('abort', ab, { once: true });
  });
}
function adquirir(sinal) { // limita requisições simultâneas
  return new Promise((res, rej) => {
    const tenta = () => { if (sinal && sinal.aborted) return rej(abortErr()); if (GS.ativos < GC.conc) { GS.ativos++; res(() => { GS.ativos--; const f = GS.espera.shift(); if (f) f(); }); } else GS.espera.push(tenta); };
    tenta();
  });
}
async function aguardarJanela(sinal) { // limite de requisições por minuto + pausa global após falha do servidor
  for (;;) {
    const t = Date.now(); GS.janela = GS.janela.filter(x => t - x < 60000);
    const pausa = Math.max(0, GS.pausaAte - t), rpm = GS.janela.length >= GC.rpm ? 60000 - (t - GS.janela[0]) + 50 : 0, w = Math.max(pausa, rpm);
    if (w <= 0) { GS.janela.push(Date.now()); return; }
    if (window.Leitura && window.Leitura.status) window.Leitura.status('gemini', (pausa >= rpm ? 'Aguardando o Gemini se recuperar… ' : 'Aguardando o limite de uso por minuto… ') + Math.ceil(w / 1000) + ' s');
    await dormir(Math.min(w, 1000), sinal);
  }
}
const atrasoMs = (tent, dica) => { const exp = Math.min(30000, 1500 * 2 ** (tent - 1)); return Math.min(60000, Math.max(Math.round(exp / 2 + Math.random() * exp / 2), dica || 0)); }; // 1,5 s, 3 s, 6 s… com jitter
function infoErro(status, corpo, retryAfter) {
  const e = (corpo && corpo.error) || {}, st = String(e.status || (corpo && corpo.estado) || ''), msg = String(e.message || (corpo && corpo.msg) || '').slice(0, 200), det = Array.isArray(e.details) ? e.details : Array.isArray(corpo && corpo.detalhes) ? corpo.detalhes : [];
  let dica = 0; det.forEach(d => { const m = d && d.retryDelay && String(d.retryDelay).match(/^(\d+(?:\.\d+)?)s$/); if (m) dica = Math.max(dica, Math.round(+m[1] * 1000)); });
  const ra = +retryAfter; if (ra > 0) dica = Math.max(dica, ra * 1000);
  const diaria = /per ?day|daily/i.test(msg) || det.some(d => ((d && d.violations) || []).some(v => /PerDay/i.test(v.quotaId || '')));
  const transitorio = [429, 500, 503, 504].includes(status) || ['UNAVAILABLE', 'RESOURCE_EXHAUSTED', 'INTERNAL', 'DEADLINE_EXCEEDED'].includes(st);
  return { retry: transitorio && !diaria, dica, diaria, msg, status, st };
}
function textoErro(i) {
  if (i.rede) return 'Não foi possível falar com o Gemini (internet ou bloqueio da rede).';
  if (i.diaria) return 'A cota diária do Gemini acabou. Tente amanhã, aumente a cota no AI Studio ou use “Digitar ficha”.';
  if (i.status === 503 || i.st === 'UNAVAILABLE') return 'O modelo do Gemini está com alta demanda (503).';
  if (i.status === 429 || i.st === 'RESOURCE_EXHAUSTED') return 'Limite de requisições do Gemini atingido (429).';
  if (i.status === 504 || i.st === 'DEADLINE_EXCEEDED') return 'O Gemini demorou demais para responder (504).';
  if (i.status === 500) return 'O Gemini teve um erro interno (500).';
  return 'Gemini' + (i.status ? ' (HTTP ' + i.status + ')' : '') + ': ' + (i.msg || 'erro desconhecido');
}
const hoje = () => new Date().toISOString().slice(0, 10);
const usoDia = () => { try { const u = JSON.parse(localStorage.getItem('g.diario') || '{}'); return u.d === hoje() ? u.n : 0; } catch (e) { return 0; } };
const somaDia = () => localStorage.setItem('g.diario', JSON.stringify({ d: hoje(), n: usoDia() + 1 }));
function cyrb53(str, seed) { let h1 = 0xdeadbeef ^ seed, h2 = 0x41c6ce57 ^ seed; for (let i = 0; i < str.length; i++) { const c = str.charCodeAt(i); h1 = Math.imul(h1 ^ c, 2654435761); h2 = Math.imul(h2 ^ c, 1597334677); } h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909); h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909); return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36); }
async function geminiChamar(feitor) {
  const sinal = sinalAtual();
  for (let t = 1; ; t++) {
    if (sinal && sinal.aborted) throw abortErr();
    if (GC.dia && usoDia() >= GC.dia) throw new Error('Limite diário local de ' + GC.dia + ' requisições atingido. Aumente em Configuração ou continue amanhã.');
    const lib = await adquirir(sinal); let r, fatal = null;
    try { await aguardarJanela(sinal); Uso.somar('gemini_tent'); r = await feitor(sinal); if (r.ok || r.status === 429) somaDia(); if (r.ok) Uso.somar('gemini'); }
    catch (e) { if (e && (e.cancelado || e.permanente)) fatal = e; else r = { ok: false, status: 0, rede: true, corpo: null }; }
    lib(); if (fatal) throw fatal;
    if (r.ok) { GS.falhas = 0; return r.texto; }
    const i = infoErro(r.status, r.corpo, r.retryAfter); if (r.rede) { i.retry = true; i.rede = true; }
    if (!i.retry || t >= GC.tent) { const er = new Error(textoErro(i) + (t > 1 ? ' (após ' + t + ' tentativas)' : '')); er.manual = i.retry; er.status = i.status; throw er; }
    GS.falhas++; const w = atrasoMs(t, i.dica); GS.pausaAte = Math.max(GS.pausaAte, Date.now() + w);
    if (window.Leitura && window.Leitura.status) window.Leitura.status('gemini', textoErro(i) + ' Nova tentativa em ' + Math.ceil(w / 1000) + ' s (' + t + '/' + GC.tent + ')…');
    await dormir(w, sinal);
  }
}
async function feitorDireto(corpo, sinal, modelo) {
  const c = new AbortController(), tm = setTimeout(() => c.abort(), 60000), ab = () => c.abort(); if (sinal) sinal.addEventListener('abort', ab, { once: true });
  try {
    const r = await fetch(GURL(modelo || cfg.gmodel) + ':generateContent', { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': cfg.gkey }, body: corpo, signal: c.signal });
    const j = await r.json().catch(() => null), pt = (((j && j.candidates || [])[0] || {}).content || {}).parts;
    return { ok: r.ok, status: r.status, corpo: j, texto: (pt || []).map(x => x.text || '').join(''), retryAfter: r.headers && r.headers.get ? r.headers.get('retry-after') : null };
  } catch (e) { if (sinal && sinal.aborted) throw abortErr(); return { ok: false, status: 0, rede: true, corpo: null }; }
  finally { clearTimeout(tm); if (sinal) sinal.removeEventListener('abort', ab); }
}
async function feitorServidor(modo, dados, sinal, idx) {
  try {
    const r = await req('/gemini?modo=' + encodeURIComponent(modo) + '&m=' + (idx || 0), { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: dados, signal: sinal || undefined }), j = await r.json().catch(() => ({}));
    if (r.ok) return { ok: true, status: 200, texto: j.texto || '', corpo: j };
    return { ok: false, status: j.upstream || r.status, corpo: j, retryAfter: j.retryAfter };
  } catch (e) { if (sinal && sinal.aborted) throw abortErr(); if (/Chave de acesso|permissão|Configure/.test(e.message)) { const er = new Error(e.message); er.permanente = true; throw er; } return { ok: false, status: 0, rede: true, corpo: null }; }
}
async function comReservas(fazer) { // tenta o modelo principal; se continuar sobrecarregado, os modelos reserva (sempre Gemini)
  const nomes = cfg.gkey && cfg.gmodel ? [cfg.gmodel, ...cfg.greserva.filter(m => m !== cfg.gmodel)] : Array.from({ length: Math.max(1, cfg.nmodelos) }, (_, i) => 'modelo #' + (i + 1) + ' do servidor');
  let ultimo;
  for (let i = 0; i < nomes.length; i++) {
    try { const t = await fazer(i, nomes[i]); window.Leitura.ultimoModelo = nomes[i]; return t; }
    catch (e) {
      ultimo = e; const pode = e && !e.cancelado && !e.permanente && (e.manual || (i > 0 && e.status === 404)) && i < nomes.length - 1; if (!pode) throw e;
      if (window.Leitura && window.Leitura.status) window.Leitura.status('gemini', 'O modelo ' + nomes[i] + ' continua indisponível. Tentando o modelo reserva ' + nomes[i + 1] + '…');
    }
  }
  throw ultimo;
}
async function gemini(blob, modo) {
  const el = document.getElementById('ofict');
  if (!el || !el.checked) throw new Error('Marque “fichas fictícias” em Configuração: o plano gratuito do Gemini não deve receber dados reais.');
  const dados = await b64(blob), direto = !!(cfg.gkey && cfg.gmodel), chave = cyrb53(dados, 1) + cyrb53(dados, 7) + '|' + dados.length + '|' + modo + '|' + (direto ? cfg.gmodel : 'srv');
  if (GS.cache.has(chave)) return JSON.parse(GS.cache.get(chave)); // mesma imagem já lida: não gasta outra requisição
  const corpo = direto ? JSON.stringify({ contents: [{ parts: [{ inline_data: { mime_type: 'image/jpeg', data: dados } }, { text: modo === 'ficha' ? PROMPT_FICHA : promptCampo(modo) }] }], generationConfig: { temperature: 0, responseMimeType: 'application/json' } }) : null;
  for (let tj = 1; tj <= 2; tj++) { // 2ª passada só se a resposta vier com JSON ilegível
    const texto = await comReservas((idx, nome) => geminiChamar(sinal => (direto ? feitorDireto(corpo, sinal, nome) : feitorServidor(modo, dados, sinal, idx))));
    if (!texto) throw new Error('Gemini: resposta vazia ou bloqueada pelos filtros de segurança.');
    try { const o = jsonDe(texto); GS.cache.set(chave, JSON.stringify(o)); if (GS.cache.size > 30) GS.cache.delete(GS.cache.keys().next().value); return o; }
    catch (e) { if (tj === 2) throw new Error('O Gemini devolveu uma resposta que não pôde ser lida. Use “Tentar novamente”.'); }
  }
}
async function testarGeminiLeve() { // verificação sem gerar texto: só confirma que a chave e o modelo existem (usada na conexão automática)
  let r; try { r = await fetch(GURL(cfg.gmodel), { headers: { 'x-goog-api-key': cfg.gkey } }); } catch (e) { throw new Error(REDE_G); }
  if (r.ok || r.status === 429 || r.status >= 500) return; // 429/5xx: a chave é válida, o Google só está ocupado
  if (r.status === 404) throw new Error('Gemini: modelo não encontrado. Confira o nome em aistudio.google.com.');
  if ([400, 401, 403].includes(r.status)) throw new Error('Gemini: chave recusada (confira se é uma chave de API do AI Studio, sem espaços).');
  throw new Error('Gemini: erro ' + r.status);
}
async function testarGeminiDireto() { // faz uma chamada mínima real (a mesma que a leitura usa) e mostra a resposta verdadeira do Google
  Uso.somar('gemini_tent'); let r; try { r = await fetch(GURL(cfg.gmodel) + ':generateContent', { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': cfg.gkey }, body: JSON.stringify({ contents: [{ parts: [{ text: 'Responda apenas: ok' }] }], generationConfig: { maxOutputTokens: 16, temperature: 0 } }) }); } catch (e) { throw new Error(REDE_G); }
  if (r.ok) return;
  const j = await r.json().catch(() => ({})), m = String((j.error && j.error.message) || '').slice(0, 200);
  const dica = r.status === 404 ? ' Confira o nome do modelo no AI Studio; seu projeto pode não ter acesso a ele.' : r.status === 429 ? ' Cota gratuita esgotada ou muitos pedidos seguidos; tente mais tarde.' : [400, 401, 403].includes(r.status) ? ' Confira a chave e se o modelo está liberado para o seu projeto.' : '';
  throw new Error('Gemini (HTTP ' + r.status + '): ' + (m || 'sem detalhes') + '.' + dica);
}
const PROVCAMPO = { async gemini(blob, k) { const o = await gemini(blob, k), x = Array.isArray(o) ? o[0] : o; return x || {}; } };
const PROV = {
  async gemini(blob) { const arr = await gemini(blob, 'ficha'); return { linhas: (Array.isArray(arr) ? arr : [arr]).filter(o => o && typeof o === 'object').map(deGemini) }; },
  async google(blob) {
    const r = await req('/google', { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: await b64(blob) });
    if (!r.ok) throw new Error('Google: erro ' + r.status); Uso.somar('google');
    const a = ((await r.json()).responses || [])[0] || {}; if (a.error) throw new Error('Google: erro ' + a.error.code);
    return paraPadraoGoogle(a.fullTextAnnotation);
  },
  async azure(blob) {
    const r = await req('/azure', { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: await b64(blob) });
    if (!r.ok) throw new Error('Azure: erro ' + r.status); Uso.somar('azure');
    const op = (await r.json()).op;
    for (let i = 0; i < 40; i++) {
      await new Promise(x => setTimeout(x, 1000));
      const g = await req('/azure/resultado?op=' + encodeURIComponent(op)), j = await g.json();
      if (j.status === 'succeeded') return paraPadraoAzure(j.analyzeResult);
      if (j.status === 'failed') throw new Error('Azure: a análise falhou');
    }
    throw new Error('Azure: tempo esgotado');
  }
};
async function listarModelos() {
  if (!cfg.gkey) throw new Error('Informe a chave do Gemini (modo direto) para listar os modelos.');
  let r; try { r = await fetch('https://generativelanguage.googleapis.com/v1beta/models?pageSize=100', { headers: { 'x-goog-api-key': cfg.gkey } }); } catch (e) { throw new Error(REDE_G); }
  if (r.status === 400 || r.status === 401 || r.status === 403) throw new Error('Gemini: chave recusada (confira se é uma chave de API do AI Studio, sem espaços).');
  if (!r.ok) throw new Error('Gemini: erro ' + r.status);
  const j = await r.json().catch(() => ({}));
  return (j.models || []).filter(m => /gemini/i.test(m.name || '') && (m.supportedGenerationMethods || []).includes('generateContent')).map(m => String(m.name).replace(/^models\//, ''));
}
async function testar(opts) {
  opts = opts || {}; let ps = [];
  if (!opts.soGemini && (cfg.url || cfg.token)) { const r = await req('/config'); if (!r.ok) throw new Error('Servidor respondeu ' + r.status); const cj = await r.json(); ps = cj.provedores || []; cfg.nmodelos = +cj.modelos_gemini || 1; }
  if (cfg.gkey || cfg.gmodel) { if (!cfg.gkey || !cfg.gmodel) throw new Error('Para o modo direto, informe a chave E o modelo do Gemini.'); if (opts.leve) { try { await testarGeminiLeve(); } catch (e) { if (e.message !== REDE_G) throw e; } } else await testarGeminiDireto(); if (!ps.includes('gemini')) ps.push('gemini'); }
  if (!cfg.url && !cfg.token && !cfg.gkey) throw new Error('Informe o servidor e a chave de acesso (Cloudflare) OU a chave e o modelo do Gemini (modo direto).');
  cfg.disponiveis = ps; return ps;
}
const deRegistro = g => { const em = g.email || { v: '', conf: null, caixa: null }; return { nome: g.nome.v, cpf: g.cpf.v, nascimento: g.nascimento.v, nascimento_original: g.nascimento.v, email: em.v,
  confianca: { nome: g.nome.conf, cpf: g.cpf.conf, nascimento: g.nascimento.conf, email: em.conf }, ilegivel: CAMPOS.filter(k => k !== 'email' && !g[k].v),
  linha_y: g.y, caixa: { nome: g.nome.caixa, cpf: g.cpf.caixa, nascimento: g.nascimento.caixa, email: em.caixa } }; };
function novaLinha(fontes, f) {
  const r = { foto: f.id, ficha: f.ficha, nit: f.nit, src: { nome: [], cpf: [], nascimento: [], email: [] }, box: null, res: {}, log: [], avisos: [], crops: {}, st: {} };
  fontes.forEach(([s, o]) => { if (o) { CAMPOS.forEach(k => r.src[k].push(leit(s, o, k))); if (!r.box && o.caixa) r.box = o.caixa; } });
  return r;
}
// Lê uma foto com os provedores escolhidos e devolve as linhas já consolidadas.
async function lerFoto(f, provs, aoStatus) {
  const img = (f.proc && f.proc.blob) || f.blob, listas = [];
  const res = await Promise.allSettled(provs.map(async p => { aoStatus && aoStatus(p, 'lendo…'); const pal = await PROV[p](img); aoStatus && aoStatus(p, 'ok'); return pal; }));
  res.forEach((x, i) => {
    if (x.status === 'fulfilled') listas.push({ p: provs[i], o: Array.isArray(x.value) ? extrairRegistros(x.value, cfg.layout).map(deRegistro) : x.value.linhas });
    else { aoStatus && aoStatus(provs[i], 'falhou: ' + (x.reason && x.reason.message || 'erro')); listas.push({ p: provs[i], o: null, erro: x.reason }); }
  });
  const boas = listas.filter(l => l.o); if (!boas.length) { const er0 = listas.map(l => l.erro).find(x => x && x.manual); const er = listas.map(l => l.erro).find(x => x && x.cancelado) || (listas[0] && listas[0].erro); if (er && er.cancelado) throw er; const ne = new Error((er && er.message) || 'nenhuma leitura concluída'); ne.manual = !!(er0 || (er && er.manual)); throw ne; }
  const base = boas[0], rows = base.o.map(o => novaLinha([[base.p, o]], f));
  boas.slice(1).forEach(l => {
    alinhar(base.o, l.o).forEach(par => {
      if (par.a) { const r = rows[base.o.indexOf(par.a)]; if (par.b) CAMPOS.forEach(k => r.src[k].push(leit(l.p, par.b, k))); else r.avisos.push('Linha não associada com segurança à leitura do ' + l.p + ': confira a pessoa.'); }
      else rows.push(novaLinha([[l.p, par.b]], f));
    });
    if (base.o.length !== l.o.length) rows.forEach(r => r.avisos.push('Os provedores encontraram quantidades diferentes de linhas (' + base.o.length + ' × ' + l.o.length + ').'));
  });
  rows.forEach((r, i) => { r.n = i + 1; consolidar(r); });
  try { // recortes locais (sem chamada ao provedor) para a tela de conferência
    const bm = await createImageBitmap(img);
    for (const r of rows) for (const k of CAMPOS) { const bx = caixaOk(r.box && r.box[k]); if (bx) { const bl = await recorte(bm, bx, 0.3, false); r.crops[k] = { blob: bl, url: URL.createObjectURL(bl) }; } }
    if (bm.close) bm.close();
  } catch (e) { /* sem recortes: a conferência usa a ficha inteira */ }
  return rows;
}
// Relê só um campo, a partir do recorte da região original (usa 1 chamada do provedor).
async function reler(r, k, prov) {
  const f = window.AppFotos.fotos.find(x => x.id === r.foto), bx = caixaOk(r.box && r.box[k]);
  if (!f || !bx) throw new Error('não há recorte automático deste campo');
  r.tent = r.tent || {}; if ((r.tent[k] || 0) >= 2) throw new Error('limite de 2 novas análises atingido'); r.tent[k]++ ;
  const bm = await createImageBitmap((f.proc && f.proc.blob) || f.blob), bl = await recorte(bm, bx, 0.6, true); if (bm.close) bm.close();
  if (PROVCAMPO[prov]) { const o = await PROVCAMPO[prov](bl, k); r.src[k].push(leitCmp(o, k, 're', prov)); }
  else { const pal = await PROV[prov](bl), tx = pal.map(w => w.texto).join(' ').trim();
    r.src[k].push(leitCmp({ valor: tx, confianca: pal.length ? Math.min(...pal.map(w => w.conf == null ? 1 : w.conf)) : null, ilegivel: !tx }, k, 're', prov)); }
  if (r.crops[k]) URL.revokeObjectURL(r.crops[k].url); r.crops[k] = { blob: bl, url: URL.createObjectURL(bl) }; consolidar(r);
}
window.Leitura = { cfg, Uso, testar, lerFoto, reler, PROV, extrairRegistros, agruparLinhas, paraPadraoGoogle, paraPadraoAzure, aoUso: null, status: null, ultimoModelo: '', listarModelos,
  novoSinal() { GS.ctl = new AbortController(); return GS.ctl.signal; }, abortar() { if (GS.ctl) GS.ctl.abort(); GS.espera.length = 0; },
  limparCache() { GS.cache.clear(); }, gemini: { GC, GS, atrasoMs, infoErro, usoDia } };
})();
