import { Router } from 'express';

/** Rotas sem login: saúde, QR da unidade, pré-cadastro e login do fiscal. */
export function criarRotasPublicas(s) {
  const r = Router();

  r.get('/saude', (_req, res) => res.json({ ok: true, servico: 'fluxo-dos-fiscais' }));

  r.get('/unidades/:unidadeId/qr', (req, res) => {
    res.json(s.unidades.visaoPublica(req.params.unidadeId, req.query.token));
  });

  r.post('/fiscais/pre-cadastro', async (req, res) => {
    const { unidadeId, qrToken, nome, cpf, email, telefone, senha } = req.body ?? {};
    res.status(201).json(await s.fiscais.preCadastroRapido({ unidadeId, qrToken, nome, cpf, email, telefone, senha }));
  });

  r.post('/fiscais/ativar', async (req, res) => {
    const { cpf, codigo, senha } = req.body ?? {};
    res.json(await s.fiscais.ativarAcesso({ cpf, codigo, senha }));
  });

  r.post('/fiscais/login', async (req, res) => {
    const { cpf, senha } = req.body ?? {};
    res.json(await s.autenticacao.loginFiscal(cpf, senha));
  });

  r.post('/gestao/login', async (req, res) => {
    const { login, senha } = req.body ?? {};
    res.json(await s.autenticacao.loginUsuario(login, senha));
  });

  return r;
}
