import { ESTADO_OPERACIONAL, transicionarOperacional } from '../dominio/estados.js';
import { FUNCAO_FISCAL } from '../dominio/constantes.js';
import { ErroConflito, ErroNaoEncontrado, ErroProibido, ErroValidacao } from '../dominio/erros.js';
import { exigirPodeVerUnidade } from '../dominio/permissoes.js';
import { hojeSaoPaulo, validarFuncao, validarImagemBase64, validarPeriodos } from '../dominio/validacoes.js';

/**
 * Presença operacional: check-in do fiscal (único por dia), confirmação do coordenador,
 * função/sala/períodos e encerramento. Toda mudança gera registro de auditoria.
 */
export class ServicoPresenca {
  constructor({ banco, auditoria, unidades, financeiro, verificadorFacial }) {
    this.banco = banco;
    this.auditoria = auditoria;
    this.unidades = unidades;
    this.financeiro = financeiro;
    this.verificadorFacial = verificadorFacial;
    this.alocacoes = banco.colecao('alocacoes');
  }

  /** Fiscal escaneia o QR da sala e envia o check-in. */
  async checkin(fiscal, { unidadeId, qrToken, selfie }) {
    this.unidades.exigirTokenQr(unidadeId, qrToken);
    const hoje = hojeSaoPaulo();

    const jaFezHoje = this.alocacoes.buscarUm((a) => a.fiscalId === fiscal.id && a.data === hoje && a.checkinEm);
    if (jaFezHoje) {
      throw new ErroConflito('Check-in de hoje já foi feito. Ele vale para todos os períodos do dia.', 'CHECKIN_DUPLICADO');
    }
    const alocacao = this.alocacoes.buscarUm((a) => a.fiscalId === fiscal.id && a.unidadeId === unidadeId && a.data === hoje);
    if (!alocacao) {
      throw new ErroProibido('Você não está escalado para esta unidade hoje. Procure o coordenador.');
    }

    let biometria = 'NAO_EXIGIDA';
    if (this.verificadorFacial.ativo) {
      const imagem = validarImagemBase64(selfie);
      await this.verificadorFacial.verificar({ fiscalId: fiscal.id, imagemBase64: imagem });
      biometria = 'VERIFICADA';
    }

    transicionarOperacional(alocacao.estadoOperacional, ESTADO_OPERACIONAL.CHECKIN_SOLICITADO);
    const atualizada = this.alocacoes.atualizar(alocacao.id, {
      estadoOperacional: ESTADO_OPERACIONAL.CHECKIN_SOLICITADO,
      checkinEm: new Date().toISOString(),
      checkinDia: hoje,
      biometria,
    });
    this.auditoria.registrar({ ator: { id: fiscal.id, papel: 'FISCAL' }, acao: 'CHECKIN_SOLICITADO', entidade: 'alocacao', entidadeId: alocacao.id, detalhes: { biometria } });
    await this.banco.persistir();
    return atualizada;
  }

  /** Coordenador confirma a presença: dupla validação (fiscal + coordenador). */
  async confirmarPresenca(usuario, alocacaoId) {
    const alocacao = this.buscarAlocacao(alocacaoId);
    exigirPodeVerUnidade(usuario, alocacao.unidadeId);
    transicionarOperacional(alocacao.estadoOperacional, ESTADO_OPERACIONAL.PRESENTE);

    this.alocacoes.atualizar(alocacao.id, {
      estadoOperacional: ESTADO_OPERACIONAL.PRESENTE,
      presencaConfirmadaEm: new Date().toISOString(),
      confirmadoPorId: usuario.id,
    });
    this.financeiro.recalcularAlocacao(this.buscarAlocacao(alocacao.id));
    this.auditoria.registrar({ ator: usuario, acao: 'PRESENCA_CONFIRMADA', entidade: 'alocacao', entidadeId: alocacao.id });
    await this.banco.persistir();
    return this.buscarAlocacao(alocacao.id);
  }

  /**
   * Define função, sala e períodos. Trocar só a sala não muda o estado operacional
   * (é uma realocação, registrada na auditoria).
   */
  async definirFuncao(usuario, alocacaoId, { funcao, sala, periodos }) {
    const alocacao = this.buscarAlocacao(alocacaoId);
    exigirPodeVerUnidade(usuario, alocacao.unidadeId);
    if (alocacao.estadoOperacional === ESTADO_OPERACIONAL.FINALIZADO) {
      throw new ErroConflito('Esta alocação já foi finalizada.', 'ALOCACAO_FINALIZADA');
    }
    const funcaoValida = validarFuncao(funcao);
    const periodosValidos = validarPeriodos(periodos);
    const salaNova = funcaoValida === FUNCAO_FISCAL.FISCAL_SALA ? validarSala(sala) : null;

    const salaAnterior = alocacao.sala;
    this.alocacoes.atualizar(alocacao.id, { funcao: funcaoValida, sala: salaNova, periodos: periodosValidos });
    this.financeiro.recalcularAlocacao(this.buscarAlocacao(alocacao.id));

    const acao = salaAnterior && salaNova && salaAnterior !== salaNova ? 'REALOCACAO_SALA' : 'FUNCAO_DEFINIDA';
    this.auditoria.registrar({ ator: usuario, acao, entidade: 'alocacao', entidadeId: alocacao.id, detalhes: { funcao: funcaoValida, periodos: periodosValidos } });
    await this.banco.persistir();
    return this.buscarAlocacao(alocacao.id);
  }

  /** Fim da prova para o fiscal naquela unidade. */
  async finalizar(usuario, alocacaoId) {
    const alocacao = this.buscarAlocacao(alocacaoId);
    exigirPodeVerUnidade(usuario, alocacao.unidadeId);
    transicionarOperacional(alocacao.estadoOperacional, ESTADO_OPERACIONAL.FINALIZADO);
    this.alocacoes.atualizar(alocacao.id, { estadoOperacional: ESTADO_OPERACIONAL.FINALIZADO });
    this.auditoria.registrar({ ator: usuario, acao: 'ALOCACAO_FINALIZADA', entidade: 'alocacao', entidadeId: alocacao.id });
    await this.banco.persistir();
    return this.buscarAlocacao(alocacao.id);
  }

  /** Fila de confirmação: check-ins feitos hoje que aguardam o coordenador. */
  fila(usuario, unidadeId) {
    exigirPodeVerUnidade(usuario, unidadeId);
    return this.alocacoes.listar((a) => a.unidadeId === unidadeId && a.data === hojeSaoPaulo() && a.estadoOperacional === ESTADO_OPERACIONAL.CHECKIN_SOLICITADO);
  }

  /** Lista da unidade para hoje (todos os fiscais previstos, com estado). */
  listaDaUnidade(usuario, unidadeId) {
    exigirPodeVerUnidade(usuario, unidadeId);
    return this.alocacoes.listar((a) => a.unidadeId === unidadeId && a.data === hojeSaoPaulo());
  }

  buscarAlocacao(alocacaoId) {
    const alocacao = this.alocacoes.buscarPorId(alocacaoId);
    if (!alocacao) throw new ErroNaoEncontrado('Alocação não encontrada.');
    return alocacao;
  }
}

function validarSala(sala) {
  const texto = String(sala ?? '').trim();
  if (texto.length < 1 || texto.length > 20) {
    throw new ErroValidacao('Informe o número da sala (até 20 caracteres).', 'SALA_INVALIDA');
  }
  return texto;
}
