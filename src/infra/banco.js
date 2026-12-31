import { randomUUID } from 'node:crypto';
import { ErroNaoEncontrado } from '../dominio/erros.js';

export const COLECOES = Object.freeze([
  'unidades',
  'fiscais',
  'usuarios',
  'alocacoes',
  'transferencias',
  'notificacoes',
  'auditoria',
]);

/**
 * Banco em memória com persistência por documento. Cada escrita é serializada
 * (fila) para não perder dados quando duas requisições chegam juntas.
 */
export class Banco {
  constructor(armazenamento, documento) {
    this.armazenamento = armazenamento;
    this.dados = documento ?? Object.fromEntries(COLECOES.map((c) => [c, []]));
    this.fila = Promise.resolve();
  }

  static async abrir(armazenamento) {
    const documento = await armazenamento.carregar();
    return new Banco(armazenamento, documento);
  }

  colecao(nome) {
    if (!COLECOES.includes(nome)) throw new Error(`Coleção desconhecida: ${nome}`);
    return new Repositorio(this, nome);
  }

  /** Persiste o estado atual. Chamado pelos serviços após cada operação que altera dados. */
  persistir() {
    const execucao = this.fila.then(() => this.armazenamento.salvar(this.dados));
    this.fila = execucao.catch(() => {});
    return execucao;
  }
}

export class Repositorio {
  constructor(banco, nome) {
    this.banco = banco;
    this.nome = nome;
  }

  get itens() {
    return this.banco.dados[this.nome];
  }

  buscarPorId(id) {
    return this.itens.find((i) => i.id === id) ?? null;
  }

  buscarPorIdOuFalhar(id, mensagem) {
    const item = this.buscarPorId(id);
    if (!item) throw new ErroNaoEncontrado(mensagem);
    return item;
  }

  buscarUm(predicado) {
    return this.itens.find(predicado) ?? null;
  }

  listar(predicado = () => true) {
    return this.itens.filter(predicado);
  }

  inserir(dados) {
    const registro = { id: randomUUID(), criadoEm: new Date().toISOString(), ...dados };
    this.itens.push(registro);
    return registro;
  }

  atualizar(id, alteracoes) {
    const registro = this.buscarPorIdOuFalhar(id, `${this.nome} não encontrado.`);
    Object.assign(registro, alteracoes, { atualizadoEm: new Date().toISOString() });
    return registro;
  }
}
