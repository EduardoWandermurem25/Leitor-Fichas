# Leitor de fichas · Etapa 1: ligação celular → computador por QR code

Site estático, 100% gratuito no GitHub Pages. O computador mostra um QR code; o celular lê, abre a página de câmera e envia as fotos **direto ao computador** (WebRTC, criptografado). Nenhuma foto passa por servidor de arquivos nem é gravada.

## Publicar (cerca de 10 minutos)
1. Crie uma conta gratuita em github.com e um repositório **público** (por exemplo `leitor-fichas`).
2. Envie para o repositório a **pasta `docs`** com estes arquivos: `index.html`, `celular.html`, `app-pc.js`, `app-celular.js`, `estilo.css`.
3. No repositório: **Settings → Pages → Build and deployment → Deploy from a branch**, branch `main`, pasta `/docs`, e salve.
4. Em 1 a 2 minutos o site abre em `https://SEU-USUARIO.github.io/leitor-fichas/`.

## Testar (faça isto antes de qualquer outra etapa)
1. Abra o site no computador, na rede da secretaria.
2. Leia o QR code com a câmera do celular e abra o link.
3. Os três passos da tela do computador devem ficar verdes. Tire uma foto: ela deve aparecer no computador.
4. Repita com o celular **no 4G/5G** e depois **no Wi-Fi** da secretaria. Anote o que funcionou.

## Atualizar o site já publicado
No repositório, abra a pasta `docs` → **Add file → Upload files**, envie os 5 arquivos (substituindo os antigos) e confirme com **Commit changes**. Espere 1 a 2 minutos e recarregue a página no computador e no celular (no celular, feche e abra a aba).

## Versão 2 (correções do primeiro teste)
- Envio em partes pequenas com controle de fila, em vez de despejar a foto inteira de uma vez; fotos reduzidas a 2200 px (JPEG 85%) para enviar mais rápido.
- Se a conexão cair, o celular tenta de novo sozinho (3 vezes) e reenvia as fotos que ainda não foram confirmadas, sem duplicar.
- O contador de fotos do passo 3 acompanha as remoções.
- Botão **Nova sessão (novo QR code)** depois de encerrar, sem precisar recarregar a página; as fotos já recebidas continuam na tela.
- O passo 2 mostra se a conexão é **direta** ou **via retransmissão** (a segunda costuma ser mais lenta).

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
