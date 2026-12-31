import { CANAL_NOTIFICACAO } from '../dominio/constantes.js';
import { ErroValidacao } from '../dominio/erros.js';

/**
 * Canal de envio. Implementações reais (provedor de e-mail, SMS, WhatsApp)
 * entram aqui; por enquanto o canal LOG só registra a mensagem e não envia nada.
 */
class CanalLog {
  constructor(canal, logger) {
    this.canal = canal;
    this.logger = logger;
  }

  async enviar({ destino, mensagem }) {
    this.logger.info(`[notificação ${this.canal} simulada] para ${mascarar(destino)}: ${mensagem}`);
    return { status: 'SIMULADO' };
  }
}

function mascarar(destino) {
  if (!destino || destino.length < 4) return '***';
  return `***${destino.slice(-4)}`;
}

const CRIADORES = Object.freeze({
  [CANAL_NOTIFICACAO.EMAIL]: (logger) => new CanalLog(CANAL_NOTIFICACAO.EMAIL, logger),
  [CANAL_NOTIFICACAO.SMS]: (logger) => new CanalLog(CANAL_NOTIFICACAO.SMS, logger),
  [CANAL_NOTIFICACAO.WHATSAPP]: (logger) => new CanalLog(CANAL_NOTIFICACAO.WHATSAPP, logger),
});

/** Cria o canal pelo nome (EMAIL, SMS, WHATSAPP). Nome desconhecido falha cedo. */
export function criarCanalNotificacao(nome, logger = console) {
  const criador = CRIADORES[nome];
  if (!criador) throw new ErroValidacao(`Canal de notificação desconhecido: ${nome}`, 'CANAL_INVALIDO');
  return criador(logger);
}
