/* Interface principal do computador: fotos, configuração, conferência, planilha local e exportação. */
(function () {
'use strict';
const $ = id => document.getElementById(id);
const N = Nucleo, { CAMPOS, ROT, FONTES, FK, validoK, mask, consolidar, cpfOk, dataOk, dig, norm, regiao, emailOk, OPCIONAIS, cpfHip, sim, titulo } = N;
const App = window.AppFotos, hex = n => [...crypto.getRandomValues(new Uint8Array(n))].map(b => b.toString(16).padStart(2, '0')).join('');
let pend = [], saved = carregar(), busy = false;
/* conferência em andamento: guardada no navegador para não se perder se a página fechar ou a leitura falhar */
let rasc = (() => { try { const x = JSON.parse(localStorage.getItem('rascunho.v1') || 'null'); return x && Array.isArray(x.linhas) && x.linhas.length ? x : null; } catch (e) { return null; } })(), rascT = null;
function salvarRascunho() { clearTimeout(rascT); rascT = setTimeout(() => { try { if (pend.length) localStorage.setItem('rascunho.v1', JSON.stringify({ em: Date.now(), linhas: pend }, (k, v) => (k === 'crops' ? undefined : v))); else if (!rasc) localStorage.removeItem('rascunho.v1'); } catch (e) { /* armazenamento cheio: segue sem rascunho */ } }, 400); }
function carregar() { try { return JSON.parse(localStorage.getItem('reg.v1') || '[]'); } catch (e) { return []; } }
function gravar() { try { localStorage.setItem('reg.v1', JSON.stringify(saved)); } catch (e) { msg('Não foi possível gravar no navegador. Exporte o CSV agora.'); } }
N.setHistorico(() => saved);
App.msg = (t, tipo) => msg(t, tipo);
function icone(n) { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), u = document.createElementNS('http://www.w3.org/2000/svg', 'use'); s.setAttribute('class', 'i'); s.setAttribute('aria-hidden', 'true'); u.setAttribute('href', '#i-' + n); s.appendChild(u); return s; }
function rotulo(b, t) { const n = [...b.childNodes].find(x => x.nodeType === 3); if (n) n.textContent = ' ' + t; else b.append(' ' + t); }
function msg(t, tipo) { // aviso visível (toast) + região ARIA para leitores de tela
  $('msg').textContent = t || ''; if (!t) return;
  tipo = tipo || (/^(Erro|Não foi possível|Falha|Nenhum|Sem leitura|Valor vazio|Escolha|Digite|Receba|Marque)/.test(t) ? 'erro' : 'info');
  const d = document.createElement('div'); d.className = 'toast ' + tipo; d.appendChild(icone({ ok: 'check', erro: 'alert', info: 'info' }[tipo] || 'info')); const x = document.createElement('span'); x.textContent = t; d.appendChild(x);
  d.onclick = () => d.remove(); const c = $('toasts'); c.appendChild(d); setTimeout(() => d.remove(), tipo === 'erro' ? 9000 : 5500); while (c.children.length > 4) c.firstChild.remove();
}
const VISTAS = { fotos: ['Fotos', 'Conecte o celular e receba as fichas.'], conferencia: ['Conferência', 'Confira cada linha antes de ela entrar em uma lista.'], listas: ['Listas', 'Crie listas, adicione pessoas e exporte em CSV.'], config: ['Configuração', 'Leitura automática, dados e privacidade.'] };
function irPara(v) {
  document.querySelectorAll('[data-view]').forEach(s => { s.hidden = s.dataset.view !== v; }); document.querySelectorAll('[data-nav]').forEach(b => b.classList.toggle('on', b.dataset.nav === v));
  $('vtit').textContent = VISTAS[v][0]; $('vsub').textContent = VISTAS[v][1]; window.scrollTo(0, 0);
}
document.querySelectorAll('[data-nav]').forEach(b => { b.onclick = () => irPara(b.dataset.nav); });
function ver() { irPara('conferencia'); }
let cfCb = null;
function confirmar(titulo, texto, ok, cb) { $('cft').textContent = titulo; $('cfx').textContent = texto; $('cfok').textContent = ok || 'Confirmar'; cfCb = cb; $('cf').hidden = false; }
$('cfok').onclick = () => { $('cf').hidden = true; const f = cfCb; cfCb = null; if (f) f(); };
$('cfno').onclick = () => { $('cf').hidden = true; cfCb = null; };
const provs = () => [...document.querySelectorAll('#cprov input:checked')].map(i => i.value);
function marcarDif(el,x,ref){x=String(x||"");ref=String(ref||"");const n=x.length,m=ref.length,eq=(a,b)=>a.toLowerCase()===b.toLowerCase(),d=Array.from({length:n+1},()=>new Array(m+1).fill(0));
 for(let i=n-1;i>=0;i--)for(let j=m-1;j>=0;j--)d[i][j]=eq(x[i],ref[j])?d[i+1][j+1]+1:Math.max(d[i+1][j],d[i][j+1]);
 el.textContent="";let i=0,j=0;const put=(ch,df)=>{const sp=document.createElement("span");if(df)sp.className="df";sp.textContent=ch;el.appendChild(sp)};
 while(i<n){if(j<m&&eq(x[i],ref[j])){put(x[i],false);i++;j++}else if(j<m&&d[i][j+1]>=d[i+1][j])j++;else{put(x[i],true);i++}}}

/* ---------- fotos ---------- */
App.aoDesenhar = (f, d) => {
  const b = document.createElement('div'); b.className = 'ac';
  const st = document.createElement('span'); st.className = 'note';
  st.textContent = f.lendo ? 'lendo…' : f.erro ? '✖ ' + String(f.erro).slice(0, 220) : f.lido ? '✔ lida' : f.proc ? (f.nit != null && f.nit < 25 ? '⚠ borrada?' : '✔ recortada') : f.tentou ? 'recorte manual' : 'original';
  const e = document.createElement('button'); e.textContent = 'Recortar'; e.onclick = () => Editor.abrir(f);
  const l = document.createElement('button'); l.textContent = 'Colunas'; l.title = 'Marcar as colunas de nome, CPF e nascimento nesta foto'; l.onclick = () => Layout.abrir(f);
  const t = document.createElement('button'); t.textContent = 'Digitar'; t.title = 'Digitar esta ficha olhando a foto ampliada (sem OCR, sem custo)'; t.onclick = () => digitar(f);
  b.append(st); if (f.erro && !f.lendo) { const r = document.createElement('button'); r.className = 'p'; r.textContent = 'Tentar novamente'; r.title = 'Lê esta foto de novo (os dados já lidos são mantidos)'; r.onclick = () => { f.ok = true; lerTodas(true, f); }; b.append(r); } b.append(e, t, l); d.appendChild(b);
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
  CAMPOS.forEach(k => { const td = document.createElement('td'), i = document.createElement('input'); i.type = 'text'; i.dataset.k = k; i.autocomplete = 'off'; if (k === 'cpf') i.inputMode = 'numeric'; if (k === 'email') { i.inputMode = 'email'; i.autocapitalize = 'off'; i.placeholder = 'opcional'; }
    i.addEventListener('change', () => { i.value = FK[k](i.value); diValida(tr); }); td.appendChild(i); tr.appendChild(td); });
  const m = document.createElement('td'); m.className = 'sg'; tr.appendChild(m); return tr;
}
function diValida(tr) {
  const v = {}; tr.querySelectorAll('input').forEach(i => { v[i.dataset.k] = i.value.trim(); });
  const vazio = !v.nome && !v.cpf && !v.nascimento && !v.email; let erro = '';
  tr.querySelectorAll('input').forEach(i => { const k = i.dataset.k, mau = !vazio && (k === 'email' ? !!v.email && !validoK(k, v.email) : (!v[k] || !validoK(k, v[k]))); i.parentNode.className = vazio ? '' : (mau ? 'e' : 'g'); if (mau && !erro) erro = k === 'cpf' ? (v.cpf ? 'CPF inválido' : 'falta o CPF') : k === 'nascimento' ? (v.nascimento ? 'data inválida' : 'falta a data') : k === 'email' ? 'e-mail inválido' : (v.nome ? 'nome incompleto' : 'falta o nome'); });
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
  const rows = linhas.map((x, i) => { const r = { foto: diF.id, ficha: diF.ficha, nit: diF.nit, src: { nome: [], cpf: [], nascimento: [], email: [] }, box: null, res: { nome: 'digitado', cpf: 'digitado', nascimento: 'digitado', email: 'digitado' }, log: [{ campo: 'linha', tipo: 'digitada', de: '', para: '', em: Date.now() }], avisos: [], crops: {}, st: {}, n: base + i + 1 };
    CAMPOS.forEach(k => { r[k] = FK[k](x.r.v[k]); }); consolidar(r); return r; });
  pend = pend.concat(rows); diF.lido = true; diF.esp = (diF.esp || 0) + rows.length; $('di').hidden = true; App.redesenhar(); desenharPend();
  msg(rows.length + ' linha(s) digitada(s). Revise e toque em “Confirmar todos sem dúvidas” ou confirme uma a uma.', 'ok'); ver();
};
$('difecha').onclick = () => { $('di').hidden = true; };
$('ldig').onclick = () => { const f = App.fotos.find(x => !x.lido) || App.fotos[App.fotos.length - 1]; if (!f) { msg('Receba uma foto de ficha primeiro.'); return; } digitar(f); };

/* ---------- leitura ---------- */
let avisou = false;
Leitura.status = (p, t) => { $('pst').textContent = t; if (!avisou) { avisou = true; msg(t, 'info'); } };
const ESPERAS = [120, 300, 600]; let rep = null;
function cancelarRep() { if (rep) { clearTimeout(rep.t); clearInterval(rep.iv); rep = null; $('pst').textContent = ''; if (!busy) $('lcanc').hidden = true; } }
function agendarRep(fs, ciclo) {
  if (!$('gauto').checked || ciclo >= ESPERAS.length || !fs.length) return; cancelarRep();
  const seg = ESPERAS[ciclo], fim = Date.now() + seg * 1000; $('lcanc').hidden = false;
  const mostra = () => { $('pst').textContent = 'Gemini sobrecarregado. Nova tentativa automática em ' + Math.max(0, Math.ceil((fim - Date.now()) / 1000)) + ' s (' + (ciclo + 1) + '/' + ESPERAS.length + '). Cancele para parar.'; };
  rep = { iv: setInterval(mostra, 1000), t: setTimeout(() => { cancelarRep(); const lista = fs.filter(f => f.erro && !f.lido && App.fotos.includes(f)); if (lista.length) lerTodas(true, lista, ciclo + 1); }, seg * 1000) }; mostra();
  msg('O Gemini está sobrecarregado. Vou tentar de novo sozinho em ' + (seg / 60) + ' min. Nada foi perdido.', 'info');
}
$('lcanc').onclick = () => { Leitura.abortar(); cancelarRep(); $('lcanc').hidden = true; };
async function lerTodas(manual, somente, ciclo) {
  if (busy) return; cancelarRep(); ciclo = ciclo || 0; const P = provs();
  if (!P.length) { msg('Sem leitura automática configurada. Use “Digitar” na foto: a página valida CPF e data enquanto você digita.'); return; }
  const todas = somente ? [].concat(somente) : App.fotos.filter(f => !f.lido && !f.lendo); if (manual) todas.forEach(f => { if (f.nit != null && f.nit < 25) f.ok = true; });
  const fila = todas.filter(f => f.nit == null || f.nit >= 25 || f.ok), ret = todas.length - fila.length;
  if (!fila.length) { msg(ret ? ret + ' foto(s) parece(m) borrada(s). Refaça a foto ou toque em “Ler fichas” para ler mesmo assim.' : 'Nenhuma foto nova para ler.'); return; }
  busy = true; desenharPend(); let falhou = 0, cancelou = false, tempor = false; const falhas = []; $('ler').classList.add('load'); $('ler').disabled = true; $('lcanc').hidden = false; Leitura.novoSinal();
  for (let n = 0; n < fila.length; n++) {
    const f = fila[n]; f.lendo = true; f.erro = ''; avisou = false; App.redesenhar(); msg('Lendo foto ' + (n + 1) + ' de ' + fila.length + '…');
    try {
      const rows = await Leitura.lerFoto(f, P, (p, t) => { $('pst').textContent = p + ': ' + t; });
      const usado = Leitura.ultimoModelo; if (usado && cfg.gmodel && usado !== cfg.gmodel && P.includes('gemini')) msg('Esta foto foi lida pelo modelo reserva ' + usado + ' (o principal estava sobrecarregado).', 'info');
      if ($('cauto').checked) await relerDuvidosos(rows, P[0]);
      const antes = pend.filter(r => r.foto === f.id); // reler a mesma foto substitui a leitura anterior em vez de duplicar linhas
      if (antes.length) { antes.forEach(freeRow); pend = pend.filter(r => r.foto !== f.id); msg('A leitura anterior desta foto foi substituída.', 'info'); }
      pend = pend.concat(rows); f.lido = true; f.esp = rows.length; $('pst').textContent = '';
    } catch (e) {
      if (e && e.cancelado) { f.lendo = false; App.redesenhar(); cancelou = true; msg('Leitura cancelada. As linhas já lidas foram mantidas.', 'info'); break; }
      falhou++; falhas.push(f); if (e && e.manual) tempor = true; f.erro = (e && e.message) || 'erro desconhecido'; msg('Erro na leitura: ' + f.erro + ' Nada foi perdido: use “Tentar novamente” na foto.', 'erro');
    }
    f.lendo = false; App.redesenhar(); desenharPend();
  }
  busy = false; $('ler').classList.remove('load'); $('ler').disabled = false; $('lcanc').hidden = true; $('pst').textContent = ''; App.redesenhar(); desenharPend();
  if (falhou && !cancelou && tempor) agendarRep(falhas, ciclo);
  if (!falhou && !cancelou) { msg(pend.length ? pend.length + ' linha(s) lida(s). Confira cada uma na seção 3 antes de adicionar à planilha.' : 'Nenhuma linha encontrada. Ajuste as colunas, refaça a foto ou use “Digitar ficha”.'); if (pend.length) ver(); }
}
async function relerDuvidosos(rows, prov) {
  let n = 0;
  for (const r of rows) for (const k of CAMPOS) { if (n >= 12) return; if (r.st[k].nivel !== 'g' && r.box && r.box[k]) { try { await Leitura.reler(r, k, prov); n++; } catch (e) {} } }
}

/* ---------- conferência ---------- */
const pendBloq = r => CAMPOS.some(k => r.st[k].nivel !== 'g'), temVermelho = r => CAMPOS.some(k => r.st[k].nivel === 'r');
function aplicar(r, k, v, tipo) {
  v = FK[k](v || ''); if (tipo !== 'ilegivel' && !v && k !== 'email') { msg('Valor vazio. Use “Marcar ilegível” se não for possível ler.'); return false; }
  r.log.push({ campo: k, tipo, de: mask(k, r[k]), para: mask(k, v), em: Date.now() }); r[k] = v; r.res[k] = tipo; r.conf = false; if (tipo !== 'receita') r.verif = ''; consolidar(r); desenharPend(); return true;
}
function confirmarLinha(r) { CAMPOS.forEach(k => { if (r.st[k].nivel === 'y') { r.log.push({ campo: k, tipo: 'aceito', de: '', para: '', em: Date.now() }); r.res[k] = 'aceito'; } }); consolidar(r); r.conf = true; r.log.push({ campo: 'linha', tipo: 'confirmada', de: '', para: '', em: Date.now() }); desenharPend(); }
function cellP(r, k) {
  const td = document.createElement('td'); td.dataset.l = ROT[k]; const i = document.createElement('input'); i.type = 'text'; i.value = r[k] || ''; if (k === 'cpf') i.inputMode = 'numeric'; if (k === 'email') { i.inputMode = 'email'; i.autocapitalize = 'off'; i.placeholder = 'opcional'; }
  const s = r.st[k]; td.className = { g: 'g', y: 'w', r: 'e' }[s.nivel]; i.title = (k === 'cpf' && r.cpf ? regiao(r.cpf) + ' · ' : '') + 'Pontuação ' + s.score + '/100. ' + s.motivos.slice(0, 3).join(' ');
  i.addEventListener('change', () => { if (!aplicar(r, k, i.value.trim(), 'manual')) i.value = r[k] || ''; });
  const sm = document.createElement('small'); sm.textContent = s.score + ' · ' + { g: 'verde', y: 'amarelo', r: 'vermelho' }[s.nivel] + (s.humano ? ' · conferido' : ''); td.append(i, sm); return td;
}
function icBtn(nome, title, fn) { const b = document.createElement('button'); b.className = 'ic'; b.title = title; b.setAttribute('aria-label', title); b.appendChild(icone(nome)); b.onclick = fn; return b; }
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
    td.appendChild(btnRF(r)); td.appendChild(icBtn('trash', 'Remover linha', () => { const ff = App.fotos.find(x => x.id === r.foto); if (ff) ff.rem = (ff.rem || 0) + 1; freeRow(r); pend.splice(idx, 1); desenharPend(); }));
    tr.appendChild(td); tb.appendChild(tr);
    if (r.avisos.length) { const t2 = document.createElement('tr'), c = document.createElement('td'); c.colSpan = 5; c.className = 'sg'; c.textContent = '⚠ ' + r.avisos.join(' '); t2.appendChild(c); tb.appendChild(t2); }
  });
  const pr = pend.filter(r => r.conf && !pendBloq(r)).length, aw = pend.filter(r => !pendBloq(r) && !r.conf).length, bl = pend.length - pr - aw;
  $('rsum').textContent = pend.length ? pr + ' confirmada(s) · ' + aw + ' sem dúvidas aguardando confirmação · ' + bl + ' para resolver' : '';
  $('cfall').disabled = !aw; rotulo($('send'), pr ? 'Adicionar ' + pr + ' à lista' : 'Adicionar à lista'); $('send').disabled = !pr || busy; $('rev').hidden = !pend.length; $('revvazio').hidden = !!pend.length || !!rasc; $('rascbox').hidden = !(rasc && !pend.length);
  if (rasc && !pend.length) $('rasct').textContent = rasc.linhas.length + ' linha(s) salva(s) em ' + new Date(rasc.em).toLocaleString('pt-BR') + '. As fotos não são restauradas, mas as leituras e as suas correções sim.';
  salvarRascunho();
  document.querySelectorAll('.nbadge').forEach(e => { e.hidden = !pend.length; e.textContent = pend.length; });
}
$('cfall').onclick = () => { let n = 0; pend.forEach(r => { if (!pendBloq(r) && !r.conf) { r.conf = true; r.log.push({ campo: 'linha', tipo: 'confirmada', de: '', para: '', em: Date.now() }); n++; } }); desenharPend(); msg(n + ' registro(s) confirmado(s). Confirme apenas o que você conferiu com a ficha.'); };
$('rrec').onclick = () => { if (!rasc) return; pend = rasc.linhas.map(r => { r.crops = {}; r.src = Object.assign({ email: [] }, r.src); r.res = r.res || {}; consolidar(r); return r; }); const n = pend.length; rasc = null; desenharPend(); msg(n + ' linha(s) recuperada(s). Confira antes de adicionar à lista.', 'ok'); };
$('rdesc').onclick = () => confirmar('Descartar rascunho', 'A conferência salva neste navegador será apagada.', 'Descartar', () => { rasc = null; try { localStorage.removeItem('rascunho.v1'); } catch (e) { } desenharPend(); msg('Rascunho descartado.', 'info'); });
$('clr').onclick = () => { if (!pend.length) return; confirmar('Descartar conferência', 'As ' + pend.length + ' linha(s) em conferência serão descartadas. As fotos continuam na tela.', 'Descartar', () => { pend.forEach(freeRow); pend = []; Leitura.limparCache(); App.fotos.forEach(f => { f.lido = false; }); App.redesenhar(); desenharPend(); msg('Conferência descartada.', 'info'); }); };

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
  const tb = $('rcl'); tb.textContent = ''; r.src[k].forEach(x => { const tr = tb.insertRow(); tr.insertCell().textContent = FONTES[x.s] + (x.modelo ? ' · ' + x.modelo : x.m && x.m !== x.s ? ' (' + x.m + ')' : ''); { const c = tr.insertCell(); if (x.ileg) c.textContent = '(ilegível)'; else marcarDif(c, FK[k](x.v), r[k]); } tr.insertCell().textContent = x.c == null ? '—' : Math.round(x.c * 100) + '%'; });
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

