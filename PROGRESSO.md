# PROGRESSO — Fluxo dos Fiscais

Última atualização: 30/12/2026

## Feito
- Estrutura Node.js (Express), com entrada local (`server.js`) e Vercel (`api/index.js`).
- Domínio: estados operacional e financeiro, permissões por papel, validações (CPF, senha, funções, períodos, imagem ≤ 2 MB).
- Serviços: unidades (QR rotativo), fiscais (pré-cadastro, cadastro assistido com código de ativação, dados de pagamento), presença (check-in único, confirmação, função/sala), trocas entre colégios (aceite, cancelamento, expiração, força FCC), financeiro (relatório, notificação de cadastro pendente), autenticação.
- Fábricas: armazenamento (memória / arquivo / Vercel Blob de teste), canais de notificação, reconhecimento facial (**desativado**).
- Auditoria de todas as ações sensíveis.
- Cabeçalhos de segurança (CSP sem script inline, HSTS, X-Frame-Options DENY, Permissions-Policy, CORS só do próprio domínio).
- Pré-cadastro não assume mais CPF já cadastrado; código de ativação com limite de 5 erros e renovação pelo coordenador.
- Encaminhamento de `/api/*` na Vercel configurado (ainda não testado em publicação real).
- 23 testes automatizados passando (`npm test`). Teste HTTP manual: login, QR, pré-cadastro, perfil, controle de acesso e 503 da foto.
- `npm audit`: 0 vulnerabilidades.
- Telas do Stitch baixadas para `docs/stitch-referencia/` (11 arquivos).

## Falta
- Transformar as 11 telas do Stitch em páginas (fiscal, coordenador, equipe FCC).
- Responder `PENDENCIAS.md` (regra de pagamento, campos obrigatórios, QR, biometria, LGPD).
- Termo de consentimento e retenção (LGPD).
- Limite de tentativas de login.
- Provedores reais de e-mail, SMS e WhatsApp.
- Testar o Vercel Blob de verdade (ainda sem token).
- Subir para a Vercel: **só depois de "Pode subir"**.

## Endereços
- Local: http://localhost:3000
- Vercel: ainda não publicado.
