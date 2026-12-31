/**
 * Trilha de auditoria: quem fez o quê e quando.
 * Os detalhes NUNCA incluem CPF, selfie ou dados bancários.
 */
export class ServicoAuditoria {
  constructor(banco) {
    this.repo = banco.colecao('auditoria');
  }

  registrar({ ator, acao, entidade, entidadeId, detalhes = {} }) {
    return this.repo.inserir({
      atorId: ator?.id ?? 'SISTEMA',
      atorPapel: ator?.papel ?? 'SISTEMA',
      acao,
      entidade,
      entidadeId,
      detalhes,
    });
  }
}
