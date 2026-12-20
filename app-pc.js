(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const hex = n => [...crypto.getRandomValues(new Uint8Array(n))].map(b => b.toString(16).padStart(2, '0')).join('');
  const ID = 'ficha-' + hex(12), TOKEN = hex(16), MAX_FOTOS = 50, MAX_BYTES = 15 * 1024 * 1024, VALE_MS = 20 * 60 * 1000;
  const fotos = []; let conn = null, peer = null, atividade = Date.now(), relogio = null;
  const passo = (id, estado, txt) => { const e = $(id); e.className = 'passo ' + estado; e.querySelector('span').textContent = txt; };
  const igual = (a, b) => { if (typeof a !== 'string' || a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0; };
  const link = () => location.href.replace(/[#?].*$/, '').replace(/[^/]*$/, '') + 'celular.html#' + ID + '.' + TOKEN;

  function desenhar() {
    const g = $('grade'); g.textContent = ''; $('n').textContent = fotos.length;
    fotos.forEach((f, i) => {
      const d = document.createElement('div'); d.className = 'foto';
      const im = document.createElement('img'); im.src = f.url; im.alt = 'Foto ' + (i + 1);
      const b = document.createElement('div'), a = document.createElement('a'); a.href = f.url; a.download = 'ficha-' + (i + 1) + '.jpg'; a.textContent = 'Baixar';
      const x = document.createElement('button'); x.textContent = '✕'; x.title = 'Remover'; x.onclick = () => { URL.revokeObjectURL(f.url); fotos.splice(fotos.indexOf(f), 1); desenhar(); };
      b.append(a, x); d.append(im, b); g.appendChild(d);
    });
  }
  function receber(c, d) {
    atividade = Date.now();
    if (!d || d.t !== 'foto' || typeof d.id !== 'string' || d.id.length > 64) return;
    const buf = d.dados instanceof ArrayBuffer ? d.dados : (ArrayBuffer.isView(d.dados) ? d.dados.buffer.slice(d.dados.byteOffset, d.dados.byteOffset + d.dados.byteLength) : null);
    const recusa = m => c.send({ t: 'erro', id: d.id, motivo: m });
    if (!buf || buf.byteLength === 0) return recusa('arquivo vazio');
    if (!['image/jpeg', 'image/png'].includes(d.tipo)) return recusa('tipo não aceito');
    if (buf.byteLength > MAX_BYTES) return recusa('arquivo grande demais');
    if (fotos.length >= MAX_FOTOS) return recusa('limite de fotos atingido');
    fotos.push({ id: d.id, url: URL.createObjectURL(new Blob([buf], { type: d.tipo })), tam: buf.byteLength });
    passo('p3', 'ok', fotos.length + ' foto(s) recebida(s)'); desenhar(); c.send({ t: 'ok', id: d.id });
  }
  function encerrar(msg) {
    clearInterval(relogio); try { if (conn) conn.close(); if (peer) peer.destroy(); } catch (e) {}
    $('qr').textContent = ''; $('aviso').textContent = msg || 'Sessão encerrada. Recarregue a página para parear de novo.';
    passo('p1', 'erro', 'Sessão encerrada');
  }
  function iniciar() {
    new QRCode($('qr'), { text: link(), width: 220, height: 220, correctLevel: QRCode.CorrectLevel.M });
    peer = new Peer(ID);
    peer.on('open', () => passo('p1', 'ok', 'Serviço de pareamento conectado'));
    peer.on('error', e => passo('p1', 'erro', 'Falha no pareamento (' + e.type + '). Confira a internet; algumas redes bloqueiam este serviço.'));
    peer.on('disconnected', () => { try { peer.reconnect(); } catch (e) {} });
    peer.on('connection', c => {
      let ok = false; const tm = setTimeout(() => { if (!ok) c.close(); }, 10000);
      c.on('data', d => {
        atividade = Date.now();
        if (!ok) {
          if (d && d.t === 'hello' && igual(d.token, TOKEN)) { ok = true; clearTimeout(tm); if (conn && conn !== c) { try { conn.close(); } catch (e) {} } conn = c; passo('p2', 'ok', 'Celular conectado'); c.send({ t: 'ola' }); }
          else c.close();
          return;
        }
        receber(c, d);
      });
      c.on('close', () => { clearTimeout(tm); if (conn === c) { conn = null; passo('p2', '', 'Celular desconectado; aguardando reconexão'); } });
    });
    relogio = setInterval(() => { if (Date.now() - atividade > VALE_MS) encerrar('Sessão encerrada por inatividade (20 min). Recarregue a página para parear de novo.'); }, 30000);
    $('cp').onclick = async () => { try { await navigator.clipboard.writeText(link()); $('aviso').textContent = 'Link copiado. Quem tiver o link pode enviar fotos para esta sessão.'; } catch (e) { $('aviso').textContent = 'Não foi possível copiar.'; } };
    $('fim').onclick = () => encerrar();
    addEventListener('beforeunload', () => fotos.forEach(f => URL.revokeObjectURL(f.url)));
  }
  iniciar();
})();
