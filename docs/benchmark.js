#!/usr/bin/env node
'use strict';
// Compara provedores de OCR com fichas conferidas por uma pessoa.
// Uso:  node benchmark/benchmark.js --pasta ./fichas --provedores azure,google [--layout layout.json]
//       node benchmark/benchmark.js --autoteste        (só valida o próprio script, com dados sintéticos)
// Cada ficha: nome.jpg|png e nome.json com o gabarito: [{"nome":"...","cpf":"000.000.000-00","nascimento":"DD/MM/AAAA"}, ...]
const fs = require('fs'), path = require('path');
const { extrairRegistros } = require('../src/normalizar');
const arg = n => { const i = process.argv.indexOf('--' + n); return i < 0 ? null : (process.argv[i + 1] && !process.argv[i + 1].startsWith('--') ? process.argv[i + 1] : true); };
const dig = s => String(s || '').replace(/\D/g, ''), sa = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
const lc = s => String(s || '').toLowerCase().replace(/\s+/g, ' ').trim();
function cpfOk(c) { const d = dig(c); if (d.length !== 11 || /^(\d)\1+$/.test(d)) return false; for (const n of [9, 10]) { let t = 0; for (let i = 0; i < n; i++) t += +d[i] * (n + 1 - i); if ((t * 10) % 11 % 10 !== +d[n]) return false; } return true; }
function data(s) { s = String(s || '').trim(); const m = s.match(/^(\d{1,2})\D+(\d{1,2})\D+(\d{2,4})$/); if (!m) return s; let y = m[3]; if (y.length === 2) { const a = 2000 + +y; y = String(a <= new Date().getFullYear() - 14 ? a : 1900 + +y); } return m[1].padStart(2, '0') + '/' + m[2].padStart(2, '0') + '/' + y; }
function lev(a, b) { const d = Array.from({ length: a.length + 1 }, (_, i) => [i]); for (let j = 1; j <= b.length; j++) d[0][j] = j; for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); return d[a.length][b.length]; }
const sim = (a, b) => { a = sa(a); b = sa(b); const m = Math.max(a.length, b.length); return m ? 1 - lev(a, b) / m : 0; };
const cpfPos = (a, b) => { a = dig(a); b = dig(b); if (a.length !== 11 || b.length !== 11) return 0; let n = 0; for (let i = 0; i < 11; i++) if (a[i] === b[i]) n++; return n / 11; };

function parear(verdade, pred) { // associa cada linha verdadeira à melhor linha lida (cada uma usada uma vez)
  const usado = new Set(), pares = [];
  for (const v of verdade) { let bi = -1, bs = 0.35; pred.forEach((p, j) => { if (usado.has(j)) return; const s = sim(v.nome, p.nome.v) * .5 + cpfPos(v.cpf, p.cpf.v) * .5; if (s > bs) { bs = s; bi = j; } }); if (bi >= 0) usado.add(bi); pares.push({ v, p: bi >= 0 ? pred[bi] : null }); }
  return { pares, extras: pred.length - usado.size };
}
function pontuar(acc, verdade, pred) {
  const { pares, extras } = parear(verdade, pred); acc.extras += extras;
  for (const { v, p } of pares) {
    acc.linhas++; if (!p) { acc.naoDetectadas++; acc.cpfsErrados++; acc.cpfsErradosInvalidos++; continue; }
    acc.detectadas++; acc.nomeExato += lc(p.nome.v) === lc(v.nome); acc.nomeSemAcento += sa(p.nome.v) === sa(v.nome);
    const ok = dig(p.cpf.v) === dig(v.cpf); acc.cpfExato += ok; acc.cpfDigitos += cpfPos(v.cpf, p.cpf.v);
    if (!ok) { acc.cpfsErrados++; if (!cpfOk(p.cpf.v)) acc.cpfsErradosInvalidos++; }
    acc.dataExata += data(p.nascimento.v) === data(v.nascimento);
  }
}
const novo = () => ({ fichas: 0, linhas: 0, detectadas: 0, naoDetectadas: 0, extras: 0, nomeExato: 0, nomeSemAcento: 0, cpfExato: 0, cpfDigitos: 0, dataExata: 0, cpfsErrados: 0, cpfsErradosInvalidos: 0, ms: 0, falhas: 0, chamadas: 0 });
const pct = (a, b) => b ? (a / b * 100).toFixed(1) + '%' : '—';

