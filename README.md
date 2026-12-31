# Fluxo dos Fiscais

Sistema de check-in, presença e pagamento dos fiscais do processo seletivo da FCC.
Stack: **Node.js** (Express), testes com `node:test`, pronto para a **Vercel**.

## Como rodar (local)

1. Copie `.env.example` para `.env` e preencha `SEGREDO_SESSAO` (32+ caracteres).
2. Instale: `npm install`
3. Dados de teste: `npm run seed` (cria 1 unidade, 1 coordenador e 1 usuário da equipe FCC; a senha aparece uma vez no terminal).
4. Rode: `npm start` e abra http://localhost:3000
5. Testes: `npm test`

## Estrutura

```
api/index.js            entrada da Vercel (função serverless)
server.js               entrada local
src/
  config.js             lê o ambiente (sem segredos no código)
  composicao.js         raiz de composição: escolhe as implementações concretas
  app.js                Express + cabeçalhos de segurança
  dominio/              regras puras: estados, permissões, validações, erros
  servicos/             casos de uso (fiscais, presença, trocas, financeiro, auth)
  rotas/                HTTP (público, /fiscal, /gestao, /equipe-fcc)
  fabricas/             FÁBRICAS: armazenamento, canal de notificação, reconhecimento facial
  infra/                adaptadores: banco em memória/arquivo/Blob, segurança (scrypt, HMAC)
  middlewares/          autenticação por papel e tratamento de erros
public/                 telas estáticas (CSP: sem script inline)
docs/stitch-referencia/ telas exportadas do Stitch (referência visual, não são servidas)
tests/                  testes automatizados
```

## Padrão Factory

- `fabricas/armazenamentoFabrica.js`: `ARMAZENAMENTO=memoria|arquivo|blob`
- `fabricas/notificacaoFabrica.js`: canais `EMAIL`, `SMS`, `WHATSAPP` (hoje só registram no log)
- `fabricas/reconhecimentoFacialFabrica.js`: `RECONHECIMENTO_FACIAL_ATIVO=false` por padrão (**desativado**)

Para trocar uma implementação, crie uma classe com a mesma forma e registre na fábrica. Os serviços não conhecem a classe concreta.

## Reconhecimento facial (desativado)

O código para cadastrar a foto de referência existe (`POST /api/fiscal/foto-referencia`), mas responde **503** enquanto `RECONHECIMENTO_FACIAL_ATIVO` for `false`. Motivo: o Vercel não tem espaço para as fotos e a biometria depende de decisão de LGPD. Ver `PENDENCIAS.md`.

## Vercel Blob

`ARMAZENAMENTO=blob` usa o Vercel Blob **somente para testes**, com arquivo privado. Não usar com dados reais de fiscais até a LGPD estar resolvida.

## Regras de negócio

Ver `docs/regras-de-negocio.md`.
