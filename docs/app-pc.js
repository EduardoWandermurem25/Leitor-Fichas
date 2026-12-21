(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const hex = n => [...crypto.getRandomValues(new Uint8Array(n))].map(b => b.toString(16).padStart(2, '0')).join('');
  const MAX_FOTOS = 50, MAX_BYTES = 15 * 1024 * 1024, VALE_MS = 20 * 60 * 1000;
  const fotos = [], vistos = new Set(), App = window.AppFotos = { fotos, aoDesenhar: null, redesenhar: () => desenhar() };
  let ID, TOKEN, peer = null, conn = null, atividade = Date.now(), relogio = null, ativa = false, rx = null;
  const passo = (id, estado, txt) => { const e = $(id); e.className = 'passo ' + estado; e.querySelector('span').textContent = txt; };
  const igual = (a, b) => { if (typeof a !== 'string' || a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0; };
  const link = () => location.href.replace(/[#?].*$/, '').replace(/[^/]*$/, '') + 'celular.html#' + ID + '.' + TOKEN;
  const rot = (b, t) => { const n = [...b.childNodes].find(x => x.nodeType === 3); if (n) n.textContent = ' ' + t; else b.append(' ' + t); };
  const env = (c, o) => { try { c.send(JSON.stringify(o)); } catch (e) {} };

  function desenhar() {
    const g = $('grade'); g.textContent = ''; $('n').textContent = fotos.length;
    if (!fotos.length) { const v = document.createElement('div'); v.className = 'vazio'; v.textContent = 'Nenhuma foto ainda. Leia o QR code com o celular e fotografe a primeira ficha.'; g.appendChild(v); }
    fotos.forEach((f, i) => {
      const d = document.createElement('div'); d.className = 'foto';
      const im = document.createElement('img'); im.src = f.url; im.alt = 'Foto ' + (i + 1);
      const b = document.createElement('div'), a = document.createElement('a'); a.href = f.url; a.download = 'ficha-' + (i + 1) + '.jpg'; a.textContent = 'Baixar';
      const x = document.createElement('button'); x.textContent = '✕'; x.title = 'Remover'; x.onclick = () => { URL.revokeObjectURL(f.url); if (f.proc) URL.revokeObjectURL(f.proc.url); fotos.splice(fotos.indexOf(f), 1); if (App.aoRemover) App.aoRemover(f); desenhar(); };
      b.append(a, x); d.append(im, b); g.appendChild(d); if (App.aoDesenhar) App.aoDesenhar(f, d, i);
    });
    passo('p3', fotos.length ? 'ok' : '', fotos.length ? fotos.length + ' foto(s) recebida(s)' : 'Nenhuma foto recebida ainda');
  }
  function receber(c, d) {
    atividade = Date.now();
    if (typeof d === 'string') {
      let m; try { m = JSON.parse(d); } catch (e) { return; }
      if (!m || typeof m.id !== 'string' || m.id.length > 64) return;
      if (m.t === 'ini') {
        if (vistos.has(m.id)) { env(c, { t: 'ok', id: m.id, ms: 0 }); rx = { ignorar: true, id: m.id }; return; }
        const recusa = x => { env(c, { t: 'erro', id: m.id, motivo: x }); rx = { ignorar: true, id: m.id }; };
        if (!['image/jpeg', 'image/png'].includes(m.tipo)) return recusa('tipo não aceito');
        if (!Number.isInteger(m.tam) || m.tam <= 0) return recusa('arquivo vazio');
        if (m.tam > MAX_BYTES) return recusa('arquivo grande demais');
        if (fotos.length >= MAX_FOTOS) return recusa('limite de fotos atingido');
        rx = { id: m.id, tipo: m.tipo, tam: m.tam, partes: [], recebido: 0, t0: Date.now() };
        passo('p3', '', 'Recebendo foto… 0%');
      } else if (m.t === 'fim') {
        if (!rx || rx.ignorar || rx.id !== m.id) return;
        if (rx.recebido !== rx.tam) { env(c, { t: 'erro', id: rx.id, motivo: 'transferência incompleta' }); rx = null; desenhar(); return; }
        { const blob = new Blob(rx.partes, { type: rx.tipo }), f = { id: rx.id, ficha: 'F' + Date.now().toString(36).toUpperCase().slice(-5) + fotos.length, blob, url: URL.createObjectURL(blob), tam: rx.tam }; fotos.push(f); vistos.add(rx.id); if (App.aoReceber) setTimeout(() => App.aoReceber(f), 0); }
        env(c, { t: 'ok', id: rx.id, ms: Date.now() - rx.t0 }); rx = null; desenhar();
      }
      return;
    }
    const buf = d instanceof ArrayBuffer ? d : (ArrayBuffer.isView(d) ? d.buffer.slice(d.byteOffset, d.byteOffset + d.byteLength) : null);
    if (!buf || !rx || rx.ignorar) return;
    rx.recebido += buf.byteLength;
    if (rx.recebido > rx.tam) { env(c, { t: 'erro', id: rx.id, motivo: 'excedeu o tamanho informado' }); rx = { ignorar: true, id: rx.id }; return; }
    rx.partes.push(buf); passo('p3', '', 'Recebendo foto… ' + Math.round(rx.recebido / rx.tam * 100) + '%');
  }
  async function tipoConexao(c) {
    try {
      const st = await c.peerConnection.getStats(); let par = null;
      st.forEach(r => { if (r.type === 'candidate-pair' && r.state === 'succeeded' && (r.nominated || r.selected)) par = r; });
      if (!par) return '';
      const l = st.get(par.localCandidateId), m = st.get(par.remoteCandidateId);
      return (l && l.candidateType === 'relay') || (m && m.candidateType === 'relay') ? 'via retransmissão (pode ser mais lento)' : 'conexão direta';
    } catch (e) { return ''; }
  }
  function encerrar(msg) {
    ativa = false; clearInterval(relogio);
    try { if (conn) conn.close(); if (peer) peer.destroy(); } catch (e) {}
    conn = null; peer = null; rx = null; $('qr').textContent = '';
    $('aviso').textContent = msg || 'Sessão encerrada. As fotos já recebidas continuam na tela.';
    passo('p1', 'erro', 'Sessão encerrada'); passo('p2', '', 'Sem celular conectado'); rot($('fim'), 'Nova sessão (novo QR code)');
  }
  function iniciar() {
    ID = 'ficha-' + hex(12); TOKEN = hex(16); ativa = true; atividade = Date.now(); rx = null;
    $('qr').textContent = ''; new QRCode($('qr'), { text: link(), width: 220, height: 220, correctLevel: QRCode.CorrectLevel.M });
    rot($('fim'), 'Encerrar sessão'); $('aviso').textContent = '';
    passo('p1', '', 'Conectando ao serviço de pareamento…'); passo('p2', '', 'Aguardando o celular ler o QR code');
    const meu = new Peer(ID); peer = meu;
    meu.on('open', () => passo('p1', 'ok', 'Serviço de pareamento conectado'));
    meu.on('error', e => passo('p1', 'erro', 'Falha no pareamento (' + e.type + '). Confira a internet; algumas redes bloqueiam este serviço.'));
    meu.on('disconnected', () => { try { meu.reconnect(); } catch (e) {} });
    meu.on('connection', c => {
      let ok = false; const tm = setTimeout(() => { if (!ok) c.close(); }, 10000);
      c.on('data', d => {
        atividade = Date.now();
        if (!ok) {
          let m = null; try { m = typeof d === 'string' ? JSON.parse(d) : null; } catch (e) {}
          if (m && m.t === 'hello' && igual(m.token, TOKEN)) {
            ok = true; clearTimeout(tm); if (conn && conn !== c) { try { conn.close(); } catch (e) {} } conn = c; rx = null;
            passo('p2', 'ok', 'Celular conectado'); env(c, { t: 'ola' });
            setTimeout(() => tipoConexao(c).then(t => { if (t && conn === c) passo('p2', 'ok', 'Celular conectado · ' + t); }), 1500);
          } else c.close();
          return;
        }
        receber(c, d);
      });
      c.on('close', () => { clearTimeout(tm); if (conn === c) { conn = null; rx = null; passo('p2', '', 'Celular desconectado; aguardando reconexão'); } });
    });
    clearInterval(relogio);
    relogio = setInterval(() => { if (Date.now() - atividade > VALE_MS) encerrar('Sessão encerrada por inatividade (20 min). Use “Nova sessão” para gerar outro QR code.'); }, 30000);
  }
  $('fim').onclick = () => (ativa ? encerrar() : iniciar());
  $('cp').onclick = async () => { if (!ativa) return; try { await navigator.clipboard.writeText(link()); $('aviso').textContent = 'Link copiado. Quem tiver o link pode enviar fotos para esta sessão.'; } catch (e) { $('aviso').textContent = 'Não foi possível copiar.'; } };
  addEventListener('beforeunload', () => fotos.forEach(f => URL.revokeObjectURL(f.url)));
  desenhar(); iniciar();
})();
