(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const hex = n => [...crypto.getRandomValues(new Uint8Array(n))].map(b => b.toString(16).padStart(2, '0')).join('');
  const [ID, TOKEN] = location.hash.slice(1).split('.');
  history.replaceState(null, '', location.pathname); // tira o código da barra de endereço e do histórico
  const st = (estado, txt) => { $('st').className = 'passo ' + estado; $('st').querySelector('span').textContent = txt; };
  if (!/^ficha-[0-9a-f]{24}$/.test(ID || '') || !/^[0-9a-f]{32}$/.test(TOKEN || '')) { st('erro', 'Código de pareamento ausente ou inválido. Leia o QR code do computador de novo.'); $('cam').disabled = $('gal').disabled = true; return; }
  const CH = 32 * 1024, pendentes = new Map(), SJ = o => JSON.stringify(o);
  let peer = null, conn = null, ligado = false, limite = null, tent = 0, fila = Promise.resolve();
  const item = (id, txt) => { let e = document.getElementById('f' + id); if (!e) { e = document.createElement('div'); e.id = 'f' + id; $('lista').prepend(e); } e.textContent = txt; };
  const pausa = () => new Promise(r => setTimeout(r));
  const drena = dc => new Promise(r => { if (!dc || dc.bufferedAmount < 1048576) return r(); dc.bufferedAmountLowThreshold = 262144; dc.onbufferedamountlow = () => { dc.onbufferedamountlow = null; r(); }; });

  async function preparar(file) { // reduz para envio rápido (lado maior 2200 px, JPEG 85%)
    const bm = await createImageBitmap(file), k = Math.min(1, 2200 / Math.max(bm.width, bm.height));
    const c = document.createElement('canvas'); c.width = Math.round(bm.width * k); c.height = Math.round(bm.height * k);
    c.getContext('2d').drawImage(bm, 0, 0, c.width, c.height); if (bm.close) bm.close();
    return (await new Promise(r => c.toBlob(r, 'image/jpeg', 0.85))).arrayBuffer();
  }
  async function mandar(id) {
    const p = pendentes.get(id), c = conn; if (!p || !ligado || !c) return;
    const total = p.buf.byteLength; c.send(SJ({ t: 'ini', id, tipo: 'image/jpeg', tam: total }));
    for (let o = 0, n = 0; o < total; o += CH, n++) {
      if (c !== conn || !ligado) return; // caiu no meio: será reenviada ao reconectar
      c.send(p.buf.slice(o, o + CH)); await drena(c.dataChannel);
      if (n % 16 === 0) { item(id, 'Enviando… ' + Math.round(o / total * 100) + '%'); await pausa(); }
    }
    if (c === conn && ligado) { c.send(SJ({ t: 'fim', id })); item(id, 'Enviada; aguardando confirmação…'); }
  }
  async function enviar(file) {
    const id = hex(8);
    try { item(id, 'Preparando…'); pendentes.set(id, { buf: await preparar(file) }); item(id, ligado ? 'Na fila de envio…' : 'Aguardando conexão com o computador…');
      if (ligado) fila = fila.then(() => mandar(id)); }
    catch (e) { pendentes.delete(id); item(id, 'Não foi possível preparar esta imagem.'); }
  }
  function falha(m) {
    clearTimeout(limite); ligado = false;
    if (tent < 3) { tent++; st('', m + ' Tentando de novo (' + tent + '/3)…'); setTimeout(conectar, 2000 * tent); }
    else { st('erro', m + ' Toque em “Tentar conectar de novo”.'); $('tent').hidden = false; }
  }
  function conectar() {
    ligado = false; $('tent').hidden = true; st('', 'Conectando ao computador…');
    try { if (peer) peer.destroy(); } catch (e) {}
    const meu = new Peer(); peer = meu;
    meu.on('error', e => { if (peer === meu) falha('Falha na conexão (' + e.type + ').'); });
    meu.on('open', () => {
      const c = meu.connect(ID, { reliable: true, serialization: 'raw' }); conn = c;
      c.on('open', () => c.send(SJ({ t: 'hello', token: TOKEN })));
      c.on('data', d => {
        if (typeof d !== 'string') return; let m; try { m = JSON.parse(d); } catch (e) { return; }
        if (m.t === 'ola') { clearTimeout(limite); ligado = true; tent = 0; st('ok', 'Conectado ao computador'); [...pendentes.keys()].forEach(i => { fila = fila.then(() => mandar(i)); }); }
        else if (m.t === 'ok') { pendentes.delete(m.id); item(m.id, '✔ Enviada ao computador' + (m.ms ? ' em ' + Math.max(1, Math.round(m.ms / 1000)) + ' s' : '')); }
        else if (m.t === 'erro') { pendentes.delete(m.id); item(m.id, '✖ Recusada: ' + m.motivo); }
      });
      c.on('close', () => { if (conn === c && ligado) falha('Desconectado do computador.'); });
      clearTimeout(limite); limite = setTimeout(() => { if (!ligado && peer === meu) falha('Não foi possível conectar.'); }, 20000);
    });
  }
  $('tent').onclick = () => { tent = 0; conectar(); };
  $('lim').onclick = () => { [...$('lista').children].forEach(e => { if (!pendentes.has(e.id.slice(1))) e.remove(); }); };
  $('cam').onchange = e => { [...e.target.files].forEach(enviar); e.target.value = ''; };
  $('gal').onchange = e => { [...e.target.files].forEach(enviar); e.target.value = ''; };
  conectar();
})();
