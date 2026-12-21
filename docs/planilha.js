/* Interface principal do computador: fotos, configuração, conferência, planilha local e exportação. */
(function () {
'use strict';
const $ = id => document.getElementById(id);
const N = Nucleo, { CAMPOS, ROT, FONTES, FK, validoK, mask, consolidar, cpfOk, dataOk, dig, norm, regiao } = N;
const App = window.AppFotos, hex = n => [...crypto.getRandomValues(new Uint8Array(n))].map(b => b.toString(16).padStart(2, '0')).join('');
let pend = [], saved = carregar(), busy = false;
function carregar() { try { return JSON.parse(localStorage.getItem('reg.v1') || '[]'); } catch (e) { return []; } }
function gravar() { try { localStorage.setItem('reg.v1', JSON.stringify(saved)); } catch (e) { msg('Não foi possível gravar no navegador. Exporte o CSV agora.'); } }
N.setHistorico(() => saved);
function ver(el) { if (el && el.scrollIntoView) el.scrollIntoView({ behavior: 'smooth', block: 'start' }); }
function msg(t) { const m = $('msg'); m.textContent = t || ''; m.classList.toggle('on', !!t); }
const provs = () => [...document.querySelectorAll('#cprov input:checked')].map(i => i.value);
function marcarDif(el,x,ref){x=String(x||"");ref=String(ref||"");const n=x.length,m=ref.length,eq=(a,b)=>a.toLowerCase()===b.toLowerCase(),d=Array.from({length:n+1},()=>new Array(m+1).fill(0));
 for(let i=n-1;i>=0;i--)for(let j=m-1;j>=0;j--)d[i][j]=eq(x[i],ref[j])?d[i+1][j+1]+1:Math.max(d[i+1][j],d[i][j+1]);
 el.textContent="";let i=0,j=0;const put=(ch,df)=>{const sp=document.createElement("span");if(df)sp.className="df";sp.textContent=ch;el.appendChild(sp)};
 while(i<n){if(j<m&&eq(x[i],ref[j])){put(x[i],false);i++;j++}else if(j<m&&d[i][j+1]>=d[i+1][j])j++;else{put(x[i],true);i++}}}

/* ---------- fotos ---------- */
App.aoDesenhar = (f, d) => {
  const b = document.createElement('div'); b.className = 'ac';
  const st = document.createElement('span'); st.className = 'note';
  st.textContent = f.lendo ? 'lendo…' : f.lido ? '✔ lida' : f.proc ? (f.nit != null && f.nit < 25 ? '⚠ borrada?' : '✔ recortada') : f.tentou ? 'recorte manual' : 'original';
  const e = document.createElement('button'); e.textContent = 'Recortar'; e.onclick = () => Editor.abrir(f);
  const l = document.createElement('button'); l.textContent = 'Colunas'; l.title = 'Marcar as colunas de nome, CPF e nascimento nesta foto'; l.onclick = () => Layout.abrir(f);
  const t = document.createElement('button'); t.textContent = 'Digitar'; t.title = 'Digitar esta ficha olhando a foto ampliada (sem OCR, sem custo)'; t.onclick = () => digitar(f);
  b.append(st, e, t, l); d.appendChild(b);
};
App.aoRemover = f => { pend.filter(r => r.foto === f.id).forEach(freeRow); pend = pend.filter(r => r.foto !== f.id); desenharPend(); };
App.aoReceber = async f => {
  if ($('oauto').checked) { try { if (!(await Editor.auto(f))) f.tentou = true; } catch (e) { f.tentou = true; } App.redesenhar(); }
  if ($('oread').checked) lerTodas(false);
};
function freeRow(r) { CAMPOS.forEach(k => r.crops && r.crops[k] && URL.revokeObjectURL(r.crops[k].url)); }

/* ---------- digitação assistida (sem OCR, sem custo, nada sai do computador) ---------- */
let diF = null;
const NL = 6;
function diLinha() {
  const tr = document.createElement('tr');
  CAMPOS.forEach(k => { const td = document.createElement('td'), i = document.createElement('input'); i.type = 'text'; i.dataset.k = k; i.autocomplete = 'off'; if (k === 'cpf') i.inputMode = 'numeric';
    i.addEventListener('change', () => { i.value = FK[k](i.value); diValida(tr); }); td.appendChild(i); tr.appendChild(td); });
  const m = document.createElement('td'); m.className = 'sg'; tr.appendChild(m); return tr;
}
function diValida(tr) {
  const v = {}; tr.querySelectorAll('input').forEach(i => { v[i.dataset.k] = i.value.trim(); });
  const vazio = !v.nome && !v.cpf && !v.nascimento; let erro = '';
  tr.querySelectorAll('input').forEach(i => { const k = i.dataset.k, mau = !vazio && (!v[k] || !validoK(k, v[k])); i.parentNode.className = vazio ? '' : (mau ? 'e' : 'g'); if (mau && !erro) erro = k === 'cpf' ? (v.cpf ? 'CPF inválido' : 'falta o CPF') : k === 'nascimento' ? (v.nascimento ? 'data inválida' : 'falta a data') : (v.nome ? 'nome incompleto' : 'falta o nome'); });
  tr.lastChild.textContent = erro; return { v, vazio, erro };
}
function digitar(f) {
  diF = f; $('dif').src = (f.proc && f.proc.url) || f.url; $('diz').value = 100; $('dif').style.width = '100%';
  const tb = $('dil'); tb.textContent = ''; for (let i = 0; i < NL; i++) tb.appendChild(diLinha()); $('dim').textContent = ''; $('di').hidden = false;
}
$('diz').oninput = () => { $('dif').style.width = $('diz').value + '%'; };
$('diadd').onclick = () => $('dil').appendChild(diLinha());
$('difeito').onclick = () => {
  const linhas = [...$('dil').children].map(tr => ({ tr, r: diValida(tr) })).filter(x => !x.r.vazio);
  if (!linhas.length) { $('dim').textContent = 'Digite ao menos uma linha.'; return; }
  const ruins = linhas.filter(x => x.r.erro); if (ruins.length) { $('dim').textContent = ruins.length + ' linha(s) com problema (em vermelho). Corrija ou apague o conteúdo da linha.'; return; }
  const base = pend.filter(r => r.foto === diF.id).length;
  const rows = linhas.map((x, i) => { const r = { foto: diF.id, ficha: diF.ficha, nit: diF.nit, src: { nome: [], cpf: [], nascimento: [] }, box: null, res: { nome: 'digitado', cpf: 'digitado', nascimento: 'digitado' }, log: [{ campo: 'linha', tipo: 'digitada', de: '', para: '', em: Date.now() }], avisos: [], crops: {}, st: {}, n: base + i + 1 };
    CAMPOS.forEach(k => { r[k] = FK[k](x.r.v[k]); }); consolidar(r); return r; });
  pend = pend.concat(rows); diF.lido = true; diF.esp = (diF.esp || 0) + rows.length; $('di').hidden = true; App.redesenhar(); desenharPend();
  msg(rows.length + ' linha(s) digitada(s). Revise e toque em “Confirmar todos sem dúvidas” ou confirme uma a uma.'); ver($('rev'));
};
$('difecha').onclick = () => { $('di').hidden = true; };
$('ldig').onclick = () => { const f = App.fotos.find(x => !x.lido) || App.fotos[App.fotos.length - 1]; if (!f) { msg('Receba uma foto de ficha primeiro.'); return; } digitar(f); };

/* ---------- leitura ---------- */
async function lerTodas(manual) {
  if (busy) return; const P = provs();
  if (!P.length) { msg('Sem leitura automática configurada. Use “Digitar” na foto: a página valida CPF e data enquanto você digita.'); return; }
  const todas = App.fotos.filter(f => !f.lido); if (manual) todas.forEach(f => { if (f.nit != null && f.nit < 25) f.ok = true; });
  const fila = todas.filter(f => f.nit == null || f.nit >= 25 || f.ok), ret = todas.length - fila.length;
  if (!fila.length) { msg(ret ? ret + ' foto(s) parece(m) borrada(s). Refaça a foto ou toque em “Ler fichas” para ler mesmo assim.' : 'Nenhuma foto nova para ler.'); return; }
  busy = true; desenharPend(); let falhou = false;
  for (let n = 0; n < fila.length; n++) {
    const f = fila[n]; f.lendo = true; App.redesenhar(); msg('Lendo foto ' + (n + 1) + ' de ' + fila.length + '…');
    try {
      const rows = await Leitura.lerFoto(f, P, (p, t) => { $('pst').textContent = p + ': ' + t; });
      if ($('cauto').checked) await relerDuvidosos(rows, P[0]);
      pend = pend.concat(rows); f.lido = true; f.esp = rows.length;
    } catch (e) { falhou = true; msg('Erro na leitura: ' + (e && e.message || 'tente de novo') + '.'); }
    f.lendo = false; App.redesenhar(); desenharPend();
  }
  busy = false; desenharPend();
  if (!falhou) { msg(pend.length ? pend.length + ' linha(s) lida(s). Confira cada uma na seção 3 antes de adicionar à planilha.' : 'Nenhuma linha encontrada. Ajuste as colunas, refaça a foto ou use “Digitar ficha”.'); if (pend.length) ver($('rev')); }
}
async function relerDuvidosos(rows, prov) {
  let n = 0;
  for (const r of rows) for (const k of CAMPOS) { if (n >= 12) return; if (r.st[k].nivel !== 'g' && r.box && r.box[k]) { try { await Leitura.reler(r, k, prov); n++; } catch (e) {} } }
}

/* ---------- conferência ---------- */
const pendBloq = r => CAMPOS.some(k => r.st[k].nivel !== 'g'), temVermelho = r => CAMPOS.some(k => r.st[k].nivel === 'r');
function aplicar(r, k, v, tipo) {
  v = FK[k](v || ''); if (tipo !== 'ilegivel' && !v) { msg('Valor vazio. Use “Marcar ilegível” se não for possível ler.'); return false; }
  r.log.push({ campo: k, tipo, de: mask(k, r[k]), para: mask(k, v), em: Date.now() }); r[k] = v; r.res[k] = tipo; r.conf = false; consolidar(r); desenharPend(); return true;
}
function confirmarLinha(r) { CAMPOS.forEach(k => { if (r.st[k].nivel === 'y') { r.log.push({ campo: k, tipo: 'aceito', de: '', para: '', em: Date.now() }); r.res[k] = 'aceito'; } }); consolidar(r); r.conf = true; r.log.push({ campo: 'linha', tipo: 'confirmada', de: '', para: '', em: Date.now() }); desenharPend(); }
function cellP(r, k) {
  const td = document.createElement('td'); td.dataset.l = ROT[k]; const i = document.createElement('input'); i.type = 'text'; i.value = r[k] || ''; if (k === 'cpf') i.inputMode = 'numeric';
  const s = r.st[k]; td.className = { g: 'g', y: 'w', r: 'e' }[s.nivel]; i.title = (k === 'cpf' && r.cpf ? regiao(r.cpf) + ' · ' : '') + 'Pontuação ' + s.score + '/100. ' + s.motivos.slice(0, 3).join(' ');
  i.addEventListener('change', () => { if (!aplicar(r, k, i.value.trim(), 'manual')) i.value = r[k] || ''; });
  const sm = document.createElement('small'); sm.textContent = s.score + ' · ' + { g: 'verde', y: 'amarelo', r: 'vermelho' }[s.nivel] + (s.humano ? ' · conferido' : ''); td.append(i, sm); return td;
}
function btn(t, cls, fn, title) { const b = document.createElement('button'); b.textContent = t; if (cls) b.className = cls; if (title) b.title = title; b.onclick = fn; return b; }
function desenharPend() {
  const tb = $('pend'); tb.textContent = '';
  pend.forEach((r, idx) => {
    const tr = document.createElement('tr'); CAMPOS.forEach(k => tr.appendChild(cellP(r, k))); const td = document.createElement('td');
    if (r.conf && !pendBloq(r)) { const o = document.createElement('span'); o.className = 'note'; o.textContent = '✔ confirmada'; td.appendChild(o); }
    else {
      if (pendBloq(r)) td.appendChild(btn('Resolver', temVermelho(r) ? 'p' : '', () => abrirRC(r, CAMPOS.find(k => r.st[k].nivel === 'r') || CAMPOS.find(k => r.st[k].nivel !== 'g'))));
      if (!temVermelho(r)) td.appendChild(btn('Confirmar', 'p', () => confirmarLinha(r), 'Conferi com a ficha: aceito os campos como estão'));
    }
    td.appendChild(btn('✕', '', () => { const ff = App.fotos.find(x => x.id === r.foto); if (ff) ff.rem = (ff.rem || 0) + 1; freeRow(r); pend.splice(idx, 1); desenharPend(); }, 'Remover linha'));
    tr.appendChild(td); tb.appendChild(tr);
    if (r.avisos.length) { const t2 = document.createElement('tr'), c = document.createElement('td'); c.colSpan = 4; c.className = 'sg'; c.textContent = '⚠ ' + r.avisos.join(' '); t2.appendChild(c); tb.appendChild(t2); }
  });
  const pr = pend.filter(r => r.conf && !pendBloq(r)).length, aw = pend.filter(r => !pendBloq(r) && !r.conf).length, bl = pend.length - pr - aw;
  $('rsum').textContent = pend.length ? pr + ' confirmada(s) · ' + aw + ' sem dúvidas aguardando confirmação · ' + bl + ' para resolver' : '';
  $('cfall').disabled = !aw; $('send').textContent = pr ? 'Adicionar ' + pr + ' à planilha' : 'Adicionar à planilha'; $('send').disabled = !pr || busy; $('rev').hidden = !pend.length;
}
$('cfall').onclick = () => { let n = 0; pend.forEach(r => { if (!pendBloq(r) && !r.conf) { r.conf = true; r.log.push({ campo: 'linha', tipo: 'confirmada', de: '', para: '', em: Date.now() }); n++; } }); desenharPend(); msg(n + ' registro(s) confirmado(s). Confirme apenas o que você conferiu com a ficha.'); };
$('clr').onclick = () => { pend.forEach(freeRow); pend = []; desenharPend(); msg(''); };

/* ---------- central de divergências ---------- */
let rcR = null, rcK = null;
const pendList = () => { const o = []; pend.forEach(r => CAMPOS.forEach(k => { if (r.st[k].nivel !== 'g') o.push([r, k]); })); return o; };
function chipB(t, fn) { const b = document.createElement('button'); b.className = 'chip'; b.textContent = t; b.onclick = fn; return b; }
function abrirRC(r, k) {
  rcR = r; rcK = k; const s = r.st[k], f = App.fotos.find(x => x.id === r.foto);
  $('rct').textContent = 'Conferir ' + ROT[k].toLowerCase() + ' · ficha ' + r.ficha + ' · linha ' + r.n;
  $('rcm').textContent = 'Pontuação ' + s.score + '/100 (' + { g: 'verde', y: 'amarelo', r: 'vermelho' }[s.nivel] + '). Heurística de apoio, não é probabilidade de acerto.';
  const im = $('rci'); if (r.crops[k]) { im.src = r.crops[k].url; im.hidden = false; } else { im.removeAttribute('src'); im.hidden = true; }
  $('rcf').src = f ? ((f.proc && f.proc.url) || f.url) : '';
  const tb = $('rcl'); tb.textContent = ''; r.src[k].forEach(x => { const tr = tb.insertRow(); tr.insertCell().textContent = FONTES[x.s] + (x.m && x.m !== x.s ? ' (' + x.m + ')' : ''); { const c = tr.insertCell(); if (x.ileg) c.textContent = '(ilegível)'; else marcarDif(c, FK[k](x.v), r[k]); } tr.insertCell().textContent = x.c == null ? '—' : Math.round(x.c * 100) + '%'; });
  $('rcmot').textContent = (im.hidden ? 'Sem recorte automático deste campo: use a ficha inteira. ' : '') + s.motivos.join(' ');
  const a = $('rca'); a.textContent = ''; (r.alt[k] || []).forEach(x => a.appendChild(chipB(x.v + ' (' + x.why + ')', () => { if (aplicar(r, k, x.v, 'escolhido')) rcNext(0); })));
  if (!(r.alt[k] || []).length) a.textContent = 'Sem alternativas com evidência na imagem.';
  $('rcv').value = r[k] || ''; $('rce').textContent = ''; $('rcre').disabled = !provs().length; $('rc').hidden = false;
}
function rcNext(d) { const L = pendList(); if (!L.length) { $('rc').hidden = true; msg('Todos os campos foram conferidos.'); return; } let i = L.findIndex(x => x[0] === rcR && x[1] === rcK); i = i < 0 ? 0 : (i + d + L.length) % L.length; abrirRC(L[i][0], L[i][1]); }
$('rcap').onclick = () => { if (aplicar(rcR, rcK, $('rcv').value.trim(), 'manual')) rcNext(0); };
$('rcac').onclick = () => { const v = rcR[rcK]; if (!v || !validoK(rcK, v)) { $('rce').textContent = 'Não é possível aceitar um valor vazio ou inválido. Corrija manualmente.'; return; } if (aplicar(rcR, rcK, v, 'aceito')) rcNext(0); };
$('rcil').onclick = () => { if (aplicar(rcR, rcK, '', 'ilegivel')) rcNext(0); };
$('rcre').onclick = async () => { const b = $('rcre'); b.disabled = true; b.textContent = 'Analisando…'; $('rce').textContent = '';
  try { await Leitura.reler(rcR, rcK, provs()[0]); desenharPend(); abrirRC(rcR, rcK); } catch (e) { $('rce').textContent = 'Não foi possível reanalisar: ' + (e && e.message || 'erro') + '.'; }
  b.disabled = false; b.textContent = 'Solicitar nova análise'; };
$('rcpv').onclick = () => rcNext(-1); $('rcnx').onclick = () => rcNext(1); $('rcfe').onclick = () => { $('rc').hidden = true; };

/* ---------- verificação final e planilha ---------- */
function verificar() {
  const prontas = [], bloq = [], avisos = [], idx = {}, sv = {}, perm = $('odup').checked;
  pend.forEach(r => { const d = dig(r.cpf); if (d) (idx[d] = idx[d] || []).push(r); }); saved.forEach(r => { sv[dig(r.cpf)] = r; });
  pend.forEach(r => {
    const mot = []; if (!r.conf) mot.push('aguardando sua confirmação visual');
    CAMPOS.forEach(k => { if (!r[k]) mot.push(ROT[k] + ' vazio'); else if (!validoK(k, r[k])) mot.push(ROT[k] + ' inválido'); if (r.st[k].nivel !== 'g') mot.push(ROT[k] + ' precisa de conferência'); });
    const d = dig(r.cpf);
    if (d && idx[d].length > 1) mot.push('CPF repetido nesta lista');
    if (d && idx[d].some(x => x !== r && norm(x.nome) !== norm(r.nome))) mot.push('mesmo CPF com nomes diferentes nesta lista');
    if (d && sv[d] && !perm) mot.push('CPF já está na planilha');
    if (d && sv[d] && norm(sv[d].nome) !== norm(r.nome)) mot.push('mesmo CPF com outro nome na planilha');
    r.bloq = [...new Set(mot)]; (r.bloq.length ? bloq : prontas).push(r);
  });
  App.fotos.filter(f => f.lido && f.rem).forEach(f => avisos.push('Ficha ' + f.ficha + ': ' + f.rem + ' linha(s) lida(s) foram removidas manualmente.'));
  return { prontas, bloq, avisos };
}
function mostrarRel(V) { const el = $('rep'); el.textContent = ''; if (!V.bloq.length && !V.avisos.length) return; const ul = document.createElement('ul');
  V.bloq.forEach(r => { const li = document.createElement('li'); li.textContent = 'Ficha ' + r.ficha + ', linha ' + r.n + ': ' + r.bloq.join('; ') + '.'; ul.appendChild(li); });
  V.avisos.forEach(t => { const li = document.createElement('li'); li.textContent = t; ul.appendChild(li); }); el.appendChild(ul); }
$('send').onclick = () => {
  const V = verificar(); mostrarRel(V); if (!V.prontas.length) { msg('Nenhum registro está pronto. Veja o relatório de verificação.'); return; }
  V.prontas.forEach(r => { saved.push({ id: hex(8), nome: r.nome, cpf: r.cpf, nascimento: r.nascimento, em: Date.now(), ficha: r.ficha, linha: r.n, orig: r.orig, nv0: r.nv0, res: r.res, log: r.log.slice(-20) }); freeRow(r); });
  pend = pend.filter(r => !V.prontas.includes(r)); gravar(); desenharPend(); desenharSalvos(); mostrarRel(verificar());
  msg(V.prontas.length + ' registro(s) adicionado(s) à planilha. Pendentes: ' + pend.length + '.');
};
const FILT = r => { const v = $('flt').value; return v === 'alerta' ? (!cpfOk(r.cpf) || !dataOk(r.nascimento)) : v === 'corr' ? !!(r.orig && CAMPOS.some(k => r[k] !== r.orig[k])) : true; };
function desenharSalvos() {
  const tb = $('rows'); tb.textContent = ''; $('cnt').textContent = saved.length;
  if (!saved.length) { const tr = tb.insertRow(), td = tr.insertCell(); td.colSpan = 4; td.className = 'empty'; td.textContent = 'Nenhum registro ainda.'; return; }
  const cont = {}; saved.forEach(r => { const d = dig(r.cpf); cont[d] = (cont[d] || 0) + 1; });
  saved.filter(FILT).forEach(r => {
    const tr = tb.insertRow(); tr.title = r.ficha ? 'Ficha ' + r.ficha + ' · linha ' + r.linha : '';
    CAMPOS.forEach(k => { const td = tr.insertCell(); td.dataset.l = ROT[k]; const i = document.createElement('input'); i.type = 'text'; i.value = r[k] || '';
      const cls = () => { td.className = (k === 'cpf' && !cpfOk(r.cpf)) || (k === 'nascimento' && !dataOk(r.nascimento)) ? 'e' : (k === 'cpf' && cont[dig(r.cpf)] > 1) ? 'w' : ''; }; cls();
      i.addEventListener('change', () => { r[k] = FK[k](i.value.trim()); i.value = r[k]; r.pos = Object.assign({}, r.pos, { [k]: true }); cls(); gravar(); }); td.appendChild(i); });
    const ta = tr.insertCell(); const b = btn('✕', '', () => { if (b.dataset.s) { saved = saved.filter(x => x !== r); gravar(); desenharSalvos(); return; } b.dataset.s = 1; b.textContent = 'Confirmar?'; setTimeout(() => { delete b.dataset.s; b.textContent = '✕'; }, 3000); }, 'Excluir'); ta.appendChild(b);
  });
}
$('flt').onchange = desenharSalvos;
const q = v => '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"';
function toCsv() { return '\ufeff' + ['Nome;CPF;Data de nascimento;Ficha;Linha;Situação da leitura'].concat(saved.map(r => [q(r.nome), q(r.cpf), q(r.nascimento), q(r.ficha || ''), q(r.linha || ''), q(r.orig && CAMPOS.some(k => r[k] !== r.orig[k]) ? 'Corrigido por pessoa' : 'Leitura automática')].join(';'))).join('\r\n'); }
$('csv').onclick = () => { const a = document.createElement('a'), u = URL.createObjectURL(new Blob([toCsv()], { type: 'text/csv;charset=utf-8' })); a.href = u; a.download = 'treinamento.csv'; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 2000); };
$('copy').onclick = async () => { try { await navigator.clipboard.writeText(saved.map(r => [r.nome, r.cpf, r.nascimento].join('\t')).join('\n')); msg('Copiado. Cole direto no Excel.'); } catch (e) { msg('Não foi possível copiar.'); } };
function duploClique(b, rotulo, fn) { b.onclick = () => { if (!b.dataset.s) { b.dataset.s = 1; b.textContent = 'Confirmar exclusão?'; setTimeout(() => { delete b.dataset.s; b.textContent = rotulo; }, 4000); return; } delete b.dataset.s; b.textContent = rotulo; fn(); }; }
duploClique($('apag'), 'Apagar toda a planilha', () => { saved = []; gravar(); desenharSalvos(); msg('Planilha apagada deste navegador.'); });
duploClique($('retb'), 'Apagar registros antigos', () => { const lim = Date.now() - (+$('ret').value) * 864e5, n = saved.length; saved = saved.filter(r => !r.em || r.em >= lim); gravar(); desenharSalvos(); msg((n - saved.length) + ' registro(s) apagado(s).'); });

/* ---------- configuração ---------- */
const cfg = Leitura.cfg; $('cu').value = cfg.url; $('ct').value = cfg.token; $('cgk').value = cfg.gkey; $('cgm').value = cfg.gmodel; $('cauto').checked = false;
$('ctest').onclick = async () => {
  cfg.url = $('cu').value; cfg.token = $('ct').value; cfg.gkey = $('cgk').value; cfg.gmodel = $('cgm').value; const out = $('cprov'); out.textContent = ''; $('cst').textContent = 'Testando…';
  try { const ps = await Leitura.testar(); if (!ps.length) { $('cst').textContent = 'Servidor conectado, mas sem provedor configurado.'; return; }
    ps.forEach((p, i) => { const l = document.createElement('label'), c = document.createElement('input'); c.type = 'checkbox'; c.value = p; c.checked = true; l.append(c, ' ' + (p === 'gemini' ? 'Gemini (somente fichas fictícias)' : FONTES[p] || p)); out.appendChild(l); });
    $('cst').textContent = 'Conectado. Provedores: ' + ps.join(', ') + '.'; }
  catch (e) { $('cst').textContent = 'Falha: ' + (e && e.message || 'sem resposta') + '.'; }
};
Leitura.aoUso = u => { $('uso').textContent = 'Chamadas neste mês (só deste navegador): Google ' + (u.google || 0) + ', Azure ' + (u.azure || 0) + ', Gemini ' + (u.gemini || 0) + '.' + ((u.google || 0) >= 800 ? ' Perto do limite gratuito do Google: confira a cota no console.' : ''); };
Leitura.aoUso(Leitura.Uso.ler());
$('ler').onclick = () => lerTodas(true);
$('lcal').onclick = () => { const f = App.fotos[App.fotos.length - 1]; if (!f) { msg('Receba uma foto de ficha primeiro.'); return; } Layout.abrir(f); };
window.Planilha = { aplicar, confirmarLinha, verificar, toCsv, get pend() { return pend; }, set pend(v) { pend = v; desenharPend(); }, get saved() { return saved; }, lerTodas, desenharSalvos };
desenharPend(); desenharSalvos();
})();
