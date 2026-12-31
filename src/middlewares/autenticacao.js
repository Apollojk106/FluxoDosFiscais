import { ErroProibido } from '../dominio/erros.js';

/** Lê o cabeçalho "Authorization: Bearer <token>" e coloca o usuário em req.usuario. */
export function criarAutenticacao(autenticacao) {
  return function autenticar(req, _res, next) {
    const cabecalho = req.get('authorization') ?? '';
    const token = cabecalho.startsWith('Bearer ') ? cabecalho.slice(7) : null;
    req.usuario = autenticacao.autenticar(token);
    next();
  };
}

/** Garante que o usuário tem um dos papéis pedidos. */
export function exigirPapel(...papeis) {
  return function verificarPapel(req, _res, next) {
    if (!req.usuario || !papeis.includes(req.usuario.papel)) {
      return next(new ErroProibido());
    }
    return next();
  };
}
