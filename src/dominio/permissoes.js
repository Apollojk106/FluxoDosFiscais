import { PAPEL } from './constantes.js';
import { ErroProibido } from './erros.js';

/** Equipe FCC vê tudo; coordenador só vê a própria unidade; fiscal não vê unidades. */
export function podeVerUnidade(usuario, unidadeId) {
  if (!usuario) return false;
  if (usuario.papel === PAPEL.EQUIPE_FCC) return true;
  return usuario.papel === PAPEL.COORDENADOR && usuario.unidadeId === unidadeId;
}

export function exigirPodeVerUnidade(usuario, unidadeId) {
  if (!podeVerUnidade(usuario, unidadeId)) {
    throw new ErroProibido('Você não tem acesso a esta unidade.');
  }
}

export function exigirEquipeFcc(usuario) {
  if (usuario?.papel !== PAPEL.EQUIPE_FCC) {
    throw new ErroProibido('Somente a equipe FCC pode fazer isto.');
  }
}
