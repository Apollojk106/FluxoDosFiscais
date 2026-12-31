import { Router } from 'express';
import { criarAutenticacao } from '../middlewares/autenticacao.js';
import { criarRotasPublicas } from './publicas.js';
import { criarRotasFiscal } from './fiscal.js';
import { criarRotasGestao } from './gestao.js';
import { criarRotasEquipeFcc } from './equipeFcc.js';

/** Monta /api: públicas, /fiscal, /gestao e /equipe-fcc (as três últimas exigem login). */
export function criarRotasApi(s) {
  const api = Router();
  const autenticar = criarAutenticacao(s.autenticacao);

  api.use(criarRotasPublicas(s));
  api.use('/fiscal', autenticar, criarRotasFiscal(s));
  api.use('/gestao', autenticar, criarRotasGestao(s));
  api.use('/equipe-fcc', autenticar, criarRotasEquipeFcc(s));
  api.use((_req, res) => res.status(404).json({ erro: { codigo: 'NAO_ENCONTRADO', mensagem: 'Rota não encontrada.' } }));

  return api;
}
