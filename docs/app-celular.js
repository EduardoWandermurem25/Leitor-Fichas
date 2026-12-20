(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const hex = n => [...crypto.getRandomValues(new Uint8Array(n))].map(b => b.toString(16).padStart(2, '0')).join('');
  const [ID, TOKEN] = location.hash.slice(1).split('.');
  history.replaceState(null, '', location.pathname); // tira o código da barra de endereço e do histórico
  const st = (estado, txt) => { $('st').className = 'passo ' + estado; $('st').querySelector('span').textContent = txt; };
  if (!/^ficha-[0-9a-f]{24}$/.test(ID || '') || !/^[0-9a-f]{32}$/.test(TOKEN || '')) { st('erro', 'Código de pareamento ausente ou inválido. Leia o QR code do computador de novo.'); $('cam').disabled = $('gal').disabled = true; return; }
  let peer = null, conn = null, ligado = false, espera = [], limite = null;
  const item = (id, txt) => { let e = document.getElementById('f' + id); if (!e) { e = document.createElement('div'); e.id = 'f' + id; $('lista').prepend(e); } e.textContent = txt; };

  async function preparar(file) {
    const bm = await createImageBitmap(file), k = Math.min(1, 2600 / Math.max(bm.width, bm.height));
    const c = document.createElement('canvas'); c.width = Math.round(bm.width * k); c.height = Math.round(bm.height * k);
    c.getContext('2d').drawImage(bm, 0, 0, c.width, c.height); if (bm.close) bm.close();
    const blob = await new Promise(r => c.toBlob(r, 'image/jpeg', 0.9));
    return blob.arrayBuffer();
  }
  function mandar(id, buf) { conn.send({ t: 'foto', id, tipo: 'image/jpeg', dados: buf }); item(id, 'Enviando… (' + Math.round(buf.byteLength / 1024) + ' KB)'); }
  async function enviar(file) {
    const id = hex(8);
    try { item(id, 'Preparando…'); const buf = await preparar(file); if (ligado) mandar(id, buf); else { espera.push([id, buf]); item(id, 'Aguardando conexão com o computador…'); } }
    catch (e) { item(id, 'Não foi possível preparar esta imagem.'); }
  }
  function conectar() {
    ligado = false; $('tent').hidden = true; st('', 'Conectando ao computador…');
    try { if (peer) peer.destroy(); } catch (e) {}
    peer = new Peer();
    peer.on('error', e => falha('Falha na conexão (' + e.type + ').'));
    peer.on('open', () => {
      conn = peer.connect(ID, { reliable: true });
      conn.on('open', () => conn.send({ t: 'hello', token: TOKEN }));
      conn.on('data', d => {
        if (!d) return;
        if (d.t === 'ola') { clearTimeout(limite); ligado = true; st('ok', 'Conectado ao computador'); espera.splice(0).forEach(([i, b]) => mandar(i, b)); }
        else if (d.t === 'ok') item(d.id, '✔ Enviada ao computador');
        else if (d.t === 'erro') item(d.id, '✖ Recusada: ' + d.motivo);
      });
      conn.on('close', () => { if (ligado) { ligado = false; falha('Desconectado do computador.'); } });
      limite = setTimeout(() => { if (!ligado) falha('Não foi possível conectar. Confira se a página do computador está aberta e se os dois aparelhos têm internet.'); }, 15000);
    });
  }
  function falha(m) { clearTimeout(limite); ligado = false; st('erro', m); $('tent').hidden = false; }
  $('tent').onclick = conectar;
  $('cam').onchange = e => { [...e.target.files].forEach(enviar); e.target.value = ''; };
  $('gal').onchange = e => { [...e.target.files].forEach(enviar); e.target.value = ''; };
  conectar();
})();
