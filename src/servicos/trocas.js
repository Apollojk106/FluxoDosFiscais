import { ESTADO_OPERACIONAL, transicionarOperacional } from '../dominio/estados.js';
import { PAPEL, STATUS_TRANSFERENCIA } from '../dominio/constantes.js';
import { ErroConflito, ErroNaoEncontrado, ErroValidacao } from '../dominio/erros.js';
import { exigirEquipeFcc, exigirPodeVerUnidade } from '../dominio/permissoes.js';

/**
 * Transferência entre colégios. O fiscal fica em TROCA_COLEGIO_PENDENTE até o colégio
 * de destino aceitar. Se ninguém confirmar a tempo, expira e volta ao colégio de origem.
 */
export class ServicoTrocas {
  constructor({ banco, config, auditoria, unidades, financeiro }) {
    this.banco = banco;
    this.config = config;
    this.auditoria = auditoria;
    this.unidades = unidades;
    this.financeiro = financeiro;
    this.alocacoes = banco.colecao('alocacoes');
    this.transferencias = banco.colecao('transferencias');
  }

  async iniciar(usuario, alocacaoId, unidadeDestinoId) {
    const alocacao = this.alocacoes.buscarPorIdOuFalhar(alocacaoId, 'Alocação não encontrada.');
    exigirPodeVerUnidade(usuario, alocacao.unidadeId);
    if (unidadeDestinoId === alocacao.unidadeId) {
      throw new ErroValidacao('O colégio de destino precisa ser diferente do atual.', 'DESTINO_IGUAL_ORIGEM');
    }
    this.unidades.obter(unidadeDestinoId);
    transicionarOperacional(alocacao.estadoOperacional, ESTADO_OPERACIONAL.TROCA_COLEGIO_PENDENTE);

    const expiraEm = new Date(Date.now() + this.config.expiracaoTrocaMin * 60_000).toISOString();
    const transferencia = this.transferencias.inserir({
      alocacaoId: alocacao.id,
      unidadeOrigemId: alocacao.unidadeId,
      unidadeDestinoId,
      solicitanteId: usuario.id,
      confirmadorId: null,
      status: STATUS_TRANSFERENCIA.PENDENTE,
      expiraEm,
    });
    this.alocacoes.atualizar(alocacao.id, { estadoOperacional: ESTADO_OPERACIONAL.TROCA_COLEGIO_PENDENTE });
    this.auditoria.registrar({ ator: usuario, acao: 'TROCA_INICIADA', entidade: 'transferencia', entidadeId: transferencia.id });
    await this.banco.persistir();
    return transferencia;
  }

  /** Colégio de destino confirma o recebimento do fiscal. */
  async aceitar(usuario, transferenciaId) {
    const transferencia = await this.garantirPendente(transferenciaId);
    exigirPodeVerUnidade(usuario, transferencia.unidadeDestinoId);
    await this.concluir(usuario, transferencia, { confirmadorId: usuario.id, acao: 'TROCA_ACEITA' });
    return this.transferencias.buscarPorId(transferencia.id);
  }

  /** Origem desiste (ex.: fiscal não saiu). Volta a PRESENTE no colégio de origem. */
  async cancelar(usuario, transferenciaId) {
    const transferencia = await this.garantirPendente(transferenciaId);
    exigirPodeVerUnidade(usuario, transferencia.unidadeOrigemId);
    this.transferencias.atualizar(transferencia.id, { status: STATUS_TRANSFERENCIA.CANCELADA });
    this.voltarParaPresente(transferencia.alocacaoId);
    this.auditoria.registrar({ ator: usuario, acao: 'TROCA_CANCELADA', entidade: 'transferencia', entidadeId: transferencia.id });
    await this.banco.persistir();
    return this.transferencias.buscarPorId(transferencia.id);
  }