/* ---------- listas ---------- */
const lerListas = () => { try { const a = JSON.parse(localStorage.getItem('listas.v1') || '[]'); return Array.isArray(a) ? a : []; } catch (e) { return []; } };
let listas = lerListas(), sel = localStorage.getItem('lista.sel') || '';
if (!listas.length) listas = [{ id: hex(4), nome: 'Geral', criada: Date.now() }];
saved.forEach(r => { if (!r.lista) r.lista = listas[0].id; });
if (!listas.some(l => l.id === sel)) sel = listas[0].id;
function gravarListas() { try { localStorage.setItem('listas.v1', JSON.stringify(listas)); localStorage.setItem('lista.sel', sel); } catch (e) { msg('Não foi possível gravar as listas neste navegador.', 'erro'); } }
const listaAtual = () => listas.find(l => l.id === sel) || listas[0], contagem = id => saved.filter(r => r.lista === id).length;
const plural = n => n + (n === 1 ? ' pessoa' : ' pessoas');
let nlModo = 'nova', nlCb = null;
function abrirNL(modo, cb) { nlModo = modo; nlCb = cb || null; $('nlt').textContent = modo === 'nova' ? 'Nova lista' : 'Renomear lista'; $('nlnome').value = modo === 'nova' ? '' : listaAtual().nome; $('nle').textContent = ''; $('nl').hidden = false; $('nlnome').focus(); }
function validarNome(n, ignorar) { n = n.trim().replace(/\s+/g, ' '); if (!n) return ['', 'Digite um nome para a lista.']; if (n.length > 60) return ['', 'O nome pode ter no máximo 60 caracteres.']; if (listas.some(l => l.id !== ignorar && norm(l.nome) === norm(n))) return ['', 'Já existe uma lista com esse nome.']; return [n, '']; }
$('nlok').onclick = () => {
  const [n, e] = validarNome($('nlnome').value, nlModo === 'renomear' ? sel : null); if (e) { $('nle').textContent = e; return; }
  if (nlModo === 'nova') { const l = { id: hex(4), nome: n, criada: Date.now() }; listas.push(l); sel = l.id; msg('Lista “' + n + '” criada.', 'ok'); } else { listaAtual().nome = n; msg('Lista renomeada para “' + n + '”.', 'ok'); }
  gravarListas(); $('nl').hidden = true; desenharListas(); desenharSalvos(); preencherDest(); if (nlCb) nlCb(listaAtual());
};
$('nlnome').addEventListener('keydown', e => { if (e.key === 'Enter') $('nlok').click(); });
$('nlcan').onclick = () => { $('nl').hidden = true; };
$('lnova').onclick = () => abrirNL('nova'); $('lren').onclick = () => abrirNL('renomear');
$('ldel').onclick = () => { const l = listaAtual(), n = contagem(l.id);
  confirmar('Excluir lista', 'A lista “' + l.nome + '”' + (n ? ' e ' + (n === 1 ? 'a pessoa dela serão apagadas' : 'as ' + n + ' pessoas dela serão apagadas') : ' será apagada') + ' deste navegador. Esta ação não pode ser desfeita.', 'Excluir', () => {
    saved = saved.filter(r => r.lista !== l.id); listas = listas.filter(x => x.id !== l.id); if (!listas.length) listas = [{ id: hex(4), nome: 'Geral', criada: Date.now() }]; sel = listas[0].id;
    gravar(); gravarListas(); desenharListas(); desenharSalvos(); preencherDest(); msg('Lista “' + l.nome + '” excluída.', 'ok'); }); };
