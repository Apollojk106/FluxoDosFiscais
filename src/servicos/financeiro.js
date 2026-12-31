import { ESTADO_FINANCEIRO, ESTADO_OPERACIONAL, transicionarFinanceiro } from '../dominio/estados.js';
import { CANAL_NOTIFICACAO, PERIODO, TIPO_CADASTRO_FISCAL } from '../dominio/constantes.js';
import { exigirEquipeFcc, exigirPodeVerUnidade } from '../dominio/permissoes.js';
import { ErroValidacao } from '../dominio/erros.js';

/**
 * Regras de pagamento. Um fiscal só entra em APROVADO_PAGAMENTO quando:
 * presença confirmada pelo coordenador + função definida + cadastro completo (dados de recebimento).
 * O estado financeiro só anda para frente (AGUARDANDO_DADOS → APROVADO_PAGAMENTO).
 */
export class ServicoFinanceiro {
  constructor({ banco, config, auditoria, unidades, notificacoes }) {
    this.banco = banco;
    this.config = config;
    this.auditoria = auditoria;
    this.unidades = unidades;
    this.notificacoes = notificacoes;
    this.alocacoes = banco.colecao('alocacoes');
    this.fiscais = banco.colecao('fiscais');
  }

  /** Valor em centavos. INTEGRAL substitui os demais períodos. */
  valorDaAlocacao(alocacao, unidade) {
    if (!alocacao.funcao || !alocacao.periodos?.length) return 0;
    const tabela = unidade.tabelaValores?.[alocacao.funcao] ?? {};
    if (alocacao.periodos.includes(PERIODO.INTEGRAL)) return tabela[PERIODO.INTEGRAL] ?? 0;
    return alocacao.periodos.reduce((soma, p) => soma + (tabela[p] ?? 0), 0);
  }

  /** Recalcula valor e estado financeiro de uma alocação. Não persiste: quem chama persiste. */
  recalcularAlocacao(alocacao) {
    const fiscal = this.fiscais.buscarPorId(alocacao.fiscalId);
    const unidade = this.unidades.obter(alocacao.unidadeId);
    const pronto =
      Boolean(alocacao.presencaConfirmadaEm) &&
      Boolean(alocacao.funcao) &&
      Boolean(fiscal?.cadastroCompleto) &&
      alocacao.estadoOperacional !== ESTADO_OPERACIONAL.TROCA_COLEGIO_PENDENTE;

    const valorCentavos = this.valorDaAlocacao(alocacao, unidade);
    const estadoFinanceiro =
      alocacao.estadoFinanceiro === ESTADO_FINANCEIRO.APROVADO_PAGAMENTO
        ? ESTADO_FINANCEIRO.APROVADO_PAGAMENTO
        : pronto
          ? transicionarFinanceiro(alocacao.estadoFinanceiro, ESTADO_FINANCEIRO.APROVADO_PAGAMENTO)
          : ESTADO_FINANCEIRO.AGUARDANDO_DADOS;

    return this.alocacoes.atualizar(alocacao.id, { valorCentavos, estadoFinanceiro });
  }

  recalcularDoFiscal(fiscalId) {
    for (const alocacao of this.alocacoes.listar((a) => a.fiscalId === fiscalId)) {
      this.recalcularAlocacao(alocacao);
    }
  }

  /** Relatório de pagamento. Equipe FCC vê tudo; coordenador vê a própria unidade. */
  relatorioPagamento(usuario, { unidadeId } = {}) {
    if (unidadeId) exigirPodeVerUnidade(usuario, unidadeId);
    else exigirEquipeFcc(usuario);

    const linhas = this.alocacoes
      .listar((a) => a.presencaConfirmadaEm && (!unidadeId || a.unidadeId === unidadeId))
      .map((a) => {
        const fiscal = this.fiscais.buscarPorId(a.fiscalId);
        const unidade = this.unidades.obter(a.unidadeId);
        return {
          alocacaoId: a.id,
          fiscal: fiscal?.nome ?? '(removido)',
          cpfFinal: fiscal?.cpfFinal ?? null,
          unidade: unidade.codigo,
          funcao: a.funcao,
          periodos: a.periodos,
          valorCentavos: a.valorCentavos ?? 0,
          estadoFinanceiro: a.estadoFinanceiro,
        };
      });

    const aprovados = linhas.filter((l) => l.estadoFinanceiro === ESTADO_FINANCEIRO.APROVADO_PAGAMENTO);
    const aguardandoDados = linhas.filter((l) => l.estadoFinanceiro === ESTADO_FINANCEIRO.AGUARDANDO_DADOS);
    return {
      aprovadoParaPagamento: aprovados,
      aguardandoDadosDoFiscal: aguardandoDados,
      totalAprovadoCentavos: aprovados.reduce((s, l) => s + l.valorCentavos, 0),
    };
  }

  /** Avisa fiscais de inclusão que terminaram o trabalho e ainda não completaram o cadastro. */
  async notificarCadastrosPendentes(usuario) {
    exigirEquipeFcc(usuario);
    const canais = [CANAL_NOTIFICACAO.EMAIL, CANAL_NOTIFICACAO.SMS, CANAL_NOTIFICACAO.WHATSAPP]
      .filter((c) => this.config.canaisNotificacao.includes(c));
    const pendentes = this.alocacoes.listar((a) => a.estadoOperacional === ESTADO_OPERACIONAL.FINALIZADO)
      .map((a) => ({ alocacao: a, fiscal: this.fiscais.buscarPorId(a.fiscalId) }))
      .filter(({ fiscal }) => fiscal && fiscal.tipo === TIPO_CADASTRO_FISCAL.INCLUSAO && !fiscal.cadastroCompleto);

    if (pendentes.length > 0 && canais.length === 0) {
      throw new ErroValidacao('Nenhum canal de notificação configurado.', 'CANAL_NAO_CONFIGURADO');
    }
    const mensagem = `Olá! Para liberar seu pagamento, complete seu cadastro em ${this.config.urlPublica}/fiscal.`;
    let enviados = 0;
    for (const { alocacao, fiscal } of pendentes) {
      for (const canal of canais) {
        const destino = canal === CANAL_NOTIFICACAO.EMAIL ? fiscal.email : fiscal.telefone;
        if (!destino) continue;
        await this.notificacoes.enviar({ canal, destino, mensagem, referencia: alocacao.id });
        enviados += 1;
      }
    }
    this.auditoria.registrar({ ator: usuario, acao: 'NOTIFICACAO_CADASTRO_PENDENTE', entidade: 'financeiro', detalhes: { enviados } });
    await this.banco.persistir();
    return { pendentes: pendentes.length, enviados };
  }

  /** Painel por unidade: contagem por estado operacional. */
  resumoUnidade(usuario, unidadeId) {
    exigirPodeVerUnidade(usuario, unidadeId);
    const contagem = Object.fromEntries(Object.values(ESTADO_OPERACIONAL).map((e) => [e, 0]));
    for (const a of this.alocacoes.listar((x) => x.unidadeId === unidadeId)) contagem[a.estadoOperacional] += 1;
    return contagem;
  }
}
