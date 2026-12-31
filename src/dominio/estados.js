import { ErroConflito } from './erros.js';

/**
 * Máquina de estados operacional do fiscal (durante a prova).
 * AUSENTE → CHECKIN_SOLICITADO → PRESENTE ↔ TROCA_COLEGIO_PENDENTE → FINALIZADO
 *
 * A troca de SALA não é um estado: é uma alteração de atributo (sala),
 * registrada na auditoria, para não distorcer o painel do plantão.
 */
export const ESTADO_OPERACIONAL = Object.freeze({
  AUSENTE: 'AUSENTE',
  CHECKIN_SOLICITADO: 'CHECKIN_SOLICITADO',
  PRESENTE: 'PRESENTE',
  TROCA_COLEGIO_PENDENTE: 'TROCA_COLEGIO_PENDENTE',
  FINALIZADO: 'FINALIZADO',
});

const TRANSICOES_OPERACIONAIS = Object.freeze({
  [ESTADO_OPERACIONAL.AUSENTE]: [ESTADO_OPERACIONAL.CHECKIN_SOLICITADO],
  [ESTADO_OPERACIONAL.CHECKIN_SOLICITADO]: [ESTADO_OPERACIONAL.PRESENTE, ESTADO_OPERACIONAL.AUSENTE],
  [ESTADO_OPERACIONAL.PRESENTE]: [ESTADO_OPERACIONAL.TROCA_COLEGIO_PENDENTE, ESTADO_OPERACIONAL.FINALIZADO],
  [ESTADO_OPERACIONAL.TROCA_COLEGIO_PENDENTE]: [ESTADO_OPERACIONAL.PRESENTE, ESTADO_OPERACIONAL.AUSENTE],
  [ESTADO_OPERACIONAL.FINALIZADO]: [],
});

/**
 * Máquina de estados financeira (pós-prova).
 * AGUARDANDO_DADOS → APROVADO_PAGAMENTO (somente)
 */
export const ESTADO_FINANCEIRO = Object.freeze({
  AGUARDANDO_DADOS: 'AGUARDANDO_DADOS',
  APROVADO_PAGAMENTO: 'APROVADO_PAGAMENTO',
});

const TRANSICOES_FINANCEIRAS = Object.freeze({
  [ESTADO_FINANCEIRO.AGUARDANDO_DADOS]: [ESTADO_FINANCEIRO.APROVADO_PAGAMENTO],
  [ESTADO_FINANCEIRO.APROVADO_PAGAMENTO]: [],
});

export function podeTransicionarOperacional(atual, proximo) {
  return (TRANSICOES_OPERACIONAIS[atual] ?? []).includes(proximo);
}

export function transicionarOperacional(atual, proximo) {
  if (!podeTransicionarOperacional(atual, proximo)) {
    throw new ErroConflito(
      `Não é possível mudar a presença de ${atual} para ${proximo}.`,
      'TRANSICAO_INVALIDA',
    );
  }
  return proximo;
}

export function transicionarFinanceiro(atual, proximo) {
  if (!(TRANSICOES_FINANCEIRAS[atual] ?? []).includes(proximo)) {
    throw new ErroConflito(
      `Não é possível mudar o pagamento de ${atual} para ${proximo}.`,
      'TRANSICAO_FINANCEIRA_INVALIDA',
    );
  }
  return proximo;
}
