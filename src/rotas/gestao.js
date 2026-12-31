import { Router } from 'express';
import { exigirPapel } from '../middlewares/autenticacao.js';
import { PAPEL } from '../dominio/constantes.js';

/** Rotas do coordenador (sua unidade) e da equipe FCC (todas as unidades). Regras de acesso ficam nos serviços. */
export function criarRotasGestao(s) {
  const r = Router();
  r.use(exigirPapel(PAPEL.COORDENADOR, PAPEL.EQUIPE_FCC));

  r.get('/unidades', (req, res) => res.json(s.unidades.listar(req.usuario)));

  r.get('/unidades/:unidadeId/qr-atual', (req, res) => {
    res.json(s.unidades.tokenAtual(req.usuario, req.params.unidadeId));
  });

  r.get('/unidades/:unidadeId/lista', (req, res) => {
    res.json(s.presenca.listaDaUnidade(req.usuario, req.params.unidadeId));
  });

  r.get('/unidades/:unidadeId/fila', async (req, res) => {
    await s.trocas.expirarVencidas();
    res.json(s.presenca.fila(req.usuario, req.params.unidadeId));
  });

  r.get('/unidades/:unidadeId/resumo', (req, res) => {
    res.json(s.financeiro.resumoUnidade(req.usuario, req.params.unidadeId));
  });

  r.get('/unidades/:unidadeId/relatorio-pagamento', (req, res) => {
    res.json(s.financeiro.relatorioPagamento(req.usuario, { unidadeId: req.params.unidadeId }));
  });

  r.post('/fiscais/pre-cadastro', async (req, res) => {
    const { unidadeId, nome, cpf, email, telefone } = req.body ?? {};
    if (req.usuario.papel === PAPEL.COORDENADOR && unidadeId !== req.usuario.unidadeId) {
      return res.status(403).json({ erro: { codigo: 'PROIBIDO', mensagem: 'Você só cadastra fiscais na sua unidade.' } });
    }
    res.status(201).json(await s.fiscais.preCadastroAssistido(req.usuario, { unidadeId, nome, cpf, email, telefone }));
  });

  r.post('/alocacoes/:alocacaoId/codigo-ativacao', async (req, res) => {
    res.status(201).json(await s.fiscais.renovarCodigoAtivacao(req.usuario, req.params.alocacaoId));
  });

  r.post('/alocacoes/:alocacaoId/presenca', async (req, res) => {
    res.json(await s.presenca.confirmarPresenca(req.usuario, req.params.alocacaoId));
  });

  r.put('/alocacoes/:alocacaoId/funcao', async (req, res) => {
    const { funcao, sala, periodos } = req.body ?? {};
    res.json(await s.presenca.definirFuncao(req.usuario, req.params.alocacaoId, { funcao, sala, periodos }));
  });

  r.post('/alocacoes/:alocacaoId/finalizar', async (req, res) => {
    res.json(await s.presenca.finalizar(req.usuario, req.params.alocacaoId));
  });

  r.post('/alocacoes/:alocacaoId/troca', async (req, res) => {
    res.status(201).json(await s.trocas.iniciar(req.usuario, req.params.alocacaoId, req.body?.unidadeDestinoId));
  });

  r.post('/trocas/:transferenciaId/aceitar', async (req, res) => {
    res.json(await s.trocas.aceitar(req.usuario, req.params.transferenciaId));
  });

  r.post('/trocas/:transferenciaId/cancelar', async (req, res) => {
    res.json(await s.trocas.cancelar(req.usuario, req.params.transferenciaId));
  });

  return r;
}
