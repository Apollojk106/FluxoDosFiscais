/**
 * Contrato de armazenamento: guarda o banco inteiro como um documento JSON.
 * Implementações: ArmazenamentoMemoria (dev/testes) e ArmazenamentoBlob (somente testes).
 */
export class ArmazenamentoMemoria {
  constructor() {
    this.documento = null;
  }

  async carregar() {
    return this.documento ? structuredClone(this.documento) : null;
  }

  async salvar(documento) {
    this.documento = structuredClone(documento);
  }
}