function preencherDest(manter) {
  const s = $('dest'), atual = manter || s.value || sel; s.textContent = '';
  listas.forEach(l => { const o = document.createElement('option'); o.value = l.id; o.textContent = l.nome + ' (' + contagem(l.id) + ')'; s.appendChild(o); });
  const n = document.createElement('option'); n.value = '__nova'; n.textContent = '＋ Nova lista…'; s.appendChild(n); s.value = listas.some(l => l.id === atual) ? atual : sel;
}
$('dest').onchange = () => { if ($('dest').value === '__nova') { const antes = sel; abrirNL('nova', l => preencherDest(l.id)); preencherDest(antes); } };
function desenharListas() {
  const c = $('lcards'); c.textContent = '';
  listas.forEach(l => { const b = document.createElement('button'); b.className = 'lcard' + (l.id === sel ? ' on' : ''); const t = document.createElement('b'), s2 = document.createElement('span'); t.textContent = l.nome; s2.textContent = plural(contagem(l.id)); b.append(t, s2);
    b.onclick = () => { sel = l.id; gravarListas(); desenharListas(); desenharSalvos(); }; c.appendChild(b); });
}
/* adicionar pessoa manualmente */
function abrirPP() { $('ppl').textContent = 'Lista: ' + listaAtual().nome; ['ppn', 'ppc', 'ppd', 'ppm'].forEach(i => { $(i).value = ''; }); $('ppe').textContent = ''; $('pp').hidden = false; $('ppn').focus(); }
[['ppn', 'nome'], ['ppc', 'cpf'], ['ppd', 'nascimento'], ['ppm', 'email']].forEach(([id, k]) => $(id).addEventListener('change', () => { $(id).value = FK[k]($(id).value); }));
$('ppok').onclick = () => {
  const v = { nome: FK.nome($('ppn').value), cpf: FK.cpf($('ppc').value), nascimento: FK.nascimento($('ppd').value), email: FK.email($('ppm').value) }, mau = CAMPOS.find(k => k === 'email' ? (!!v.email && !validoK(k, v.email)) : (!v[k] || !validoK(k, v[k])));
  if (mau) { $('ppe').textContent = { nome: 'Digite o nome completo (nome e sobrenome).', cpf: 'CPF inválido ou incompleto.', nascimento: 'Data inválida. Use DD/MM/AAAA.', email: 'E-mail inválido. Use o formato nome@provedor.com ou deixe em branco.' }[mau]; return; }
  if (saved.some(r => r.lista === sel && dig(r.cpf) === dig(v.cpf))) { $('ppe').textContent = 'Este CPF já está nesta lista.'; return; }
  saved.push({ id: hex(8), lista: sel, nome: v.nome, cpf: v.cpf, nascimento: v.nascimento, email: v.email, em: Date.now(), ficha: 'manual', linha: null });
  gravar(); $('pp').hidden = true; desenharListas(); desenharSalvos(); preencherDest(); msg(v.nome + ' foi adicionada(o) à lista “' + listaAtual().nome + '”.', 'ok');
};
$('ppcan').onclick = () => { $('pp').hidden = true; }; $('ladd').onclick = abrirPP;

