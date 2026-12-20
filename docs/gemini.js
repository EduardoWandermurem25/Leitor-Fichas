'use strict';
// Gemini (Google AI Studio). Para o benchmark: use SOMENTE fichas fictícias com a chave gratuita.
// O plano gratuito pode usar e revisar o conteúdo enviado; não envie dados pessoais reais.
const REGRAS = 'Transcreva exatamente o que está escrito; NÃO complete nem deduza informação ilegível (use null); NÃO corrija o CPF para que ele fique válido; preserve acentos e sobrenomes incomuns; "nascimento" em DD/MM/AAAA (padrão brasileiro). Ignore cabeçalhos e assinaturas.';
const PROMPT = 'Você lê fichas manuscritas de presença em treinamento, no Brasil. Leia TODAS as linhas de trabalhadores, na ordem, e devolva SOMENTE um array JSON de objetos {"nome":string|null,"cpf":string|null,"nascimento":string|null,"confianca":{"nome":0-1,"cpf":0-1,"nascimento":0-1},"linha_y":número de 0 a 1000}. Regras: ' + REGRAS;
module.exports = {
  id: 'gemini', nome: 'Gemini (AI Studio)',
  disponivel: () => !!(process.env.GEMINI_KEY && process.env.GEMINI_MODEL),
  async ler(buf) {
    const corpo = { contents: [{ parts: [{ inline_data: { mime_type: 'image/jpeg', data: buf.toString('base64') } }, { text: PROMPT }] }], generationConfig: { temperature: 0, responseMimeType: 'application/json' } };
    const r = await fetch('https://generativelanguage.googleapis.com/v1beta/models/' + encodeURIComponent(process.env.GEMINI_MODEL) + ':generateContent', { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': process.env.GEMINI_KEY }, body: JSON.stringify(corpo) });
    if (!r.ok) throw new Error('Gemini: HTTP ' + r.status);
    const j = await r.json(), txt = (((j.candidates || [])[0] || {}).content || {}).parts; // partes de texto
    let t = (txt || []).map(p => p.text || '').join('').replace(/```(?:json)?/gi, '').trim(); const i = t.search(/[\[{]/), k = Math.max(t.lastIndexOf(']'), t.lastIndexOf('}'));
    if (i < 0 || k < i) throw new Error('Gemini: resposta sem JSON');
    let arr = JSON.parse(t.slice(i, k + 1)); if (!Array.isArray(arr)) arr = [arr];
    const campo = (o, c) => ({ v: o[c] == null ? '' : String(o[c]), conf: o.confianca && typeof o.confianca[c] === 'number' ? o.confianca[c] : null, caixa: null });
    return { registros: arr.filter(o => o && typeof o === 'object').map(o => ({ nome: campo(o, 'nome'), cpf: campo(o, 'cpf'), nascimento: campo(o, 'nascimento'), y: Number(o.linha_y) || 0 })) };
  },
  chamadas: 1
};
