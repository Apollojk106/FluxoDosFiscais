import { test } from 'node:test';
import assert from 'node:assert/strict';
import { carregarConfig } from '../src/config.js';
import { montarServicos } from '../src/composicao.js';
import { ErroProibido, ErroConflito, ErroNaoAutorizado } from '../src/dominio/erros.js';
import { PAPEL } from '../src/dominio/constantes.js';
import { validarTabelaValores } from '../src/servicos/unidades.js';
import { tokenQrDaJanela } from '../src/infra/seguranca.js';

const tabela = validarTabelaValores(Object.fromEntries(
  ['LEDOR', 'VOLANTE', 'FISCAL_SALA'].map((f) => [f, { MANHA: 10000, TARDE: 10000, INTEGRAL: 18000 }]),
));

async function montar() {
  const config = carregarConfig();
  const s = await montarServicos({ ...config, armazenamento: 'memoria', canaisNotificacao: ['EMAIL'], segredo: 'x'.repeat(40) }, { logger: { info() {}, error() {} } });
  const fcc = { id: 'fcc', papel: PAPEL.EQUIPE_FCC };
  const unidadeA = await s.unidades.criar(fcc, { nome: 'Colégio A', codigo: 'A-01', endereco: 'Rua A, 1', tabelaValores: tabela });
  const unidadeB = await s.unidades.criar(fcc, { nome: 'Colégio B', codigo: 'B-01', endereco: 'Rua B, 2', tabelaValores: tabela });
  const coordA = await s.autenticacao.criarUsuario(fcc, { login: 'coord.a', senha: 'senha-forte-1', papel: PAPEL.COORDENADOR, unidadeId: unidadeA.id, nome: 'Coord A' });
  const coordB = await s.autenticacao.criarUsuario(fcc, { login: 'coord.b', senha: 'senha-forte-2', papel: PAPEL.COORDENADOR, unidadeId: unidadeB.id, nome: 'Coord B' });
  return { s, fcc, unidadeA, unidadeB, coordA: { id: coordA.id, papel: PAPEL.COORDENADOR, unidadeId: unidadeA.id }, coordB: { id: coordB.id, papel: PAPEL.COORDENADOR, unidadeId: unidadeB.id } };
}

test('fluxo completo: pré-cadastro, check-in, confirmação, função, pagamento', async () => {
  const { s, unidadeA, coordA, fcc } = await montar();
  const token = tokenQrDaJanela(unidadeA.id, s.config.segredo, s.config.janelaQrSeg);
  const { fiscal, alocacaoId } = await s.fiscais.preCadastroRapido({
    unidadeId: unidadeA.id, qrToken: token, nome: 'Ana Fiscal', cpf: '529.982.247-25',
    email: 'ana@exemplo.com', telefone: '(11) 99999-0000', senha: 'senha-do-fiscal',
  });

  const alocacao = await s.presenca.checkin({ id: fiscal.id }, { unidadeId: unidadeA.id, qrToken: token });
  assert.equal(alocacao.estadoOperacional, 'CHECKIN_SOLICITADO');
  assert.equal(alocacao.biometria, 'NAO_EXIGIDA');

  await assert.rejects(() => s.presenca.checkin({ id: fiscal.id }, { unidadeId: unidadeA.id, qrToken: token }), ErroConflito);

  await s.presenca.confirmarPresenca(coordA, alocacaoId);
  await s.presenca.definirFuncao(coordA, alocacaoId, { funcao: 'LEDOR', sala: null, periodos: ['MANHA'] });
  const relatorio = s.financeiro.relatorioPagamento(fcc);
  assert.equal(relatorio.aguardandoDadosDoFiscal.length, 1, 'sem dados bancários não pode pagar');

  await s.fiscais.completarCadastro(fiscal.id, { tipoRecebimento: 'PIX', chavePix: 'ana@exemplo.com' });
  const depois = s.financeiro.relatorioPagamento(fcc);
  assert.equal(depois.aprovadoParaPagamento.length, 1);
  assert.equal(depois.totalAprovadoCentavos, 10000);
});

test('coordenador de outra unidade não confirma presença', async () => {
  const { s, unidadeA, coordB } = await montar();
  const token = tokenQrDaJanela(unidadeA.id, s.config.segredo, s.config.janelaQrSeg);
  const { fiscal, alocacaoId } = await s.fiscais.preCadastroRapido({
    unidadeId: unidadeA.id, qrToken: token, nome: 'Bia Fiscal', cpf: '529.982.247-25',
    email: 'bia@exemplo.com', telefone: '11999990000', senha: 'senha-do-fiscal',
  });
  await s.presenca.checkin({ id: fiscal.id }, { unidadeId: unidadeA.id, qrToken: token });
  await assert.rejects(() => s.presenca.confirmarPresenca(coordB, alocacaoId), ErroProibido);
});

