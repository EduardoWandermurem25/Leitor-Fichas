# Leitor de fichas · Etapa 2: leitura, conferência e planilha

## Conta do Gemini salva e contador
- **Salvar a conta:** em Configuração → Gemini, preencha nome, chave e modelo e toque em **Salvar conta**. Ela fica neste navegador e **conecta sozinha sempre que você abrir o site** (a verificação é leve: não gasta leitura). A pílula no topo mostra o estado (verde = conectado, vermelho = problema/bloqueada) e leva às configurações. Pode salvar várias contas e trocar pelo seletor.
- **Segurança:** sem senha, a chave fica em texto no navegador deste computador (use só em computador seu). Com senha, ela é guardada cifrada (AES-256 com chave derivada da senha) e a senha é pedida ao abrir o site. "Lembrar" desmarcado = só vale nesta aba. A chave nunca vai para o GitHub.
- **Contador:** agora mostra **leituras concluídas** e, separado, as **tentativas enviadas ao Google** (inclui repetições por alta demanda e testes de conexão). O limite diário local só conta o que o Google aceitou. Há o botão **Zerar contador do mês**.

## Novidades: arquivo do computador, e-mail e Receita Federal
- **Enviar arquivos pelo computador:** na seção Fotos, arraste imagens para a área tracejada, clique para escolher ou cole com Ctrl+V. Aceita JPG, PNG e WEBP até 25 MB (PDF e HEIC não são lidos). As imagens seguem o mesmo caminho das fotos do celular: recorte, leitura, conferência.
- **E-mail:** novo campo depois da data de nascimento, **opcional** (em branco é aceito). A leitura é instruída a parar no e-mail e **ignorar a área de assinatura**; se algum texto vier colado ao e-mail, ele é descartado e o campo fica amarelo para você conferir. Aceita e-mails de qualquer provedor ou domínio (gmail, hotmail, outlook, yahoo, uol, corporativos, .com.br, .gov.br etc.). A página confere apenas o **formato** e sugere (sem aplicar) correção de domínios parecidos com provedores comuns, como gmial.com. **Ela não consegue confirmar que a caixa de e-mail existe.** No "Ajustar colunas" há uma 5ª linha para o e-mail; a assinatura fica depois dela.
- **Receita Federal:** o botão com a lupa, em cada linha da conferência e da lista, copia o CPF e abre a consulta pública. Como a consulta exige uma verificação anti-robô, **a página não consulta sozinha**: você informa o que a Receita mostrou e ela compara o nome, sugere o nome oficial, aponta data divergente e CPF não encontrado, e grava a marca de conferência (também no CSV).
- **Servidor:** se você usa o Cloudflare, atualize o `worker/index.js` (os pedidos agora incluem o e-mail).

## Estabilidade do Gemini (erro "alta demanda" / 503 / 429)
O erro "This model is currently experiencing high demand" é uma resposta **503 do próprio Google**: o modelo está sobrecarregado naquele momento. Não é erro de chave nem do site. O site agora:
- tenta de novo sozinho (padrão: 5 vezes) em 429, 500, 503, 504, falha de rede e timeout, com espera crescente de 1,5 s, 3 s, 6 s… (metade fixa + metade aleatória, máx. 30 s) e respeitando o tempo que o Google pedir;
- não insiste em erros permanentes (chave, modelo, pedido inválido) nem na cota **diária** esgotada;
- limita o ritmo: requisições por minuto, simultâneas e limite diário local (Configuração → Estabilidade e limites);
- pausa todas as requisições enquanto o Gemini se recupera;
- mostra o erro na foto, com **Tentar novamente** (só aquela foto) e **Cancelar leitura**;
- mantém o que já foi lido, não relê imagem idêntica, substitui (não duplica) a leitura ao reler uma foto, não duplica um registro já adicionado e guarda a conferência em andamento (recuperável ao reabrir);
- se o modelo principal continuar com alta demanda depois das tentativas, usa os **modelos reserva** que você informar (sempre Gemini; o modelo usado aparece na tela de conferência);
- se mesmo assim falhar, **repete sozinho a foto depois de 2, 5 e 10 minutos** (pode cancelar);
- o botão **Listar modelos disponíveis para a minha chave** mostra os nomes válidos, para você escolher principal e reservas;
- usa **somente o Gemini**: não há troca automática para outro serviço. Se o erro persistir, tente outro horário ou outro modelo Gemini na Configuração.