function sintetico() { // SÓ para testar o script: sem relação com a precisão de qualquer serviço real
  const verdade = [{ nome: 'Eduardo Rodrigues Wandermurem', cpf: '529.982.247-25', nascimento: '07/02/1999' }, { nome: 'Ana Maria Souza', cpf: '111.444.777-35', nascimento: '15/11/1985' }, { nome: 'João Pedro Tamashiro', cpf: '390.533.447-05', nascimento: '03/04/2001' }];
  const ruido = [{ nome: 'Eduardo Rodrigues Wandermuren', cpf: '529.982.247-25', nascimento: '7/2/99' }, { nome: 'Ana Maria Souza', cpf: '111.444.777-36', nascimento: '15/11/1985' }, { nome: 'Joao Pedro Tamashiro', cpf: '390.533.447-05', nascimento: '03/04/2001' }];
  const palavras = []; ruido.forEach((r, i) => { const y = 200 + i * 100; palavras.push({ texto: r.nome, conf: .9, caixa: [50, y, 300, y + 40] }, { texto: r.cpf, conf: .8, caixa: [350, y, 550, y + 40] }, { texto: r.nascimento, conf: .9, caixa: [600, y, 750, y + 40] }); });
  palavras.push({ texto: 'NOME', conf: .99, caixa: [50, 100, 120, 140] }, { texto: 'CPF', conf: .99, caixa: [350, 100, 400, 140] });
  return { verdade, provedor: { id: 'sintetico', nome: 'Provedor sintético (autoteste)', ler: async () => ({ palavras }), chamadas: 1 } };
}
(async () => {
  const layout = arg('layout') && arg('layout') !== true ? JSON.parse(fs.readFileSync(arg('layout'), 'utf8')) : (arg('autoteste') ? { nome: [0, 330], cpf: [330, 580], nascimento: [580, 1000] } : null);
  const lista = [];
  if (arg('autoteste')) { const s = sintetico(); lista.push({ p: s.provedor, fichas: [{ buf: Buffer.alloc(0), verdade: s.verdade }] }); }
  else {
    const pasta = arg('pasta'), ids = String(arg('provedores') || '').split(',').filter(Boolean);
    if (!pasta || pasta === true || !ids.length) { console.error('Uso: node benchmark/benchmark.js --pasta ./fichas --provedores azure,google'); process.exit(1); }
    const fichas = fs.readdirSync(pasta).filter(f => /\.(jpe?g|png)$/i.test(f)).map(f => ({ buf: fs.readFileSync(path.join(pasta, f)), verdade: JSON.parse(fs.readFileSync(path.join(pasta, f.replace(/\.[^.]+$/, '.json')), 'utf8')) }));
    if (!fichas.length) { console.error('Nenhuma imagem com gabarito encontrada.'); process.exit(1); }
    for (const id of ids) { const p = require('../src/provedores/' + id); if (!p.disponivel()) { console.error('Provedor sem credenciais: ' + id); continue; } lista.push({ p, fichas }); }
  }
  const linhas = [];
  for (const { p, fichas } of lista) {
    const acc = novo();
    for (const f of fichas) { acc.fichas++; const t0 = Date.now(); try { const r = await p.ler(f.buf); acc.ms += Date.now() - t0; acc.chamadas += p.chamadas || 1; pontuar(acc, f.verdade, r.registros || extrairRegistros(r.palavras, layout)); } catch (e) { acc.falhas++; acc.linhas += f.verdade.length; acc.naoDetectadas += f.verdade.length; acc.cpfsErrados += f.verdade.length; acc.cpfsErradosInvalidos += f.verdade.length; } }
    const preco = process.env['PRECO_' + p.id.toUpperCase() + '_1000'];
    linhas.push([p.nome, acc.fichas, acc.linhas, pct(acc.detectadas, acc.linhas), pct(acc.nomeExato, acc.linhas), pct(acc.nomeSemAcento, acc.linhas), pct(acc.cpfExato, acc.linhas), pct(acc.cpfDigitos, acc.linhas), pct(acc.dataExata, acc.linhas), pct(acc.cpfsErradosInvalidos, acc.cpfsErrados), acc.fichas ? (acc.ms / acc.fichas / 1000).toFixed(1) + ' s' : '—', preco ? '$ ' + (acc.chamadas / acc.fichas * preco / 1000).toFixed(4) : 'informe PRECO_' + p.id.toUpperCase() + '_1000', acc.falhas]);
  }
  const cab = ['Provedor', 'Fichas', 'Linhas', 'Linhas detectadas', 'Nome exato', 'Nome sem acento', 'CPF exato', 'CPF dígitos certos', 'Data exata', 'CPFs errados que a validação pegaria', 'Tempo médio/ficha', 'Custo/ficha', 'Falhas'];
  console.log('\n' + (arg('autoteste') ? 'AUTOTESTE COM DADOS SINTÉTICOS: valida o script, NÃO mede a precisão de nenhum serviço.\n\n' : '') + '| ' + cab.join(' | ') + ' |\n|' + cab.map(() => '---').join('|') + '|\n' + linhas.map(l => '| ' + l.join(' | ') + ' |').join('\n') + '\n');
})();
