import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validarCpf, validarPeriodos, validarImagemBase64 } from '../src/dominio/validacoes.js';
import { ErroValidacao } from '../src/dominio/erros.js';

test('CPF válido é aceito e normalizado', () => {
  assert.equal(validarCpf('529.982.247-25'), '52998224725');
});

test('CPF com dígito errado e sequência repetida é rejeitado', () => {
  assert.throws(() => validarCpf('529.982.247-26'), ErroValidacao);
  assert.throws(() => validarCpf('111.111.111-11'), ErroValidacao);
});

test('INTEGRAL não combina com outros períodos', () => {
  assert.throws(() => validarPeriodos(['MANHA', 'INTEGRAL']), ErroValidacao);
  assert.deepEqual(validarPeriodos(['MANHA', 'TARDE']), ['MANHA', 'TARDE']);
});

test('imagem acima de 2 MB é recusada', () => {
  const grande = Buffer.alloc(2 * 1024 * 1024 + 10).toString('base64');
  assert.throws(() => validarImagemBase64(grande), ErroValidacao);
});