  /** Equipe FCC destrava uma troca travada, confirmando-a no lugar do destino. */
  async forcar(usuario, transferenciaId) {
    exigirEquipeFcc(usuario);
    const transferencia = this.transferencias.buscarPorIdOuFalhar(transferenciaId, 'Transferência não encontrada.');
    if (transferencia.status !== STATUS_TRANSFERENCIA.PENDENTE) {
      throw new ErroConflito('Esta transferência não está pendente.', 'TRANSFERENCIA_NAO_PENDENTE');
    }
    await this.concluir(usuario, transferencia, { confirmadorId: usuario.id, acao: 'TROCA_FORCADA_FCC' });
    return this.transferencias.buscarPorId(transferencia.id);
  }

  /** Marca como EXPIRADA as trocas vencidas. Chamado ao consultar painéis (sem cron no Vercel). */
  async expirarVencidas(agora = Date.now()) {
    const vencidas = this.transferencias.listar(
      (t) => t.status === STATUS_TRANSFERENCIA.PENDENTE && new Date(t.expiraEm).getTime() <= agora,
    );
    for (const t of vencidas) {
      this.transferencias.atualizar(t.id, { status: STATUS_TRANSFERENCIA.EXPIRADA });
      this.voltarParaPresente(t.alocacaoId);
      this.auditoria.registrar({ ator: null, acao: 'TROCA_EXPIRADA', entidade: 'transferencia', entidadeId: t.id });
    }
    if (vencidas.length > 0) await this.banco.persistir();
    return vencidas.length;
  }

  listarPendentes(usuario, unidadeId) {
    return this.transferencias.listar((t) => t.status === STATUS_TRANSFERENCIA.PENDENTE
      && (usuario.papel === PAPEL.EQUIPE_FCC || t.unidadeOrigemId === unidadeId || t.unidadeDestinoId === unidadeId));
  }

  async garantirPendente(transferenciaId) {
    const transferencia = this.transferencias.buscarPorId(transferenciaId);
    if (!transferencia) throw new ErroNaoEncontrado('Transferência não encontrada.');
    if (transferencia.status !== STATUS_TRANSFERENCIA.PENDENTE) {
      throw new ErroConflito('Esta transferência não está pendente.', 'TRANSFERENCIA_NAO_PENDENTE');
    }
    if (new Date(transferencia.expiraEm).getTime() <= Date.now()) {
      await this.expirarVencidas();
      throw new ErroConflito('Esta transferência expirou. O fiscal voltou ao colégio de origem.', 'TRANSFERENCIA_EXPIRADA');
    }
    return transferencia;
  }

  async concluir(usuario, transferencia, { confirmadorId, acao }) {
    this.transferencias.atualizar(transferencia.id, { status: STATUS_TRANSFERENCIA.ACEITA, confirmadorId });
    const alocacao = this.alocacoes.buscarPorIdOuFalhar(transferencia.alocacaoId, 'Alocação não encontrada.');
    transicionarOperacional(alocacao.estadoOperacional, ESTADO_OPERACIONAL.PRESENTE);
    // Na nova escola a sala antiga não vale mais; a função e os períodos são reconfirmados pelo coordenador.
    this.alocacoes.atualizar(alocacao.id, {
      unidadeId: transferencia.unidadeDestinoId,
      estadoOperacional: ESTADO_OPERACIONAL.PRESENTE,
      sala: null,
    });
    this.financeiro.recalcularAlocacao(this.alocacoes.buscarPorId(alocacao.id));
    this.auditoria.registrar({ ator: usuario, acao, entidade: 'transferencia', entidadeId: transferencia.id });
    await this.banco.persistir();
  }

  voltarParaPresente(alocacaoId) {
    const alocacao = this.alocacoes.buscarPorId(alocacaoId);
    if (alocacao && alocacao.estadoOperacional === ESTADO_OPERACIONAL.TROCA_COLEGIO_PENDENTE) {
      transicionarOperacional(alocacao.estadoOperacional, ESTADO_OPERACIONAL.PRESENTE);
      this.alocacoes.atualizar(alocacao.id, { estadoOperacional: ESTADO_OPERACIONAL.PRESENTE });
    }
  }
}
