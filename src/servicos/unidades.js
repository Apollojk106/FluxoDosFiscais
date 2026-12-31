import { PAPEL, PERIODO, FUNCAO_FISCAL } from '../dominio/constantes.js';
import { ErroConflito, ErroNaoAutorizado, ErroValidacao } from '../dominio/erros.js';
import { exigirEquipeFcc, exigirPodeVerUnidade } from '../dominio/permissoes.js';
import { validarInteiroPositivo, validarTexto } from '../dominio/validacoes.js';
import { tokenQrDaJanela, validarTokenQr } from '../infra/seguranca.js';

export class ServicoUnidades {
  constructor({ banco, config, auditoria }) {
    this.banco = banco;
    this.config = config;
    this.auditoria = auditoria;
    this.repo = banco.colecao('unidades');
  }

  listar(usuario) {
    if (usuario.papel === PAPEL.EQUIPE_FCC) return this.repo.listar().map(resumo);
    return this.repo.listar((u) => u.id === usuario.unidadeId).map(resumo);
  }

  obter(unidadeId) {
    return this.repo.buscarPorIdOuFalhar(unidadeId, 'Unidade não encontrada.');
  }

  /** Confere o token do QR Code da unidade. Usado antes de qualquer check-in ou pré-cadastro. */
  exigirTokenQr(unidadeId, qrToken) {
    const unidade = this.obter(unidadeId);
    const valido = validarTokenQr(unidadeId, qrToken, this.config.segredo, this.config.janelaQrSeg);
    if (!valido) throw new ErroNaoAutorizado('QR Code inválido ou expirado. Escaneie o QR da sala novamente.');
    return unidade;
  }

  /** Dados públicos da unidade, mostrados ao fiscal após escanear o QR (sem dados internos). */
  visaoPublica(unidadeId, qrToken) {
    const unidade = this.exigirTokenQr(unidadeId, qrToken);
    return { id: unidade.id, nome: unidade.nome, codigo: unidade.codigo, tabelaValores: unidade.tabelaValores };
  }

  /** Token rotativo para a tela da sala do coordenador (folha do QR). */
  tokenAtual(usuario, unidadeId) {
    exigirPodeVerUnidade(usuario, unidadeId);
    this.obter(unidadeId);
    const agora = Date.now();
    const janela = this.config.janelaQrSeg;
    return {
      token: tokenQrDaJanela(unidadeId, this.config.segredo, janela, agora),
      renovaEm: new Date((Math.floor(agora / 1000 / janela) + 1) * janela * 1000).toISOString(),
    };
  }

  async criar(usuario, dados) {
    exigirEquipeFcc(usuario);
    const codigo = String(dados.codigo ?? '').trim().toUpperCase();
    if (!/^[A-Z0-9-]{3,20}$/.test(codigo)) {
      throw new ErroValidacao('Código da unidade: 3 a 20 letras, números ou hífen.', 'CODIGO_INVALIDO');
    }
    if (this.repo.buscarUm((u) => u.codigo === codigo)) {
      throw new ErroConflito('Já existe unidade com este código.', 'CODIGO_DUPLICADO');
    }
    const unidade = this.repo.inserir({
      nome: validarTexto(dados.nome, { nome: 'Nome da unidade', min: 3, max: 120 }),
      codigo,
      endereco: validarTexto(dados.endereco, { nome: 'Endereço', min: 5, max: 200 }),
      tabelaValores: validarTabelaValores(dados.tabelaValores),
    });
    this.auditoria.registrar({ ator: usuario, acao: 'UNIDADE_CRIADA', entidade: 'unidade', entidadeId: unidade.id });
    await this.banco.persistir();
    return resumo(unidade);
  }
}

function resumo(u) {
  return { id: u.id, nome: u.nome, codigo: u.codigo, endereco: u.endereco };
}

/** Valores em centavos por função e período. Ex.: { LEDOR: { MANHA: 15000, ... } } */
export function validarTabelaValores(tabela) {
  if (!tabela || typeof tabela !== 'object') {
    throw new ErroValidacao('Informe a tabela de valores.', 'TABELA_INVALIDA');
  }
  const saida = {};
  for (const funcao of Object.values(FUNCAO_FISCAL)) {
    saida[funcao] = {};
    for (const periodo of Object.values(PERIODO)) {
      saida[funcao][periodo] = validarInteiroPositivo(tabela[funcao]?.[periodo], `${funcao}/${periodo}`);
    }
  }
  return saida;
}