test('QR Code inválido não libera check-in', async () => {
  const { s, unidadeA } = await montar();
  await assert.rejects(
    () => s.fiscais.preCadastroRapido({ unidadeId: unidadeA.id, qrToken: 'falso', nome: 'Eve Fiscal', cpf: '529.982.247-25', email: 'eve@exemplo.com', telefone: '11999990000', senha: 'senha-do-fiscal' }),
    ErroNaoAutorizado,
  );
});

test('troca entre colégios: aceite no destino move o fiscal e zera a sala', async () => {
  const { s, unidadeA, unidadeB, coordA, coordB } = await montar();
  const token = tokenQrDaJanela(unidadeA.id, s.config.segredo, s.config.janelaQrSeg);
  const { fiscal, alocacaoId } = await s.fiscais.preCadastroRapido({
    unidadeId: unidadeA.id, qrToken: token, nome: 'Caio Fiscal', cpf: '529.982.247-25',
    email: 'caio@exemplo.com', telefone: '11999990000', senha: 'senha-do-fiscal',
  });
  await s.presenca.checkin({ id: fiscal.id }, { unidadeId: unidadeA.id, qrToken: token });
  await s.presenca.confirmarPresenca(coordA, alocacaoId);
  await s.presenca.definirFuncao(coordA, alocacaoId, { funcao: 'FISCAL_SALA', sala: '12', periodos: ['MANHA'] });

  const troca = await s.trocas.iniciar(coordA, alocacaoId, unidadeB.id);
  assert.equal(s.banco.colecao('alocacoes').buscarPorId(alocacaoId).estadoOperacional, 'TROCA_COLEGIO_PENDENTE');
  await s.trocas.aceitar(coordB, troca.id);
  const alocacao = s.banco.colecao('alocacoes').buscarPorId(alocacaoId);
  assert.equal(alocacao.unidadeId, unidadeB.id);
  assert.equal(alocacao.estadoOperacional, 'PRESENTE');
  assert.equal(alocacao.sala, null);
});

test('troca expirada volta o fiscal para PRESENTE no colégio de origem', async () => {
  const { s, unidadeA, unidadeB, coordA } = await montar();
  const token = tokenQrDaJanela(unidadeA.id, s.config.segredo, s.config.janelaQrSeg);
  const { fiscal, alocacaoId } = await s.fiscais.preCadastroRapido({
    unidadeId: unidadeA.id, qrToken: token, nome: 'Dani Fiscal', cpf: '529.982.247-25',
    email: 'dani@exemplo.com', telefone: '11999990000', senha: 'senha-do-fiscal',
  });
  await s.presenca.checkin({ id: fiscal.id }, { unidadeId: unidadeA.id, qrToken: token });
  await s.presenca.confirmarPresenca(coordA, alocacaoId);
  await s.presenca.definirFuncao(coordA, alocacaoId, { funcao: 'LEDOR', sala: null, periodos: ['TARDE'] });
  await s.trocas.iniciar(coordA, alocacaoId, unidadeB.id);

  const expiradas = await s.trocas.expirarVencidas(Date.now() + 60 * 60_000);
  assert.equal(expiradas, 1);
  assert.equal(s.banco.colecao('alocacoes').buscarPorId(alocacaoId).estadoOperacional, 'PRESENTE');
});

test('login de fiscal com senha errada é genérico', async () => {
  const { s, unidadeA } = await montar();
  const token = tokenQrDaJanela(unidadeA.id, s.config.segredo, s.config.janelaQrSeg);
  await s.fiscais.preCadastroRapido({
    unidadeId: unidadeA.id, qrToken: token, nome: 'Eva Fiscal', cpf: '529.982.247-25',
    email: 'eva@exemplo.com', telefone: '11999990000', senha: 'senha-do-fiscal',
  });
  await assert.rejects(() => s.autenticacao.loginFiscal('529.982.247-25', 'errada-errada'), ErroNaoAutorizado);
  const sessao = await s.autenticacao.loginFiscal('529.982.247-25', 'senha-do-fiscal');
  assert.ok(sessao.token.includes('.'));
});