/* ---------- verificação final e planilha ---------- */
function verificar() {
  const dest = $('dest').value && $('dest').value !== '__nova' ? $('dest').value : sel, prontas = [], bloq = [], avisos = [], idx = {}, sv = {}, perm = $('odup').checked;
  pend.forEach(r => { const d = dig(r.cpf); if (d) (idx[d] = idx[d] || []).push(r); }); saved.filter(r => r.lista === dest).forEach(r => { sv[dig(r.cpf)] = r; });
  pend.forEach(r => {
    const mot = []; if (!r.conf) mot.push('aguardando sua confirmação visual');
    CAMPOS.forEach(k => { if (!r[k]) { if (!OPCIONAIS[k]) mot.push(ROT[k] + ' vazio'); } else if (!validoK(k, r[k])) mot.push(ROT[k] + ' inválido'); if (r.st[k].nivel !== 'g') mot.push(ROT[k] + ' precisa de conferência'); });
    const d = dig(r.cpf);
    if (d && idx[d].length > 1) mot.push('CPF repetido nesta conferência');
    if (d && idx[d].some(x => x !== r && norm(x.nome) !== norm(r.nome))) mot.push('mesmo CPF com nomes diferentes nesta conferência');
    if (d && sv[d] && !perm) mot.push('CPF já está na lista de destino');
    if (d && sv[d] && norm(sv[d].nome) !== norm(r.nome)) mot.push('mesmo CPF com outro nome na lista de destino');
    r.bloq = [...new Set(mot)]; (r.bloq.length ? bloq : prontas).push(r);
  });
  App.fotos.filter(f => f.lido && f.rem).forEach(f => avisos.push('Ficha ' + f.ficha + ': ' + f.rem + ' linha(s) lida(s) foram removidas manualmente.'));
  return { prontas, bloq, avisos };
}
function mostrarRel(V) { const el = $('rep'); el.textContent = ''; if (!V.bloq.length && !V.avisos.length) return; const ul = document.createElement('ul');
  V.bloq.forEach(r => { const li = document.createElement('li'); li.textContent = 'Ficha ' + r.ficha + ', linha ' + r.n + ': ' + r.bloq.join('; ') + '.'; ul.appendChild(li); });
  V.avisos.forEach(t => { const li = document.createElement('li'); li.textContent = t; ul.appendChild(li); }); el.appendChild(ul); }
