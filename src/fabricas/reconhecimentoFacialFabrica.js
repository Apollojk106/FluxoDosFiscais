import { ErroIndisponivel } from '../dominio/erros.js';

/**
 * Verificador facial. DESATIVADO por padrão (RECONHECIMENTO_FACIAL_ATIVO=false).
 *
 * Motivo: o Vercel não tem espaço para guardar as fotos de referência, e a
 * biometria exige consentimento (LGPD). O código de cadastro da foto existe,
 * mas só grava quando o recurso for ligado e houver um provedor de prova de vida.
 */
export class VerificadorFacialDesativado {
  get ativo() {
    return false;
  }

  async cadastrarReferencia() {
    throw new ErroIndisponivel('Reconhecimento facial desativado nesta versão.', 'RECONHECIMENTO_DESATIVADO');
  }

  async verificar() {
    throw new ErroIndisponivel('Reconhecimento facial desativado nesta versão.', 'RECONHECIMENTO_DESATIVADO');
  }
}

/**
 * Esqueleto do provedor real. Não implementado: falha se for ligado sem provedor.
 * Ao escolher o provedor de prova de vida (liveness), implementar aqui.
 */
export class VerificadorFacialProvedor {
  get ativo() {
    return true;
  }

  async cadastrarReferencia() {
    throw new ErroIndisponivel('Provedor de reconhecimento facial ainda não configurado.', 'PROVEDOR_NAO_CONFIGURADO');
  }

  async verificar() {
    throw new ErroIndisponivel('Provedor de reconhecimento facial ainda não configurado.', 'PROVEDOR_NAO_CONFIGURADO');
  }
}

export function criarVerificadorFacial({ reconhecimentoFacialAtivo }) {
  return reconhecimentoFacialAtivo ? new VerificadorFacialProvedor() : new VerificadorFacialDesativado();
}
