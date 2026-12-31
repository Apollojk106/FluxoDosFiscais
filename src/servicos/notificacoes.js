import { ErroValidacao } from '../dominio/erros.js';

/** Envia mensagens pelos canais configurados e registra o resultado (sem guardar o destino completo). */
export class ServicoNotificacoes {
  constructor({ banco, canais }) {
    this.banco = banco;
    this.repo = banco.colecao('notificacoes');
    this.canais = canais; // Map: nome do canal -> canal
  }

  async enviar({ canal, destino, mensagem, referencia }) {
    const implementacao = this.canais.get(canal);
    if (!implementacao) throw new ErroValidacao(`Canal não configurado: ${canal}`, 'CANAL_NAO_CONFIGURADO');

    const resultado = await implementacao.enviar({ destino, mensagem });
    const registro = this.repo.inserir({
      canal,
      destinoMascarado: destino ? `***${String(destino).slice(-4)}` : null,
      referencia,
      status: resultado.status,
    });
    await this.banco.persistir();
    return registro;
  }
}