## Modo sem custo (não precisa de Google, Azure nem Cloudflare)
Pule o "Passo a passo para ligar a leitura". Receba as fotos, use **Recortar** se quiser melhorar a imagem e clique em **Digitar ficha (sem custo)**: a foto aparece ampliada (com zoom) ao lado de uma tabela. A página formata o que você digita, valida CPF e data na hora e bloqueia duplicados. Depois é só confirmar e exportar o CSV. Nada sai do computador, e não há cadastro em nenhum serviço.

## Teste de qualidade com o Gemini (somente fichas FICTÍCIAS)
1. Em aistudio.google.com crie uma chave de API (opção "Get API key"). Anote o nome de um modelo "flash" que apareça disponível para você no AI Studio (os nomes mudam com o tempo).
2. No Worker do Cloudflare, atualize o código com `worker/index.js` e crie: `GEMINI_KEY` (Secret) e `GEMINI_MODEL` (Texto, o nome do modelo). Opcional: `GEMINI_MODEL_RESERVA` (Texto, nomes de modelos Gemini separados por vírgula).
3. Envie para `docs` os arquivos `index.html`, `leitura.js`, `planilha.js` e `nucleo.js`.
4. No site, em **Configuração da leitura → Testar conexão**, aparece "Gemini (somente fichas fictícias)". Marque **"Confirmo que as fichas são fictícias"** (a leitura é bloqueada sem isso).
5. Peça a 3 ou 4 pessoas para escrever à mão 20 a 30 fichas com nomes e CPFs inventados e guarde o gabarito. Leia as fichas e conte quantos campos precisaram de correção. Para números mais precisos use o benchmark da pasta `leitor-ocr` (`GEMINI_KEY` e `GEMINI_MODEL` no ambiente).
**Atenção:** nos termos que consultei, o plano gratuito pode usar e revisar o conteúdo enviado. Nunca envie fichas reais por ele.

## O que mudou
O site do computador agora: recorta e melhora as fotos (automático ou manual), lê a escrita com Google Vision e/ou Azure por meio do **seu servidor intermediário**, mostra a conferência com validações, e guarda a planilha **neste navegador**, com exportação em CSV. O celular continua só fotografando.

## Arquivos
Na pasta `docs` do repositório (substitua todos): `index.html`, `estilo.css`, `app-pc.js`, `app-celular.js`, `celular.html`, `nucleo.js`, `editor.js`, `leitura.js`, `layout.js`, `planilha.js`.
Fora do GitHub Pages (só para o Cloudflare): pasta `worker` (`index.js`, `wrangler.toml`).

## Passo a passo para ligar a leitura (gratuito, com limites)
**A. Chave do Google (OCR).** No Google Cloud Console crie um projeto, ative a **Cloud Vision API** e crie uma **chave de API**. Restrinja a chave à Vision API. A Vision tem cota gratuita mensal, mas o Google pode exigir cadastro de forma de pagamento: confira na tela. **Defina um limite de cota diária** para não haver cobrança surpresa.
**B. Servidor no Cloudflare.** Crie conta gratuita no Cloudflare, abra **Workers & Pages → Create → Worker**, cole o conteúdo de `worker/index.js` e publique. Em **Settings → Variables and Secrets** crie:
- `ACCESS_TOKEN`: uma senha longa que você inventa (é a "chave de acesso" digitada no site);
- `GOOGLE_KEY`: a chave do passo A (como segredo);
- `ALLOWED_ORIGIN`: `https://eduardowandermurem25.github.io` (como texto);
- opcionais do Azure: `AZURE_ENDPOINT`, `AZURE_KEY` (segredos) e `AZURE_API_VERSION`.
**C. No site.** Abra **Configuração da leitura**, informe o endereço do Worker (termina em `.workers.dev`) e a chave de acesso, e toque em **Testar conexão**. Marque os provedores que quiser usar.

