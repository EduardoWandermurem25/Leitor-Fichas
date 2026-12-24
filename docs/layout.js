/* Calibração das colunas: o usuário arrasta 5 linhas verticais sobre uma foto para marcar nome, CPF, nascimento e e-mail (a assinatura fica fora). */
(function () {
'use strict';
const $ = id => document.getElementById(id);
const L = { f: null, x: [30, 330, 520, 690, 880], drag: -1, img: null };
function desenhar() {
  const cv = $('lc'), im = L.img; if (!im) return;
  const k = Math.min(1, Math.min(700, innerWidth - 60) / im.width); cv.width = Math.round(im.width * k); cv.height = Math.round(im.height * k);
  const x = cv.getContext('2d'); x.drawImage(im, 0, 0, cv.width, cv.height);
  const nomes = ['Nome', 'CPF', 'Nascimento', 'E-mail']; x.font = '14px sans-serif';
  L.x.forEach((v, i) => { const px = v / 1000 * cv.width; x.strokeStyle = '#3b82f6'; x.lineWidth = 3; x.beginPath(); x.moveTo(px, 0); x.lineTo(px, cv.height); x.stroke();
    if (i < 4) { const mx = (px + L.x[i + 1] / 1000 * cv.width) / 2; x.fillStyle = 'rgba(59,130,246,.9)'; x.fillText(nomes[i], mx - 20, 20); } });
}
(function () {
  const cv = $('lc'), pos = e => { const r = cv.getBoundingClientRect(); return (e.clientX - r.left) / r.width * 1000; };
  cv.addEventListener('pointerdown', e => { const p = pos(e); let b = -1, bd = 40; L.x.forEach((v, i) => { const d = Math.abs(v - p); if (d < bd) { bd = d; b = i; } }); L.drag = b; if (b >= 0) cv.setPointerCapture(e.pointerId); });
  cv.addEventListener('pointermove', e => { if (L.drag < 0) return; const i = L.drag, lo = i ? L.x[i - 1] + 20 : 0, hi = i < 4 ? L.x[i + 1] - 20 : 1000; L.x[i] = Math.max(lo, Math.min(hi, pos(e))); desenhar(); });
  const up = () => { L.drag = -1; }; cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
})();
async function abrir(f) {
  const bm = await createImageBitmap((f.proc && f.proc.blob) || f.blob), c = document.createElement('canvas'); c.width = bm.width; c.height = bm.height; c.getContext('2d').drawImage(bm, 0, 0); if (bm.close) bm.close();
  L.img = c; const g = Leitura.cfg.layout; L.x = g ? [g.nome[0], g.nome[1], g.cpf[1], g.nascimento[1], g.email ? g.email[1] : Math.min(990, g.nascimento[1] + 190)] : [30, 330, 520, 690, 880];
  $('lay').hidden = false; desenhar();
}
$('lsave').onclick = () => { const x = L.x, g = { nome: [x[0], x[1]], cpf: [x[1], x[2]], nascimento: [x[2], x[3]], email: [x[3], x[4]] }; Leitura.cfg.layout = g; localStorage.setItem('ocr.layout', JSON.stringify(g)); $('lay').hidden = true; $('lst').textContent = 'Colunas salvas.'; };
$('lauto').onclick = () => { Leitura.cfg.layout = null; localStorage.removeItem('ocr.layout'); $('lay').hidden = true; $('lst').textContent = 'Usando detecção automática (sem colunas).'; };
$('lfe').onclick = () => { $('lay').hidden = true; };
window.Layout = { abrir };
})();