$('send').onclick = () => {
  const V = verificar(); mostrarRel(V); if (!V.prontas.length) { msg('Nenhum registro está pronto. Veja o relatório de verificação.', 'erro'); return; }
  const dest = $('dest').value && $('dest').value !== '__nova' ? $('dest').value : sel, L = listas.find(l => l.id === dest) || listaAtual();
  let jaTinha = 0; const enviadas = [];
  V.prontas.forEach(r => { if (saved.some(x => x.lista === L.id && x.ficha === r.ficha && x.linha === r.n)) { jaTinha++; enviadas.push(r); return; } enviadas.push(r); saved.push({ id: hex(8), lista: L.id, nome: r.nome, cpf: r.cpf, nascimento: r.nascimento, email: r.email || '', verif: r.verif || '', em: Date.now(), ficha: r.ficha, linha: r.n, orig: r.orig, nv0: r.nv0, res: r.res, log: r.log.slice(-20) }); freeRow(r); });
  pend = pend.filter(r => !V.prontas.includes(r)); sel = L.id; gravar(); gravarListas(); desenharPend(); desenharListas(); desenharSalvos(); preencherDest(); mostrarRel(verificar());
  msg(plural(V.prontas.length - jaTinha) + ' adicionada(s) à lista “' + L.nome + '”.' + (jaTinha ? ' ' + jaTinha + ' já estava(m) na lista e não foi(ram) duplicada(s).' : '') + (pend.length ? ' Ainda em conferência: ' + pend.length + '.' : ''), 'ok');
};
const FILT = r => { const v = $('flt').value; return v === 'rec' ? r.verif === 'ok' : v === 'nrec' ? r.verif !== 'ok' : v === 'alerta' ? (!cpfOk(r.cpf) || !dataOk(r.nascimento) || (!!r.email && !emailOk(r.email))) : v === 'corr' ? !!(r.orig && CAMPOS.some(k => r[k] !== r.orig[k])) : true; };
function desenharSalvos() {
  const L = listaAtual(), todos = saved.filter(r => r.lista === L.id), tb = $('rows'); tb.textContent = ''; $('ltit').textContent = L.nome; $('cnt').textContent = todos.length;
  $('lvazio').hidden = todos.length > 0; $('rows').parentNode.hidden = !todos.length; $('csv').disabled = $('copy').disabled = !todos.length;
  const cont = {}; todos.forEach(r => { const d = dig(r.cpf); cont[d] = (cont[d] || 0) + 1; });
  const vis = todos.filter(FILT); if (todos.length && !vis.length) { const tr = tb.insertRow(), td = tr.insertCell(); td.colSpan = 5; td.className = 'empty'; td.textContent = 'Nenhuma pessoa corresponde a este filtro.'; }
  vis.forEach(r => {
    const tr = tb.insertRow(); tr.title = r.ficha ? (r.ficha === 'manual' ? 'Adicionada manualmente' : 'Ficha ' + r.ficha + ' · linha ' + r.linha) : '';
    CAMPOS.forEach(k => { const td = tr.insertCell(); td.dataset.l = ROT[k]; const i = document.createElement('input'); i.type = 'text'; i.value = r[k] || '';
      const cls = () => { td.className = (k === 'cpf' && !cpfOk(r.cpf)) || (k === 'nascimento' && !dataOk(r.nascimento)) || (k === 'email' && r.email && !emailOk(r.email)) ? 'e' : (k === 'cpf' && cont[dig(r.cpf)] > 1) ? 'w' : ''; }; cls();
      i.addEventListener('change', () => { const v = FK[k](i.value.trim()); if (!v && k !== 'email') { i.value = r[k]; msg('Este campo não pode ficar vazio.', 'erro'); return; } r[k] = v; r.verif = ''; i.value = v; r.pos = Object.assign({}, r.pos, { [k]: true }); cls(); gravar(); msg('Alteração salva.', 'ok'); }); td.appendChild(i); });
    { const ta = tr.insertCell(), bx = document.createElement('div'); bx.className = 'bar'; ta.appendChild(bx); bx.append(btnRF(r), icBtn('trash', 'Remover da lista', () => confirmar('Remover pessoa', 'Remover ' + r.nome + ' da lista “' + L.nome + '”?', 'Remover', () => { saved = saved.filter(x => x !== r); gravar(); desenharListas(); desenharSalvos(); preencherDest(); msg('Pessoa removida da lista.', 'ok'); }))); }
  });
  desenharListas();
}
$('flt').onchange = desenharSalvos;
const q = v => '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"', nomeLista = id => (listas.find(l => l.id === id) || {}).nome || '';
function toCsv(todas) { const rs = todas ? saved : saved.filter(r => r.lista === sel);
  return '\ufeff' + ['Lista;Nome;CPF;Data de nascimento;E-mail;Conferido na Receita;Ficha;Linha;Situação da leitura'].concat(rs.map(r => [q(nomeLista(r.lista)), q(r.nome), q(r.cpf), q(r.nascimento), q(r.email || ''), q(r.verif === 'ok' ? 'Sim' : 'Não'), q(r.ficha || ''), q(r.linha || ''), q(r.ficha === 'manual' ? 'Digitado manualmente' : r.orig && CAMPOS.some(k => r[k] !== r.orig[k]) ? 'Corrigido por pessoa' : 'Leitura automática')].join(';'))).join('\r\n'); }
