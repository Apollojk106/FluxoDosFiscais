import { ErroDeNegocio } from '../dominio/erros.js';

/** Converte erros em respostas JSON. Mensagens internas nunca vão para o cliente. */
export function tratarErros(logger = console) {
  return function handler(erro, _req, res, _next) {
    if (erro instanceof ErroDeNegocio) {
      return res.status(erro.status).json({ erro: { codigo: erro.codigo, mensagem: erro.message } });
    }
    if (erro?.type === 'entity.parse.failed' || erro?.type === 'entity.too.large') {
      const status = erro.type === 'entity.too.large' ? 413 : 400;
      return res.status(status).json({ erro: { codigo: 'CORPO_INVALIDO', mensagem: 'Dados enviados em formato inválido.' } });
    }
    logger.error('[erro interno]', erro?.name ?? 'Erro');
    return res.status(500).json({ erro: { codigo: 'ERRO_INTERNO', mensagem: 'Algo deu errado. Tente de novo.' } });
  };
}