## Como funciona a conferência
- Cada campo recebe cor e pontuação. **Verde** exige pelo menos dois mecanismos diferentes (por exemplo Google e Azure) concordando, validação aprovada e imagem nítida. Com **um só provedor nada fica verde**, e você confirma linha a linha.
- Mesmo com dois provedores, o **nome** costuma ficar amarelo (não existe validação matemática para nome): confira com a ficha e toque em **Confirmar**.
- Nada entra na planilha sem a sua confirmação; CPF inválido, data inexistente e CPF repetido bloqueiam.
- **Ajustar colunas** evita misturar outras colunas da ficha: arraste 4 linhas sobre a foto uma vez.

## Privacidade e custos
- A foto vai do celular ao computador direto; do computador ela vai ao **seu Worker**, que a repassa ao Google/Azure. O Worker não grava nada. As empresas dos provedores recebem a imagem: confirme as políticas e a aprovação do SENAI antes de usar com dados reais.
- A chave de acesso fica só na aba (sessionStorage); a planilha fica no navegador do computador (localStorage). Use o botão de apagar e a retenção.
- O contador de chamadas mostrado no site é local e aproximado; o valor oficial está no console do provedor.

## Limites desta versão
- Testado só por simulação (21 verificações da leitura/planilha, 14 do servidor, 16 do núcleo e 19 do pareamento, com respostas fabricadas). **Nunca foi executado contra o Google/Azure reais nem em celular/computador reais**; o recorte de imagem foi validado numericamente com uma imagem sintética, não com fotos reais.
- A precisão de leitura é **desconhecida** até rodar o benchmark com fichas conferidas (pasta `leitor-ocr`).
- Não há consulta à Receita Federal nem histórico de leituras nesta versão; os campos são fixos (nome, CPF, nascimento).

## Como a segurança funciona
- Cada sessão tem um código aleatório de 96 bits no QR e um segredo de 128 bits. Conexão com segredo errado é fechada.
- Só um celular por vez; a sessão expira após 20 minutos sem atividade; há botão "Encerrar sessão".
- O código do QR é removido da barra de endereço do celular logo ao abrir.
- Só aceita JPEG/PNG de até 15 MB e no máximo 50 fotos por sessão.
- Fotos ficam apenas na memória da aba; fechar a página apaga tudo.
- O site declara uma política de conteúdo (CSP) que limita de onde scripts e conexões podem vir.
- Qualquer pessoa com o link do QR dentro da sessão pode enviar fotos para ela; o botão "Copiar link" deve ser usado com cuidado.

## O que depende de terceiros gratuitos (e seus limites)
- **Pareamento:** o serviço público PeerJS Cloud só ajuda os aparelhos a se encontrarem; não vê as fotos. É gratuito e **sem garantia de disponibilidade**.
- **Redes restritivas:** quando a rede impede a conexão direta, é preciso um servidor de retransmissão (TURN). O PeerJS Cloud informa oferecer um, mas ele pode estar indisponível. Se a sua rede bloquear, a alternativa é hospedar o próprio servidor de pareamento (opção gratuita ou barata, e posso preparar).
- **GitHub Pages grátis exige repositório público.** Nunca coloque dados de trabalhadores, chaves ou senhas no repositório.

## Limites desta etapa
- Testado com simulação automática do protocolo (conexão, segredo errado, tipos inválidos, remoção); **não testado em celulares e redes reais**.
- Ainda não faz OCR, planilha, recorte ou conferência: isso é a Etapa 2, que depende do resultado do benchmark e da escolha do provedor (Azure ou Google) e de um servidor intermediário para guardar as chaves.