function baixar(texto, arquivo) { const a = document.createElement('a'), u = URL.createObjectURL(new Blob([texto], { type: 'text/csv;charset=utf-8' })); a.href = u; a.download = arquivo; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 2000); msg('Arquivo ' + arquivo + ' gerado.', 'ok'); }
const slug = n => norm(n).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'lista';
$('csv').onclick = () => baixar(toCsv(false), 'lista-' + slug(listaAtual().nome) + '.csv');
$('csvtodas').onclick = () => { if (!saved.length) { msg('Nenhuma pessoa nas listas ainda.', 'erro'); return; } baixar(toCsv(true), 'todas-as-listas.csv'); };
$('copy').onclick = async () => { try { await navigator.clipboard.writeText(saved.filter(r => r.lista === sel).map(r => [r.nome, r.cpf, r.nascimento, r.email || ''].join('\t')).join('\n')); msg('Copiado. Cole direto no Excel.', 'ok'); } catch (e) { msg('Não foi possível copiar.', 'erro'); } };
$('apag').onclick = () => confirmar('Apagar todas as listas', 'Todas as listas e pessoas deste navegador serão apagadas. Exporte o CSV antes se precisar.', 'Apagar tudo', () => { saved = []; listas = [{ id: hex(4), nome: 'Geral', criada: Date.now() }]; sel = listas[0].id; gravar(); gravarListas(); desenharListas(); desenharSalvos(); preencherDest(); msg('Todas as listas foram apagadas.', 'ok'); });
$('retb').onclick = () => { const dias = +$('ret').value, lim = Date.now() - dias * 864e5, n = saved.filter(r => r.em && r.em < lim).length;
  if (!n) { msg('Nenhuma pessoa adicionada há mais de ' + dias + ' dias.', 'info'); return; }
  confirmar('Apagar pessoas antigas', n + ' pessoa(s) adicionadas há mais de ' + dias + ' dias serão apagadas das listas.', 'Apagar', () => { saved = saved.filter(r => !r.em || r.em >= lim); gravar(); desenharListas(); desenharSalvos(); preencherDest(); msg(n + ' pessoa(s) apagada(s).', 'ok'); }); };

/* ---------- Receita Federal: a página abre a consulta e registra o que VOCÊ informar (não consulta sozinha) ---------- */
const RF_URL = 'https://servicos.receita.fazenda.gov.br/servicos/cpf/consultasituacao/consultapublica.asp';
let rfR = null;
const RFV = { ok: ['check', 'Conferido na Receita', 'v-ok'], data: ['alert', 'Data divergente na Receita', 'v-data'], nome: ['alert', 'Nome divergente da Receita', 'v-data'], cpf: ['x', 'CPF não encontrado na Receita', 'v-cpf'] };
function btnRF(r) { const v = RFV[r.verif] || ['search', 'Conferir CPF na Receita Federal (copia o CPF)', '']; const b = icBtn(v[0], v[1], () => abrirRF(r)); if (v[2]) b.classList.add(v[2]); return b; }
function abrirRF(r) {
  if (dig(r.cpf).length !== 11) { msg('Este registro ainda não tem um CPF completo para consultar.', 'erro'); return; }
  rfR = r; try { if (navigator.clipboard) navigator.clipboard.writeText(dig(r.cpf)); } catch (e) { /* sem acesso à área de transferência */ }
  window.open(RF_URL, '_blank', 'noopener');
  $('rfi').textContent = 'CPF ' + r.cpf + ' copiado. Na página da Receita, cole o CPF, digite a data ' + r.nascimento + ', resolva a verificação e consulte. Depois informe aqui o que apareceu. Esta página não consulta a Receita sozinha: ela só registra o que você informar.';
  $('rfs').value = ''; $('rfn').value = ''; $('rfr').textContent = ''; $('rf').hidden = false;
}
function setRF(r, k, v) { if (r.st) return aplicar(r, k, v, 'receita'); r[k] = FK[k](v); r.pos = Object.assign({}, r.pos, { [k]: true }); gravar(); desenharSalvos(); return true; }
function marcarRF(r, v) { r.verif = v; if (r.st) desenharPend(); else { gravar(); desenharSalvos(); } }
function rfRes(cls, texto, btns) { const v = $('rfr'); v.textContent = ''; const p = document.createElement('p'); p.className = 'vr ' + cls; p.textContent = texto; v.appendChild(p); (btns || []).forEach(b => v.appendChild(b)); }
$('rfab').onclick = () => { if (rfR) window.open(RF_URL, '_blank', 'noopener'); };
$('rffe').onclick = () => { $('rf').hidden = true; };
$('rfok').onclick = () => {
  const r = rfR; if (!r) return; const s = $('rfs').value, n = $('rfn').value.trim();
  if (!s) return rfRes('w', 'Escolha o resultado da consulta.');
  if (s === 'dt') { marcarRF(r, 'data'); const m = String(r.nascimento).match(/^(\d\d)\/(\d\d)\/(\d{4})$/), alt = m && +m[1] <= 12 && +m[2] <= 12 && m[1] !== m[2] ? m[2] + '/' + m[1] + '/' + m[3] : null;
    return rfRes('e', 'A Receita encontrou o CPF, mas a data não confere. Releia a data na ficha' + (alt ? ' ou teste com dia e mês trocados' : '') + '.', alt ? [chipB('Usar ' + alt, () => { setRF(r, 'nascimento', alt); marcarRF(r, ''); rfRes('w', 'Data alterada para ' + alt + '. Consulte a Receita de novo para confirmar.'); })] : []); }
  if (s === 'nf') { marcarRF(r, 'cpf'); const cs = cpfHip(r);
    return rfRes('e', 'CPF não encontrado: provavelmente há um dígito lido errado.' + (cs.length ? ' Sugestões com base na imagem:' : ' Releia o CPF na ficha.'), cs.map(c => chipB(c, () => { setRF(r, 'cpf', c); marcarRF(r, ''); rfRes('w', 'CPF alterado. Consulte a Receita de novo para confirmar.'); }))); }
  if (!n) return rfRes('w', 'Digite o nome que a Receita mostrou.');
  const sm = sim(r.nome, n), of = titulo(n), nota = s === 'x' ? ' Atenção: a situação do CPF não é regular; avise o responsável.' : '';
  if (sm >= 0.999) { marcarRF(r, 'ok'); return rfRes('ok', '✔ Conferido: nome, CPF e data batem com a Receita.' + nota); }
  const usar = () => chipB('Usar o nome da Receita', () => { setRF(r, 'nome', of); marcarRF(r, 'ok'); rfRes('ok', '✔ Nome corrigido para o oficial e conferido.' + nota); });
  if (sm >= 0.6) return rfRes('w', 'O nome difere da ficha (' + Math.round(sm * 100) + '% parecido). Como a Receita aceitou o CPF e a data, o nome oficial é o mais confiável: ' + of, [usar(), chipB('Manter o da ficha', () => { marcarRF(r, 'nome'); rfRes('w', 'Mantido e marcado como divergente.'); })]);
  const cs = cpfHip(r);
  rfRes('e', 'Nome muito diferente do da ficha: o CPF pode ser de outra pessoa ou ter sido lido errado. Confira a ficha.' + (cs.length ? ' Se o CPF estiver errado, tente:' : ''), [usar(), chipB('Marcar como divergente', () => marcarRF(r, 'nome'))].concat(cs.map(c => chipB(c, () => { setRF(r, 'cpf', c); marcarRF(r, ''); rfRes('w', 'CPF alterado. Consulte novamente.'); }))));
};

