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
const RE_CPF = /(\d{3}[.\s]?\d{3}[.\s]?\d{3}[-\s]?\d{2})/, RE_DATA = /(\d{1,2})\s*[\/\-.]\s*(\d{1,2})\s*[\/\-.]\s*(\d{2,4})/;

// layout (opcional): { nome:[x0,x1], cpf:[x0,x1], nascimento:[x0,x1] } em milésimos da largura. Recomendado para fichas em tabela.
function extrairRegistros(palavras, layout) {
  const linhas = agruparLinhas(palavras), saida = [];
  for (const l of linhas) {
    let r;
    if (layout) {
      const col = k => campo(l.palavras.filter(w => cx(w) >= layout[k][0] && cx(w) < layout[k][1]));
      r = { nome: col('nome'), cpf: col('cpf'), nascimento: col('nascimento') };
      if (!r.cpf.v && !r.nascimento.v) continue; // linha de cabeçalho ou sem dados
    } else {
      const texto = l.palavras.map(w => w.texto).join(' '), mc = texto.match(RE_CPF), md = texto.match(RE_DATA);
      if (!mc && !md) continue;
      const resto = texto.replace(RE_CPF, ' ').replace(RE_DATA, ' ').replace(/[^\p{L}'’ -]/gu, ' ').replace(/\s+/g, ' ').trim();
      const sel = rx => campo(l.palavras.filter(w => rx.test(w.texto)));
      r = { nome: { v: resto, conf: campo(l.palavras.filter(w => /\p{L}/u.test(w.texto))).conf, caixa: null }, cpf: { ...sel(/\d/), v: mc ? mc[1] : '' }, nascimento: { ...sel(/\d/), v: md ? md[0] : '' } };
    }
    r.y = l.y; saida.push(r);
  }
  return saida;
}

const cfg = {
  get url() { return (localStorage.getItem('ocr.url') || '').replace(/\/$/, ''); }, set url(v) { localStorage.setItem('ocr.url', v.trim()); },
  get token() { return sessionStorage.getItem('ocr.tok') || ''; }, set token(v) { sessionStorage.setItem('ocr.tok', v); },
  disponiveis: [], layout: JSON.parse(localStorage.getItem('ocr.layout') || 'null')
};
const mes = () => new Date().toISOString().slice(0, 7);
const Uso = { // contador local de chamadas (ajuda a vigiar a cota gratuita; não é o valor oficial do provedor)
  ler() { try { const u = JSON.parse(localStorage.getItem('ocr.uso') || '{}'); return u.mes === mes() ? u : { mes: mes() }; } catch (e) { return { mes: mes() }; } },
  somar(p, n) { const u = this.ler(); u[p] = (u[p] || 0) + (n || 1); localStorage.setItem('ocr.uso', JSON.stringify(u)); if (Leitura.aoUso) Leitura.aoUso(u); }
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
function deGemini(o) { const cx = o.caixa || {}; return Object.assign({}, o, { caixa: { nome: trocaCaixa(cx.nome), cpf: trocaCaixa(cx.cpf), nascimento: trocaCaixa(cx.nascimento) } }); }
async function gemini(blob, modo) {
  const el = document.getElementById('ofict');
  if (!el || !el.checked) throw new Error('Marque “fichas fictícias” em Configuração: o plano gratuito do Gemini não deve receber dados reais.');
  const r = await req('/gemini?modo=' + encodeURIComponent(modo), { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: await b64(blob) });
  const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error('Gemini: ' + (j.msg || j.erro || 'erro ' + r.status)); Uso.somar('gemini');
  return jsonDe(j.texto);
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
async function testar() { const r = await req('/config'); if (!r.ok) throw new Error('Servidor respondeu ' + r.status); cfg.disponiveis = (await r.json()).provedores || []; return cfg.disponiveis; }
const deRegistro = g => ({ nome: g.nome.v, cpf: g.cpf.v, nascimento: g.nascimento.v, nascimento_original: g.nascimento.v,
  confianca: { nome: g.nome.conf, cpf: g.cpf.conf, nascimento: g.nascimento.conf }, ilegivel: CAMPOS.filter(k => !g[k].v),
  linha_y: g.y, caixa: { nome: g.nome.caixa, cpf: g.cpf.caixa, nascimento: g.nascimento.caixa } });
function novaLinha(fontes, f) {
  const r = { foto: f.id, ficha: f.ficha, nit: f.nit, src: { nome: [], cpf: [], nascimento: [] }, box: null, res: {}, log: [], avisos: [], crops: {}, st: {} };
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
  const boas = listas.filter(l => l.o); if (!boas.length) throw new Error((listas[0] && listas[0].erro && listas[0].erro.message) || 'nenhuma leitura concluída');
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
window.Leitura = { cfg, Uso, testar, lerFoto, reler, PROV, extrairRegistros, agruparLinhas, paraPadraoGoogle, paraPadraoAzure, aoUso: null };
})();
