import { test } from 'node:test';
import assert from 'node:assert/strict';
import { carregarConfig } from '../src/config.js';
import { montarServicos } from '../src/composicao.js';
import { PAPEL } from '../src/dominio/constantes.js';
import { tokenQrDaJanela } from '../src/infra/seguranca.js';

const CPF = '529.982.247-25';
const fcc = { id: 'fcc', papel: PAPEL.EQUIPE_FCC };
const tabelaValores = Object.fromEntries(['LEDOR', 'VOLANTE', 'FISCAL_SALA'].map((f) => [f, { MANHA: 1, TARDE: 1, INTEGRAL: 2 }]));

async function montar() {
  const s = await montarServicos({ ...carregarConfig(), armazenamento: 'memoria', segredo: 'x'.repeat(40) });
  const unidade = await s.unidades.criar(fcc, { nome: 'Colégio A', codigo: 'A-01', endereco: 'Rua A, 1', tabelaValores });
  const assistido = await s.fiscais.preCadastroAssistido(fcc, { unidadeId: unidade.id, nome: 'Ana Fiscal', cpf: CPF });
  return { s, unidade, assistido };
}

const codigoErrado = (certo) => (certo === '100000' ? '100001' : '100000');

test('pré-cadastro com QR não assume cadastro existente sem senha', async () => {
  const { s, unidade, assistido } = await montar();
  const qrToken = tokenQrDaJanela(unidade.id, s.config.segredo, s.config.janelaQrSeg);
  await assert.rejects(
    () => s.fiscais.preCadastroRapido({ unidadeId: unidade.id, qrToken, nome: 'Outra Pessoa', cpf: CPF, email: 'o@exemplo.com', telefone: '11999990000', senha: 'senha-invasora' }),
    { codigo: 'ATIVACAO_NECESSARIA' },
  );
  const fiscal = s.fiscais.buscarFiscal(assistido.fiscal.id);
  assert.equal(fiscal.nome, 'Ana Fiscal');
  assert.equal(fiscal.senhaHash, null);
});

test('código de ativação define a senha e só vale uma vez', async () => {
  const { s, assistido } = await montar();
  const dados = { cpf: CPF, codigo: assistido.codigoAtivacao, senha: 'senha-da-ana' };
  await s.fiscais.ativarAcesso(dados);
  assert.ok((await s.autenticacao.loginFiscal(CPF, 'senha-da-ana')).token);
  await assert.rejects(() => s.fiscais.ativarAcesso(dados), { codigo: 'CODIGO_ATIVACAO_INVALIDO' });
});

test('5 erros bloqueiam o código, e o coordenador pode gerar outro', async () => {
  const { s, unidade, assistido } = await montar();
  const certo = assistido.codigoAtivacao;
  for (let i = 0; i < 5; i += 1) {
    await assert.rejects(() => s.fiscais.ativarAcesso({ cpf: CPF, codigo: codigoErrado(certo), senha: 'senha-da-ana' }));
  }
  await assert.rejects(() => s.fiscais.ativarAcesso({ cpf: CPF, codigo: certo, senha: 'senha-da-ana' }), { codigo: 'CODIGO_ATIVACAO_INVALIDO' });

  const outroCoordenador = { id: 'c', papel: PAPEL.COORDENADOR, unidadeId: 'outra' };
  await assert.rejects(() => s.fiscais.renovarCodigoAtivacao(outroCoordenador, assistido.alocacaoId), { codigo: 'PROIBIDO' });

  const coordenador = { id: 'c', papel: PAPEL.COORDENADOR, unidadeId: unidade.id };
  const { codigoAtivacao } = await s.fiscais.renovarCodigoAtivacao(coordenador, assistido.alocacaoId);
  await s.fiscais.ativarAcesso({ cpf: CPF, codigo: codigoAtivacao, senha: 'senha-da-ana' });
  await assert.rejects(() => s.fiscais.renovarCodigoAtivacao(coordenador, assistido.alocacaoId), { codigo: 'ACESSO_JA_ATIVADO' });
});
