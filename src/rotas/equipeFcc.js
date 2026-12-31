import { Router } from 'express';
import { exigirPapel } from '../middlewares/autenticacao.js';
import { PAPEL } from '../dominio/constantes.js';

/** Rotas exclusivas da equipe FCC (plantão): visão geral, exceções e fechamento financeiro. */
export function criarRotasEquipeFcc(s) {
  const r = Router();
  r.use(exigirPapel(PAPEL.EQUIPE_FCC));

  r.post('/unidades', async (req, res) => {
    res.status(201).json(await s.unidades.criar(req.usuario, req.body ?? {}));
  });

  r.get('/trocas-pendentes', async (req, res) => {
    await s.trocas.expirarVencidas();
    res.json(s.trocas.listarPendentes(req.usuario, null));
  });

  r.post('/trocas/:transferenciaId/forcar', async (req, res) => {
    res.json(await s.trocas.forcar(req.usuario, req.params.transferenciaId));
  });

  r.get('/relatorio-pagamento', (req, res) => {
    res.json(s.financeiro.relatorioPagamento(req.usuario));
  });

  r.post('/notificacoes/cadastro-pendente', async (req, res) => {
    res.json(await s.financeiro.notificarCadastrosPendentes(req.usuario));
  });

  r.post('/usuarios', async (req, res) => {
    res.status(201).json(await s.autenticacao.criarUsuario(req.usuario, req.body ?? {}));
  });

  return r;
}
