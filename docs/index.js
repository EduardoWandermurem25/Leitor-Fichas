// Servidor intermediário (Cloudflare Workers, plano gratuito). Guarda as chaves e repassa a imagem ao Google/Azure.
// Não grava nada, não registra conteúdo e só aceita chamadas do seu site com a chave de acesso.
const igual = (a, b) => { if (a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0; };
const MAX_B64 = 14e6; // ~10 MB de imagem

export default {
  async fetch(req, env) {
    const origem = req.headers.get('Origin'), ok = origem && origem === env.ALLOWED_ORIGIN;
    const h = { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' };
    if (ok) Object.assign(h, { 'Access-Control-Allow-Origin': origem, Vary: 'Origin', 'Access-Control-Allow-Headers': 'Authorization, Content-Type', 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS', 'Access-Control-Max-Age': '600' });
    const resp = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: h });
    if (req.method === 'OPTIONS') return new Response(null, { status: ok ? 204 : 403, headers: h });
    if (!ok) return resp({ erro: 'origem não permitida' }, 403);
    const tok = (req.headers.get('Authorization') || '').replace(/^Bearer /, '');
    if (!env.ACCESS_TOKEN || !igual(tok, env.ACCESS_TOKEN)) return resp({ erro: 'não autorizado' }, 401);
    const url = new URL(req.url), az = env.AZURE_KEY && env.AZURE_ENDPOINT ? env.AZURE_ENDPOINT.replace(/\/$/, '') : null;

    if (req.method === 'GET' && url.pathname === '/config') return resp({ provedores: [env.GOOGLE_KEY && 'google', az && 'azure'].filter(Boolean) });

    if (req.method === 'POST' && (url.pathname === '/google' || url.pathname === '/azure')) {
      const b64 = await req.text();
      if (b64.length < 100) return resp({ erro: 'imagem ausente' }, 400);
      if (b64.length > MAX_B64) return resp({ erro: 'imagem grande demais' }, 413);
      if (b64.indexOf('"') >= 0 || b64.indexOf('\\') >= 0) return resp({ erro: 'conteúdo inválido' }, 400);
      if (url.pathname === '/google') {
        if (!env.GOOGLE_KEY) return resp({ erro: 'provedor não configurado' }, 404);
        const corpo = '{"requests":[{"image":{"content":"' + b64 + '"},"features":[{"type":"DOCUMENT_TEXT_DETECTION"}],"imageContext":{"languageHints":["pt"]}}]}';
        const r = await fetch((env.GOOGLE_BASE || 'https://vision.googleapis.com') + '/v1/images:annotate?key=' + encodeURIComponent(env.GOOGLE_KEY), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: corpo });
        return new Response(r.body, { status: r.status, headers: h });
      }
      if (!az) return resp({ erro: 'provedor não configurado' }, 404);
      const r = await fetch(az + '/documentintelligence/documentModels/prebuilt-read:analyze?api-version=' + (env.AZURE_API_VERSION || '2024-11-30'), { method: 'POST', headers: { 'Ocp-Apim-Subscription-Key': env.AZURE_KEY, 'Content-Type': 'application/json' }, body: '{"base64Source":"' + b64 + '"}' });
      if (r.status !== 202) return resp({ erro: 'azure ' + r.status }, 502);
      return resp({ op: r.headers.get('operation-location') });
    }
    if (req.method === 'GET' && url.pathname === '/azure/resultado' && az) {
      const op = url.searchParams.get('op') || '';
      if (!op.startsWith(az + '/')) return resp({ erro: 'operação inválida' }, 403);
      const r = await fetch(op, { headers: { 'Ocp-Apim-Subscription-Key': env.AZURE_KEY } });
      return new Response(r.body, { status: r.status, headers: h });
    }
    return resp({ erro: 'não encontrado' }, 404);
  }
};
