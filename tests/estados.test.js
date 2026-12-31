import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ESTADO_OPERACIONAL as E, ESTADO_FINANCEIRO as F, podeTransicionarOperacional, transicionarFinanceiro, transicionarOperacional } from '../src/dominio/estados.js';
import { ErroConflito } from '../src/dominio/erros.js';

test('fluxo feliz: AUSENTE → CHECKIN → PRESENTE → FINALIZADO', () => {
  let estado = E.AUSENTE;
  estado = transicionarOperacional(estado, E.CHECKIN_SOLICITADO);
  estado = transicionarOperacional(estado, E.PRESENTE);
  estado = transicionarOperacional(estado, E.FINALIZADO);
  assert.equal(estado, E.FINALIZADO);
});

test('não pula a confirmação do coordenador (AUSENTE → PRESENTE é proibido)', () => {
  assert.equal(podeTransicionarOperacional(E.AUSENTE, E.PRESENTE), false);
  assert.throws(() => transicionarOperacional(E.AUSENTE, E.PRESENTE), ErroConflito);
});

test('troca entre colégios vai e volta a PRESENTE', () => {
  assert.equal(podeTransicionarOperacional(E.PRESENTE, E.TROCA_COLEGIO_PENDENTE), true);
  assert.equal(podeTransicionarOperacional(E.TROCA_COLEGIO_PENDENTE, E.PRESENTE), true);
});

test('FINALIZADO é estado final', () => {
  assert.equal(podeTransicionarOperacional(E.FINALIZADO, E.PRESENTE), false);
});

test('financeiro só avança de AGUARDANDO_DADOS para APROVADO_PAGAMENTO', () => {
  assert.equal(transicionarFinanceiro(F.AGUARDANDO_DADOS, F.APROVADO_PAGAMENTO), F.APROVADO_PAGAMENTO);
  assert.throws(() => transicionarFinanceiro(F.APROVADO_PAGAMENTO, F.AGUARDANDO_DADOS), ErroConflito);
});
