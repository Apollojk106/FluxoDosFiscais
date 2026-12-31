/**
 * Cria dados de TESTE: uma unidade, um coordenador e um usuário da equipe FCC.
 * Não cria fiscais reais. A senha vem de SEED_SENHA (ou é gerada e mostrada uma vez no terminal).
 */
import { randomBytes } from 'node:crypto';
import { carregarConfig } from '../src/config.js';
import { montarServicos } from '../src/composicao.js';
import { PAPEL } from '../src/dominio/constantes.js';
import { validarTabelaValores } from '../src/servicos/unidades.js';

const config = carregarConfig();
const s = await montarServicos(config);
const senha = process.env.SEED_SENHA || randomBytes(9).toString('base64url');
const sistema = { id: 'SEED', papel: 'SISTEMA' };

const unidade = await s.unidades.criar(
  { id: 'SEED', papel: PAPEL.EQUIPE_FCC },
  {
    nome: 'Colégio Exemplo (teste)',
    codigo: 'TESTE-01',
    endereco: 'Rua de teste, 100 - Centro',
    tabelaValores: validarTabelaValores(Object.fromEntries(
      ['LEDOR', 'VOLANTE', 'FISCAL_SALA'].map((f) => [f, { MANHA: 15000, TARDE: 15000, INTEGRAL: 25000 }]),
    )),
  },
);

await s.autenticacao.criarUsuario(sistema, { login: 'coord.teste', senha, papel: PAPEL.COORDENADOR, unidadeId: unidade.id, nome: 'Coordenador Teste' });
await s.autenticacao.criarUsuario(sistema, { login: 'fcc.teste', senha, papel: PAPEL.EQUIPE_FCC, unidadeId: null, nome: 'Equipe FCC Teste' });

console.log('Dados de teste criados.');
console.log('Logins: coord.teste (coordenador) e fcc.teste (equipe FCC).');
if (!process.env.SEED_SENHA) console.log(`Senha gerada (anote agora, não será mostrada de novo): ${senha}`);
