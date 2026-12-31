import { test } from 'node:test';
import assert from 'node:assert/strict';
import { criarArmazenamento } from '../src/fabricas/armazenamentoFabrica.js';
import { criarCanalNotificacao } from '../src/fabricas/notificacaoFabrica.js';
import { criarVerificadorFacial } from '../src/fabricas/reconhecimentoFacialFabrica.js';
import { ArmazenamentoMemoria } from '../src/infra/armazenamento.js';
import { ErroValidacao, ErroIndisponivel } from '../src/dominio/erros.js';

test('fábrica de armazenamento escolhe a implementação pela configuração', async () => {
  const memoria = await criarArmazenamento({ armazenamento: 'memoria' });
  assert.ok(memoria instanceof ArmazenamentoMemoria);
});

test('fábrica de armazenamento rejeita tipo desconhecido', async () => {
  await assert.rejects(() => criarArmazenamento({ armazenamento: 'x' }), ErroValidacao);
});

test('canal de notificação desconhecido falha cedo', () => {
  assert.throws(() => criarCanalNotificacao('Pombo'), ErroValidacao);
});

test('reconhecimento facial desativado não grava nada e responde 503', async () => {
  const verificador = criarVerificadorFacial({ reconhecimentoFacialAtivo: false });
  assert.equal(verificador.ativo, false);
  await assert.rejects(() => verificador.cadastrarReferencia({}), ErroIndisponivel);
  await assert.rejects(() => verificador.verificar({}), ErroIndisponivel);
});