/* ---------- configuração ---------- */
const cfg = Leitura.cfg; $('cu').value = cfg.url; $('ct').value = cfg.token; $('cgk').value = cfg.gkey; $('cgm').value = cfg.gmodel; $('cgr').value = cfg.greserva.join(', '); $('gauto').checked = localStorage.getItem('g.auto') !== '0';
$('gauto').addEventListener('change', () => { localStorage.setItem('g.auto', $('gauto').checked ? '1' : '0'); if (!$('gauto').checked) cancelarRep(); });
$('cgr').addEventListener('change', () => { cfg.greserva = $('cgr').value; msg('Modelos reserva salvos.', 'ok'); });
$('cmod').onclick = async () => { const b = $('cmod'); cfg.gkey = $('cgk').value; b.classList.add('load'); b.disabled = true; $('cmst').textContent = '';
  try { const ms = await Leitura.listarModelos(); $('cgml').textContent = ''; ms.forEach(m => { const o = document.createElement('option'); o.value = m; $('cgml').appendChild(o); }); $('cmst').textContent = ms.length ? ms.length + ' modelo(s) disponíveis: ' + ms.slice(0, 8).join(', ') + (ms.length > 8 ? '…' : '') + '. Clique nos campos de modelo para escolher.' : 'Nenhum modelo com generateContent encontrado para esta chave.'; }
  catch (e) { $('cmst').textContent = 'Falha: ' + (e && e.message || 'erro') + '.'; }
  finally { b.classList.remove('load'); b.disabled = false; } }; $('cauto').checked = false;
