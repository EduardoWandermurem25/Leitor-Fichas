// Servidor intermediário (Cloudflare Workers, plano gratuito). Guarda as chaves e repassa a imagem ao Google/Azure.
// Não grava nada, não registra conteúdo e só aceita chamadas do seu site com a chave de acesso.
const igual = (a, b) => { if (a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0; };
const MAX_B64 = 14e6; // ~10 MB de imagem
const EMAIL_REGRA = 'O campo "email" é o e-mail escrito logo depois da data de nascimento; depois dele vem a área de ASSINATURA: nunca leia a assinatura nem inclua rabiscos ou nomes assinados no e-mail. Se não houver e-mail escrito, devolva "email":"" (texto vazio). Se houver e-mail mas não der para ler, devolva null e inclua "email" em "ilegivel". Aceite e-mails de qualquer provedor (gmail, hotmail, outlook, yahoo, uol, bol, endereços corporativos, .com.br, .org, .gov.br, .edu.br etc.) e transcreva exatamente, sem corrigir domínios nem completar; um "@" manuscrito pode parecer "a" ou "0": se houver dúvida, liste as leituras possíveis em "alternativas_email".';
const REGRAS = 'Transcreva exatamente o que está escrito; NÃO complete nem deduza informação ilegível (use null e liste em "ilegivel"); NÃO corrija o CPF para que ele fique válido; nomes brasileiros e estrangeiros são comuns: preserve acentos e não troque um sobrenome raro por um mais comum; "confianca" deve ser honesta; em "nascimento" use DD/MM/AAAA (padrão brasileiro) e em "nascimento_original" a data exatamente como escrita; marque "data_ambigua" se dia e mês puderem ser lidos de outra forma. Ignore cabeçalhos e assinaturas.';
const PROMPT_FICHA = 'Você lê fichas manuscritas de presença em treinamento, no Brasil. Leia TODAS as linhas de trabalhadores, na ordem em que aparecem, e devolva SOMENTE um array JSON. Cada objeto: {"nome":string|null,"cpf":string|null,"nascimento":string|null,"email":string|null,"nascimento_original":string|null,"confianca":{"nome":0-1,"cpf":0-1,"nascimento":0-1,"email":0-1},"ilegivel":["nome"|"cpf"|"nascimento"|"email"],"alternativas_nome":[até 3],"alternativas_cpf":[até 3],"alternativas_email":[até 3],"digitos_duvidosos":[posições de 1 a 11 do CPF],"data_ambigua":boolean,"linha_y":número de 0 a 1000,"caixa":{"nome":[ymin,xmin,ymax,xmax],"cpf":[ymin,xmin,ymax,xmax],"nascimento":[ymin,xmin,ymax,xmax],"email":[ymin,xmin,ymax,xmax]}}. "caixa" é o retângulo de cada campo, em milésimos da altura e da largura da imagem (0 a 1000), na ordem [ymin, xmin, ymax, xmax]. Regras: ' + REGRAS + ' ' + EMAIL_REGRA;
const ROTULO = { nome: 'NOME completo', cpf: 'CPF (11 dígitos)', nascimento: 'DATA DE NASCIMENTO', email: 'E-MAIL (escrito depois da data de nascimento, antes da assinatura)' };
const promptCampo = k => 'A imagem é o recorte de um único campo de ' + ROTULO[k] + ' de uma ficha manuscrita. Transcreva exatamente o que está escrito, sem deduzir, completar ou corrigir. Devolva SOMENTE um objeto JSON {"valor":string|null,"confianca":0-1,"ilegivel":boolean,"ambiguos":[{"pos":posição do caractere a partir de 1,"opcoes":[caracteres plausíveis]}]}. ' + (k === 'cpf' ? 'Informe só os dígitos escritos; não ajuste para o CPF ficar válido. ' : k === 'nascimento' ? 'Use DD/MM/AAAA (padrão brasileiro). ' : k === 'email' ? 'Transcreva só o e-mail e ignore qualquer assinatura. Se não houver e-mail escrito, use valor "" e ilegivel false. ' : 'Preserve acentos e sobrenomes incomuns. ') + 'Se o recorte não mostrar o campo, use valor null e ilegivel true.';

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
    const modelos = [env.GEMINI_MODEL, ...String(env.GEMINI_MODEL_RESERVA || '').split(',').map(x => x.trim())].filter(Boolean);
    const url = new URL(req.url), az = env.AZURE_KEY && env.AZURE_ENDPOINT ? env.AZURE_ENDPOINT.replace(/\/$/, '') : null;

    if (req.method === 'GET' && url.pathname === '/config') return resp({ provedores: [env.GOOGLE_KEY && 'google', az && 'azure', env.GEMINI_KEY && env.GEMINI_MODEL && 'gemini'].filter(Boolean), modelos_gemini: modelos.length });

    if (req.method === 'POST' && (url.pathname === '/google' || url.pathname === '/azure' || url.pathname === '/gemini')) {
      const b64 = await req.text();
      if (b64.length < 100) return resp({ erro: 'imagem ausente' }, 400);
      if (b64.length > MAX_B64) return resp({ erro: 'imagem grande demais' }, 413);
      if (b64.indexOf('"') >= 0 || b64.indexOf('\\') >= 0) return resp({ erro: 'conteúdo inválido' }, 400);
      if (url.pathname === '/gemini') {
        if (!env.GEMINI_KEY || !env.GEMINI_MODEL) return resp({ erro: 'provedor não configurado' }, 404);
        const mi = +(url.searchParams.get('m') || 0), modelo = modelos[mi];
        if (!Number.isInteger(mi) || !modelo) return resp({ erro: 'modelo inválido' }, 400);
        const modo = url.searchParams.get('modo') || 'ficha';
        if (modo !== 'ficha' && !ROTULO[modo]) return resp({ erro: 'modo inválido' }, 400);
        const prompt = modo === 'ficha' ? PROMPT_FICHA : promptCampo(modo);
        const corpo = '{"contents":[{"parts":[{"inline_data":{"mime_type":"image/jpeg","data":"' + b64 + '"}},{"text":' + JSON.stringify(prompt) + '}]}],"generationConfig":{"temperature":0,"responseMimeType":"application/json"}}';
        const r = await fetch('https://generativelanguage.googleapis.com/v1beta/models/' + encodeURIComponent(modelo) + ':generateContent', { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': env.GEMINI_KEY }, body: corpo });
        const j = await r.json().catch(() => ({}));
        if (!r.ok) return resp({ erro: 'gemini ' + r.status, upstream: r.status, estado: String((j.error && j.error.status) || ''), msg: String((j.error && j.error.message) || '').slice(0, 200), detalhes: Array.isArray(j.error && j.error.details) ? j.error.details.slice(0, 4) : [], retryAfter: r.headers.get('retry-after') }, 502);
        const partes = (((j.candidates || [])[0] || {}).content || {}).parts || [];
        const texto = partes.map(x => x.text || '').join('');
        if (!texto) return resp({ erro: 'resposta vazia ou bloqueada' }, 502);
        return resp({ texto });
      }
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
