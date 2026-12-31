import { randomBytes } from 'node:crypto';

/**
 * Configuração lida do ambiente (.env local ou variáveis da Vercel).
 * Nenhum segredo fica escrito no código.
 */
const env = process.env;
const emProducao = env.NODE_ENV === 'production';

function lerSegredo(armazenamento) {
  if (env.SEGREDO_SESSAO && env.SEGREDO_SESSAO.length >= 32) return env.SEGREDO_SESSAO;
  if (emProducao || armazenamento !== 'memoria') {
    // Com banco persistente, o segredo gera os hashes de CPF: mudar o segredo quebra o login.
    throw new Error('SEGREDO_SESSAO (32+ caracteres) é obrigatório com banco persistente ou em produção.');
  }
  // Somente memória (testes): segredo aleatório por inicialização.
  return randomBytes(32).toString('hex');
}

export function carregarConfig() {
  const armazenamento = env.ARMAZENAMENTO ?? 'memoria';
  return Object.freeze({
    segredo: lerSegredo(armazenamento),
    ambiente: env.NODE_ENV ?? 'development',
    porta: Number(env.PORT ?? 3000),
    urlPublica: env.URL_PUBLICA ?? 'http://localhost:3000',
    duracaoSessaoSeg: Number(env.DURACAO_SESSAO_SEG ?? 8 * 60 * 60),
    janelaQrSeg: Number(env.JANELA_QR_SEG ?? 300),
    expiracaoTrocaMin: Number(env.EXPIRACAO_TROCA_MIN ?? 45),
    // 'memoria' (padrão, dev/testes) ou 'blob' (Vercel Blob, somente para testes)
    armazenamento,
    blobToken: env.BLOB_READ_WRITE_TOKEN ?? '',
    // Reconhecimento facial: desativado por padrão (sem espaço no Vercel para fotos).
    reconhecimentoFacialAtivo: env.RECONHECIMENTO_FACIAL_ATIVO === 'true',
    canaisNotificacao: (env.CANAIS_NOTIFICACAO ?? 'EMAIL,SMS,WHATSAPP').split(',').map((c) => c.trim()).filter(Boolean),
  });
}