function aplicarProvedores(ps) {
  const out = $('cprov'), antes = new Map([...out.querySelectorAll('input')].map(i => [i.value, i.checked])); out.textContent = '';
  ps.forEach(p => { const l = document.createElement('label'), c = document.createElement('input'); c.type = 'checkbox'; c.value = p; c.checked = antes.has(p) ? antes.get(p) : true; l.append(c, ' ' + (p === 'gemini' ? 'Gemini (somente fichas fictícias)' : FONTES[p] || p)); out.appendChild(l); });
}
$('ctest').onclick = async () => {
  const bt = $('ctest'); bt.classList.add('load'); bt.disabled = true;
  cfg.url = $('cu').value; cfg.token = $('ct').value; cfg.gkey = $('cgk').value; cfg.gmodel = $('cgm').value; cfg.greserva = $('cgr').value; const out = $('cprov'); out.textContent = ''; $('cst').textContent = 'Testando…';
  try { const ps = await Leitura.testar(); if (!ps.length) { $('cst').textContent = 'Servidor conectado, mas sem provedor configurado.'; return; }
    aplicarProvedores(ps);
    $('cst').textContent = 'Conectado. Provedores: ' + ps.join(', ') + '.'; }
  catch (e) { $('cst').textContent = 'Falha: ' + (e && e.message || 'sem resposta') + '.'; }
  finally { bt.classList.remove('load'); bt.disabled = false; }
};
Leitura.aoUso = u => {
  const g = u.gemini || 0, t = u.gemini_tent || 0, o = []; if (u.google) o.push('Google Vision ' + u.google); if (u.azure) o.push('Azure ' + u.azure);
  $('uso').textContent = 'Neste mês (só deste navegador): Gemini ' + g + (g === 1 ? ' leitura concluída' : ' leituras concluídas') + (t > g ? ' · ' + t + ' tentativas enviadas ao Google (inclui repetições por alta demanda e testes de conexão)' : '') + (o.length ? ' · ' + o.join(', ') : '') + '.' + ((u.google || 0) >= 800 ? ' Perto do limite gratuito do Google: confira a cota no console.' : '');
};
$('uzero').onclick = () => { Leitura.Uso.zerar(); msg('Contador do mês zerado.', 'ok'); };
Leitura.aoUso(Leitura.Uso.ler());
[['grpm', 'g.rpm', 8], ['gconc', 'g.conc', 1], ['gtent', 'g.tent', 5], ['gdia', 'g.dia', 0]].forEach(([id, k, pad]) => { const el = $(id); el.value = localStorage.getItem(k) || pad; el.addEventListener('change', () => { const v = Math.max(0, Math.round(+el.value || 0)); localStorage.setItem(k, v); msg('Ajuste salvo.', 'ok'); }); });
$('ler').onclick = () => lerTodas(true);
$('lcal').onclick = () => { const f = App.fotos[App.fotos.length - 1]; if (!f) { msg('Receba uma foto de ficha primeiro.'); return; } Layout.abrir(f); };
/* ---------- contas do Gemini: salvas neste navegador, conectam sozinhas ao abrir ---------- */
const CK = 'g.contas.v1', CA = 'g.conta.ativa';
let contas = (() => { try { const a = JSON.parse(localStorage.getItem(CK) || '[]'); return Array.isArray(a) ? a : []; } catch (e) { return []; } })();
const abertas = {}; let ultVerif = 0, pendenteUnlock = null; // abertas: id -> chave em claro, só na memória desta aba
const contaAtiva = () => contas.find(c => c.id === localStorage.getItem(CA)) || null;
function gravarContas() { try { localStorage.setItem(CK, JSON.stringify(contas)); return true; } catch (e) { msg('Não foi possível salvar as contas neste navegador.', 'erro'); return false; } }
const bytes64 = b => btoa(String.fromCharCode(...new Uint8Array(b))), deBytes64 = t => Uint8Array.from(atob(t), c => c.charCodeAt(0));
async function chaveSenha(senha, sal) { const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(senha), 'PBKDF2', false, ['deriveKey']); return crypto.subtle.deriveKey({ name: 'PBKDF2', salt: sal, iterations: 250000, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']); }
async function cifrar(texto, senha) { const sal = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12)), k = await chaveSenha(senha, sal); return { s: bytes64(sal), i: bytes64(iv), c: bytes64(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, k, new TextEncoder().encode(texto))) }; }
async function decifrar(enc, senha) { const k = await chaveSenha(senha, deBytes64(enc.s)); return new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: deBytes64(enc.i) }, k, deBytes64(enc.c))); }
function pilula(estado, texto, dica) { const b = $('gpill'); b.className = 'pill ' + estado; b.textContent = texto; b.title = dica || ''; }
function desenharContas() {
  const s = $('gconta'), at = localStorage.getItem(CA) || ''; s.textContent = '';
  contas.forEach(c => { const o = document.createElement('option'); o.value = c.id; o.textContent = c.nome + (c.enc ? ' · com senha' : ''); s.appendChild(o); });
  const n = document.createElement('option'); n.value = '__nova'; n.textContent = contas.length ? '＋ Nova conta…' : 'Nenhuma conta salva: preencha abaixo'; s.appendChild(n); s.value = contas.some(c => c.id === at) ? at : '__nova';
}
function preencher(c, chave) { $('gnome').value = c ? c.nome : ''; $('cgk').value = chave || ''; $('cgm').value = c ? c.modelo : ''; $('cgr').value = c ? c.reserva || '' : ''; $('glembrar').checked = true; $('gsenha').value = ''; $('gsenha').placeholder = c && c.enc ? 'senha já definida (deixe em branco para manter)' : 'opcional'; }
async function conectarGemini(silencioso) {
  const c = contaAtiva(); pilula('run', 'Gemini: conectando…');
  try { const ps = await Leitura.testar({ leve: true, soGemini: true }); aplicarProvedores(ps); ultVerif = Date.now(); const nome = (c && c.nome) || 'conta desta aba';
    pilula('ok', 'Gemini · ' + nome, 'Modelo ' + cfg.gmodel + '. Clique para abrir as configurações.'); $('gst').textContent = 'Conectado com “' + nome + '” (modelo ' + cfg.gmodel + ').'; }
  catch (e) { pilula('bad', 'Gemini: não conectou', e.message); $('gst').textContent = 'Falha: ' + e.message; if (!silencioso) msg(e.message, 'erro'); }
}
async function ativarConta(id, conectar) {
  const c = contas.find(x => x.id === id); if (!c) return; localStorage.setItem(CA, id);
  const chave = c.enc ? abertas[id] : c.chave; if (!chave) { abrirUnlock(c); return; }
  cfg.gkey = chave; cfg.gmodel = c.modelo; cfg.greserva = c.reserva || ''; preencher(c, chave); desenharContas();
  if (conectar) await conectarGemini(false);
}
function abrirUnlock(c) { pendenteUnlock = c; $('dsbn').textContent = 'Conta “' + c.nome + '”'; $('dsbs').value = ''; $('dsbe').textContent = ''; pilula('bad', 'Gemini: bloqueada', 'Digite a senha da conta para conectar.'); $('dsb').hidden = false; $('dsbs').focus(); }
$('dsbok').onclick = async () => {
  const c = pendenteUnlock; if (!c) return;
  try { abertas[c.id] = await decifrar(c.enc, $('dsbs').value); } catch (e) { $('dsbe').textContent = 'Senha incorreta.'; return; }
  $('dsb').hidden = true; pendenteUnlock = null; await ativarConta(c.id, true);
};
$('dsbs').addEventListener('keydown', e => { if (e.key === 'Enter') $('dsbok').click(); });
$('dsbcan').onclick = () => { $('dsb').hidden = true; };
$('gpill').onclick = () => { const c = contaAtiva(); if (c && c.enc && !abertas[c.id]) abrirUnlock(c); else irPara('config'); };
$('gconta').onchange = () => { const v = $('gconta').value; if (v === '__nova') { preencher(null, ''); $('gnome').focus(); } else ativarConta(v, true); };
$('gnova').onclick = () => { $('gconta').value = '__nova'; preencher(null, ''); $('gnome').focus(); };
$('gsalvar').onclick = async () => {
  const chave = $('cgk').value.trim(), modelo = $('cgm').value.trim(), reserva = $('cgr').value.trim(), senha = $('gsenha').value;
  if (!chave || !modelo) { msg('Informe a chave de API e o modelo do Gemini para salvar a conta.', 'erro'); return; }
  if (senha && senha.length < 4) { msg('Use uma senha de pelo menos 4 caracteres, ou deixe em branco.', 'erro'); return; }
  const nome = ($('gnome').value.trim() || 'Conta ' + (contas.length + 1)).slice(0, 40), existente = contas.find(c => c.id === $('gconta').value);
  if (contas.some(c => c.id !== (existente && existente.id) && norm(c.nome) === norm(nome))) { msg('Já existe uma conta com esse nome.', 'erro'); return; }
  if (existente && existente.enc && !senha && chave !== abertas[existente.id]) { msg('Para trocar a chave de uma conta protegida, digite a senha de novo.', 'erro'); return; }
  cfg.gkey = chave; cfg.gmodel = modelo; cfg.greserva = reserva;
  if (!$('glembrar').checked) { msg('Conta usada só nesta aba: não foi salva neste computador.', 'info'); await conectarGemini(false); return; }
  const c = existente || { id: hex(4) }; Object.assign(c, { nome, modelo, reserva });
  try { if (senha) { c.enc = await cifrar(chave, senha); delete c.chave; abertas[c.id] = chave; } else if (!c.enc) { c.chave = chave; } }
  catch (e) { msg('Não foi possível proteger a chave com senha neste navegador.', 'erro'); return; }
  if (!existente) contas.push(c); if (!gravarContas()) return; localStorage.setItem(CA, c.id); desenharContas(); $('gsenha').value = '';
  await conectarGemini(false); msg('Conta “' + nome + '” salva. Ela conecta sozinha quando você abrir o site.', 'ok');
};
$('gexcl').onclick = () => {
  const c = contas.find(x => x.id === $('gconta').value); if (!c) { msg('Escolha uma conta salva para excluir.', 'erro'); return; }
  confirmar('Excluir conta', 'A chave salva da conta “' + c.nome + '” será apagada deste navegador. Para invalidá-la no Google, apague a chave também no AI Studio.', 'Excluir', () => {
    contas = contas.filter(x => x.id !== c.id); delete abertas[c.id]; gravarContas();
    if (localStorage.getItem(CA) === c.id) { localStorage.removeItem(CA); cfg.gkey = ''; cfg.gmodel = ''; cfg.greserva = ''; preencher(null, ''); pilula('off', 'Gemini: sem conta', 'Clique para salvar uma conta do Gemini.'); $('cprov').textContent = ''; $('gst').textContent = ''; }
    desenharContas(); msg('Conta excluída.', 'ok'); });
};
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && contaAtiva() && cfg.gkey && Date.now() - ultVerif > 30 * 60 * 1000) conectarGemini(true); });
function iniciarContas() {
  desenharContas(); const c = contaAtiva();
  if (!c) { pilula('off', 'Gemini: sem conta', 'Clique para salvar uma conta do Gemini.'); return; }
  if (c.enc) { abrirUnlock(c); return; }
  ativarConta(c.id, true);
}

window.Planilha = { aplicar, confirmarLinha, verificar, toCsv, irPara, get pend() { return pend; }, set pend(v) { pend = v; desenharPend(); }, get saved() { return saved; }, get listas() { return listas; }, get sel() { return sel; }, lerTodas, desenharSalvos };
gravar(); gravarListas(); preencherDest(); desenharPend(); desenharSalvos(); irPara('fotos'); iniciarContas(); if (rasc) msg('Há uma conferência não finalizada. Abra “Conferência” para recuperar.', 'info');
})();
